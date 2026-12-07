"""MySQL connections: one per request, never shared between threads."""
from contextlib import contextmanager

import pymysql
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
    """FastAPI dependency. Yields None while there is no config.ini; the stub services ignore it."""
    if config.MYSQL is None:
        yield None
    else:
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
