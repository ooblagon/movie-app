"""Pseudo login: users sign up with a username and log in with it. No passwords."""
import pymysql

from movierec.services import Conflict, NotFound


def signup(conn, username):
    """The UNIQUE key on username rejects a taken name (1062)."""
    with conn.cursor() as cur:
        try:
            cur.execute("INSERT INTO users (username) VALUES (%s)", (username,))
        except pymysql.IntegrityError as exc:
            if exc.args[0] == 1062:
                raise Conflict("Username already taken")
            raise
        user_id = cur.lastrowid
    conn.commit()
    return {"user_id": user_id, "username": username}


def login(conn, username):
    """Usernames compare without case (the column's collation), so the stored spelling is returned."""
    with conn.cursor() as cur:
        cur.execute("SELECT user_id, username FROM users WHERE username = %s", (username,))
        user = cur.fetchone()
    if user is None:
        raise NotFound("Unknown username")
    return user


def all_users(conn):
    with conn.cursor() as cur:
        cur.execute("SELECT user_id, username FROM users ORDER BY username, user_id")
        return cur.fetchall()


def require(conn, user_id):
    with conn.cursor() as cur:
        cur.execute("SELECT 1 FROM users WHERE user_id = %s", (user_id,))
        if cur.fetchone() is None:
            raise NotFound("Unknown user")


def delete(conn, user_id):
    """The user's ratings, saved movies, preferences and runs go with it (ON DELETE CASCADE)."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
    conn.commit()
