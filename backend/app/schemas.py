"""Pydantic 请求 / 响应模型。"""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ModelId = Literal["deepseek-v4-flash", "deepseek-v4-pro"]


class UserOut(BaseModel):
    id: int
    username: str

    model_config = {"from_attributes": True}


class AuthData(BaseModel):
    token: str
    user: UserOut


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=20)
    password: str = Field(min_length=1, max_length=64)


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    password: str = Field(min_length=6, max_length=64)


class SessionOut(BaseModel):
    id: int
    title: str
    createdAt: datetime
    updatedAt: datetime

    model_config = {"from_attributes": True}


class SessionCreateIn(BaseModel):
    title: str | None = Field(default=None, max_length=50)


class SessionRenameIn(BaseModel):
    title: str = Field(min_length=1, max_length=50)


class SearchReference(BaseModel):
    title: str
    url: str
    snippet: str
    site: str


class MessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant"]
    content: str | None
    reasoning: str | None = None
    searchResults: list[SearchReference] | None = None
    model: str | None = None
    interrupted: bool = False
    error: bool = False
    createdAt: datetime

    model_config = {"from_attributes": True}


class ChatStreamIn(BaseModel):
    sessionId: int | None = None
    content: str = Field(min_length=1)
    model: ModelId = "deepseek-v4-flash"
    thinking: bool = False
    search: bool = False
