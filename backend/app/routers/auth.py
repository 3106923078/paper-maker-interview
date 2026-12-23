"""注册 / 登录 / 当前用户。"""

import re

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.deps import CurrentUser, DbSession
from app.models import User
from app.responses import ChatError, ok
from app.schemas import LoginIn, RegisterIn, UserOut
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_一-龥]{3,20}$")


def auth_payload(user: User) -> dict:
    return {"token": create_access_token(user.id), "user": UserOut.model_validate(user).model_dump()}


@router.post("/register")
def register(body: RegisterIn, db: DbSession):
    if not USERNAME_PATTERN.fullmatch(body.username.strip()):
        raise ChatError(400, "用户名需为 3-20 位字母、数字、下划线或中文")
    username = body.username.strip()
    exists = db.scalar(select(User).where(User.username == username))
    if exists:
        raise ChatError(409, "用户名已被注册")
    user = User(username=username, password_hash=hash_password(body.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ChatError(409, "用户名已被注册")
    db.refresh(user)
    return ok(auth_payload(user))


@router.post("/login")
def login(body: LoginIn, db: DbSession):
    user = db.scalar(select(User).where(User.username == body.username.strip()))
    if not user or not verify_password(body.password, user.password_hash):
        raise ChatError(401, "用户名或密码错误")
    return ok(auth_payload(user))


@router.get("/me")
def me(current: CurrentUser):
    return ok({"user": UserOut.model_validate(current).model_dump()})
