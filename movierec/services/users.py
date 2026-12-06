"""Pseudo login: users sign up with a username and log in with it. No passwords. STUB: uses fake_data."""
from movierec.services import Conflict, NotFound
from movierec.services import fake_data as fake


def signup(conn, username):
    """SQL: INSERT INTO users (username) VALUES (%s); commit. A taken username fails the UNIQUE key (1062 -> 409)."""
    if any(u["username"] == username for u in fake.users.values()):
        raise Conflict("Username already taken")
    user_id = max(fake.users, default=0) + 1
    fake.users[user_id] = {"user_id": user_id, "username": username}
    return fake.users[user_id]


def login(conn, username):
    """SQL: SELECT user_id, username FROM users WHERE username = %s."""
    for u in fake.users.values():
        if u["username"] == username:
            return u
    raise NotFound("Unknown username")


def all_users(conn):
    """SQL: SELECT user_id, username FROM users ORDER BY username, user_id."""
    return sorted(fake.users.values(), key=lambda u: (u["username"], u["user_id"]))


def require(conn, user_id):
    """SQL: SELECT 1 FROM users WHERE user_id = %s."""
    if user_id not in fake.users:
        raise NotFound("Unknown user")


def delete(conn, user_id):
    """SQL: DELETE FROM users WHERE user_id = %s; commit. The user's ratings, saved movies, preferences and runs go
    with it through ON DELETE CASCADE foreign keys."""
    del fake.users[user_id]
    for table in (fake.ratings, fake.saved):
        for key in [k for k in table if k[0] == user_id]:
            del table[key]
    fake.prefs.pop(user_id, None)
    fake.runs[:] = [r for r in fake.runs if r["user_id"] != user_id]
    fake.dismissed -= {k for k in fake.dismissed if k[0] == user_id}
