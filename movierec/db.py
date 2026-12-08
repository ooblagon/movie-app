"""MySQL connections: one per request, never shared between threads."""
from contextlib import contextmanager

import pymysql
from fastapi import HTTPException
from pymysql.cursors import DictCursor

from movierec import config


@contextmanager
def connect():
    conn = pymysql.connect(**config.MYSQL, charset="utf8mb4", cursorclass=DictCursor)
    try:
        yield conn
    finally:
        conn.close()  # anything not committed is rolled back


def get_db():
    """FastAPI dependency: one connection per request."""
    if config.MYSQL is None:
        raise HTTPException(503, "Database not set up: run python scripts/setup_db.py")
    with connect() as conn:
        yield conn


def ping():
    if config.MYSQL is None:
        return False
    try:
        with connect() as conn:
            conn.ping()
        return True
    except pymysql.MySQLError:
        return False
