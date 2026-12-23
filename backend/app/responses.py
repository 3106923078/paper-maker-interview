"""统一响应信封 {code, message, data} 与业务异常。"""

from fastapi import Request
from fastapi.responses import JSONResponse


class ChatError(Exception):
    def __init__(self, status: int, message: str):
        self.status = status
        self.message = message
        super().__init__(message)


def ok(data: object = None) -> dict:
    return {"code": 200, "message": "ok", "data": data}


def fail(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"code": status, "message": message, "data": None})


async def chat_error_handler(_request: Request, exc: ChatError) -> JSONResponse:
    return fail(exc.status, exc.message)
