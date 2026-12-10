"""Shared endpoint parameters: the database connection and who is logged in.

Clients log in with POST /api/login and send the token back as `Authorization: Bearer <token>`.
"""
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymysql.connections import Connection

from movierec.db import get_db
from movierec.services import Forbidden, Unauthorized
from movierec.services import users

DB = Annotated[Connection, Depends(get_db)]
_bearer = HTTPBearer(auto_error=False)  # also adds the "Authorize" button to /docs
Token = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def optional_user(conn: DB, token: Token) -> dict | None:
    """The logged-in user, or None for a guest. A token that is sent but invalid or expired is still a 401."""
    return users.from_token(conn, token.credentials) if token else None


def current_user(user: Annotated[dict | None, Depends(optional_user)]) -> dict:
    if user is None:
        raise Unauthorized("Not logged in")
    return user


MaybeMe = Annotated[dict | None, Depends(optional_user)]  # {"user_id", "username"} or None
Me = Annotated[dict, Depends(current_user)]


def own_user_id(user_id: int, me: Me) -> int:
    """The {user_id} in the path, which must be the logged-in user."""
    if user_id != me["user_id"]:
        raise Forbidden("You can only see and change your own account")
    return user_id


UserId = Annotated[int, Depends(own_user_id)]
