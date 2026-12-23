"""SSE 流式对话路由。"""

import asyncio
import json
import logging
from datetime import datetime

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select

from app.database import SessionLocal
from app.deps import CurrentUser, DbSession
from app.engine import EngineAborted, run_chat_engine
from app.models import ChatSession, Message
from app.responses import ChatError
from app.schemas import ChatStreamIn

router = APIRouter(prefix="/api/chat", tags=["chat"])
logger = logging.getLogger("deepseek-chat.chat")

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


def frame(event: dict) -> bytes:
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n".encode("utf-8")


def auto_title(content: str) -> str:
    return " ".join(content.split())[:24] or "新会话"


@router.post("/stream")
async def stream(body: ChatStreamIn, request: Request, db: DbSession, current: CurrentUser):
    content = body.content.strip()
    if not content:
        raise ChatError(400, "消息内容不能为空")
    model = body.model
    thinking = body.thinking
    search = body.search

    # 定位或新建会话（必须归属当前用户）
    if body.sessionId is not None:
        session = db.get(ChatSession, body.sessionId)
        if not session or session.user_id != current.id:
            raise ChatError(404, "会话不存在")
    else:
        session = ChatSession(user_id=current.id, title=auto_title(content))
        db.add(session)
        db.commit()
        db.refresh(session)

    msg_count = db.scalar(select(func.count(Message.id)).where(Message.session_id == session.id)) or 0
    is_first_turn = msg_count == 0
    new_title = auto_title(content) if is_first_turn else None
    if is_first_turn:
        session.title = new_title
        db.commit()

    # 用户消息落库，并刷新会话更新时间
    session.updated_at = datetime.now()
    db.add(Message(session_id=session.id, role="user", content=content))
    db.commit()

    # 组装上下文（assistant 历史仅回传 content，思考过程不参与下一轮）
    history = [
        {"role": m.role, "content": m.content or ""}
        for m in db.scalars(
            select(Message).where(Message.session_id == session.id).order_by(Message.id)
        ).all()
    ]

    session_id = session.id

    async def event_generator():
        answer = ""
        reasoning = ""
        search_results: list[dict] | None = None
        aborted = False
        error_msg: str | None = None

        async def is_stopped() -> bool:
            return await request.is_disconnected()

        def persist_assistant() -> None:
            """助手消息落库（含中断/失败的半成品，刷新后仍可见）。"""
            if not (answer or reasoning or search_results):
                return
            save_db = SessionLocal()
            try:
                save_db.add(
                    Message(
                        session_id=session_id,
                        role="assistant",
                        content=answer or None,
                        reasoning=reasoning or None,
                        search_results=search_results,
                        model=model,
                        interrupted=aborted,
                        error=bool(error_msg),
                    )
                )
                session_row = save_db.get(ChatSession, session_id)
                if session_row is not None:
                    session_row.updated_at = datetime.now()
                save_db.commit()
            finally:
                save_db.close()

        yield frame({"type": "meta", "sessionId": session_id, "title": new_title})

        try:
            try:
                async for event in run_chat_engine(
                    question=content,
                    model=model,
                    thinking=thinking,
                    search=search,
                    history=history,
                    stop=is_stopped,
                ):
                    if await request.is_disconnected():
                        aborted = True
                        break
                    etype = event["type"]
                    if etype == "search":
                        search_results = event["results"]
                    elif etype == "reasoning":
                        reasoning += event["delta"]
                    else:
                        answer += event["delta"]
                    yield frame(event)
            except EngineAborted:
                aborted = True
            except asyncio.CancelledError:
                # 客户端断开时 Starlette 会取消生成器，标记中断后由 finally 落库
                aborted = True
                raise
            except Exception as exc:  # noqa: BLE001 - 流式阶段异常需通过 SSE 下发
                logger.exception("chat stream failed")
                error_msg = str(exc) or "生成失败"
        finally:
            persist_assistant()

        if error_msg:
            yield frame({"type": "error", "message": error_msg})
        elif not aborted:
            yield frame({"type": "done"})

    return StreamingResponse(event_generator(), media_type="text/event-stream", headers=SSE_HEADERS)
