"""会话管理：列表 / 新建 / 重命名 / 删除 / 历史消息。"""

from fastapi import APIRouter
from sqlalchemy import desc, select

from app.deps import CurrentUser, DbSession
from app.models import ChatSession, Message
from app.responses import ChatError, ok
from app.schemas import SessionCreateIn, SessionRenameIn
from app.serializers import message_out, session_out

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


def _get_owned(db: DbSession, session_id: int, user_id: int) -> ChatSession:
    session = db.get(ChatSession, session_id)
    if not session or session.user_id != user_id:
        raise ChatError(404, "会话不存在")
    return session


@router.get("")
def list_sessions(db: DbSession, current: CurrentUser):
    rows = db.scalars(
        select(ChatSession)
        .where(ChatSession.user_id == current.id)
        .order_by(desc(ChatSession.updated_at), desc(ChatSession.id))
    ).all()
    return ok({"sessions": [session_out(s) for s in rows]})


@router.post("")
def create_session(body: SessionCreateIn, db: DbSession, current: CurrentUser):
    title = (body.title or "新会话").strip()[:50] or "新会话"
    session = ChatSession(user_id=current.id, title=title)
    db.add(session)
    db.commit()
    db.refresh(session)
    return ok({"session": session_out(session)})


@router.patch("/{session_id}")
def rename_session(session_id: int, body: SessionRenameIn, db: DbSession, current: CurrentUser):
    session = _get_owned(db, session_id, current.id)
    session.title = body.title.strip()[:50] or session.title
    db.commit()
    db.refresh(session)
    return ok({"session": session_out(session)})


@router.delete("/{session_id}")
def delete_session(session_id: int, db: DbSession, current: CurrentUser):
    session = _get_owned(db, session_id, current.id)
    db.delete(session)  # 依赖 ON DELETE CASCADE / ORM cascade 删除消息
    db.commit()
    return ok({"deleted": True})


@router.get("/{session_id}/messages")
def session_messages(session_id: int, db: DbSession, current: CurrentUser):
    session = _get_owned(db, session_id, current.id)
    rows = db.scalars(
        select(Message).where(Message.session_id == session.id).order_by(Message.id)
    ).all()
    return ok({"messages": [message_out(m) for m in rows]})
