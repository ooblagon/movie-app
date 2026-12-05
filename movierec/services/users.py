"""Pseudo login: users pick or create a username. No passwords. STUB: uses fake_data."""
from datetime import datetime

from movierec.services import NotFound
from movierec.services import fake_data as fake


def login(conn, username):
    """SQL: SELECT the user by username; if missing, INSERT and commit (a 1062 race means someone else just made it)."""
    for u in fake.users.values():
        if u["username"] == username:
            return {"user_id": u["user_id"], "username": username, "created": False}
    user_id = max(fake.users, default=0) + 1
    fake.users[user_id] = {"user_id": user_id, "username": username, "created_at": datetime.now()}
    return {"user_id": user_id, "username": username, "created": True}


def all_users(conn):
    """SQL: SELECT user_id, username FROM users ORDER BY username, user_id."""
    return sorted(fake.users.values(), key=lambda u: (u["username"], u["user_id"]))


def require(conn, user_id):
    """SQL: SELECT 1 FROM users WHERE user_id = %s."""
    if user_id not in fake.users:
        raise NotFound("Unknown user")
