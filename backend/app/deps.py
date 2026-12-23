"""公共依赖：当前登录用户。"""

from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.responses import ChatError
from app.security import decode_token

bearer_scheme = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)] = None,
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise ChatError(401, "未登录或登录已过期")
    user_id = decode_token(credentials.credentials)
    if user_id is None:
        raise ChatError(401, "登录态无效，请重新登录")
    user = db.get(User, user_id)
    if user is None:
        raise ChatError(401, "用户不存在，请重新登录")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
