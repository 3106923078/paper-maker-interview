"""ORM 对象 -> 前端 dict（camelCase）。"""

from app.models import ChatSession, Message


def session_out(s: ChatSession) -> dict:
    return {
        "id": s.id,
        "title": s.title,
        "createdAt": s.created_at.isoformat() if s.created_at else None,
        "updatedAt": s.updated_at.isoformat() if s.updated_at else None,
    }


def message_out(m: Message) -> dict:
    return {
        "id": m.id,
        "role": m.role,
        "content": m.content,
        "reasoning": m.reasoning,
        "searchResults": m.search_results,
        "model": m.model,
        "interrupted": bool(m.interrupted),
        "error": bool(m.error),
        "createdAt": m.created_at.isoformat() if m.created_at else None,
    }
