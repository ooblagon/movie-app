"""Shared endpoint parameters."""
from typing import Annotated

from fastapi import Depends
from pymysql.connections import Connection

from movierec.db import get_db
from movierec.services import users

DB = Annotated[Connection | None, Depends(get_db)]  # None while running on fake data


def existing_user(user_id: int, conn: DB) -> int:
    users.require(conn, user_id)  # raises NotFound -> 404
    return user_id


UserId = Annotated[int, Depends(existing_user)]  # the {user_id} path parameter, checked to exist
