"""FastAPI 应用入口。"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import Base, engine
from app.responses import ChatError, chat_error_handler
from app.routers import auth, chat, sessions

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("deepseek-chat")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # 导入模型以注册 metadata，然后建表（演示项目：create_all 管理表结构）
    from app import models  # noqa: F401

    for attempt in range(30):
        try:
            Base.metadata.create_all(bind=engine)
            logger.info("database tables ready")
            break
        except Exception as exc:  # 等待 MySQL 容器就绪
            logger.warning("database not ready (attempt %s/30): %s", attempt + 1, exc)
            import asyncio

            await asyncio.sleep(2)
    yield


app = FastAPI(title="DeepSeek 聊天 API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(ChatError, chat_error_handler)


@app.exception_handler(RequestValidationError)
async def validation_handler(_request: Request, exc: RequestValidationError):
    detail = exc.errors()[0] if exc.errors() else {}
    msg = "请求参数有误"
    if detail.get("loc"):
        msg = f"{'/'.join(str(p) for p in detail['loc'] if p != 'body')}: {detail.get('msg', msg)}"
    return JSONResponse(status_code=400, content={"code": 400, "message": msg, "data": None})


app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(chat.router)


@app.get("/api/health")
def health():
    return {"code": 200, "message": "ok", "data": {"status": "up"}}
