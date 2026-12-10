"""Accounts and logins: sign up, log in, log out, look up the user behind a token, delete an account."""
import pymysql

from movierec import auth
from movierec.services import Conflict, Unauthorized
from movierec.services.cards import placeholders

# The seeded demo accounts the login page offers as one-click buttons (scripts/seed_fake_users.py; their password
# is DEMO_PASSWORD there). Real accounts are never listed.
DEMO_USERNAMES = ("fake_horror_romance", "fake_scifi_fan", "fake_new_user")


def signup(conn, username, password):
    """Create the account and log it in. The UNIQUE key on username rejects a taken name (1062)."""
    with conn.cursor() as cur:
        try:
            cur.execute("INSERT INTO users (username, password_hash) VALUES (%s, %s)",
                        (username, auth.hash_password(password)))
        except pymysql.IntegrityError as exc:
            if exc.args[0] == 1062:
                raise Conflict("Username already taken")
            raise
        user = {"user_id": cur.lastrowid, "username": username}
    return {**user, "token": _start_session(conn, user["user_id"])}


def login(conn, username, password):
    """The same 401 for an unknown username and a wrong password, so neither reveals which usernames exist.
    Usernames compare without case (the column's collation)."""
    with conn.cursor() as cur:
        cur.execute("SELECT user_id, username, password_hash FROM users WHERE username = %s", (username,))
        row = cur.fetchone()
    if not auth.check_password(row["password_hash"] if row else None, password):
        raise Unauthorized("Invalid username or password")
    if auth.needs_rehash(row["password_hash"]):
        with conn.cursor() as cur:
            cur.execute("UPDATE users SET password_hash = %s WHERE user_id = %s",
                        (auth.hash_password(password), row["user_id"]))
    return {"user_id": row["user_id"], "username": row["username"], "token": _start_session(conn, row["user_id"])}


def demo_users(conn):
    with conn.cursor() as cur:
        cur.execute(f"SELECT user_id, username FROM users WHERE username IN ({placeholders(DEMO_USERNAMES)})"
                    " ORDER BY username", DEMO_USERNAMES)
        return cur.fetchall()


def _start_session(conn, user_id):
    """Store the new token's hash, clear the user's expired sessions, commit; return the token."""
    token, token_hash = auth.new_token()
    with conn.cursor() as cur:
        cur.execute("DELETE FROM user_session WHERE user_id = %s AND expires_at <= now()", (user_id,))
        cur.execute("INSERT INTO user_session (token_hash, user_id, expires_at)"
                    " VALUES (%s, %s, now() + INTERVAL %s DAY)", (token_hash, user_id, auth.SESSION_DAYS))
    conn.commit()
    return token


def from_token(conn, token):
    """The user a live token belongs to, or Unauthorized."""
    with conn.cursor() as cur:
        cur.execute("""SELECT u.user_id, u.username
                       FROM user_session s JOIN users u ON u.user_id = s.user_id
                       WHERE s.token_hash = %s AND s.expires_at > now()""", (auth.token_hash(token),))
        user = cur.fetchone()
    if user is None:
        raise Unauthorized("Not logged in, or the login has expired")
    return user


def logout(conn, token):
    with conn.cursor() as cur:
        cur.execute("DELETE FROM user_session WHERE token_hash = %s", (auth.token_hash(token),))
    conn.commit()


def delete(conn, user_id):
    """The user's sessions, ratings, saved movies, preferences and runs go with it (ON DELETE CASCADE)."""
    with conn.cursor() as cur:
        cur.execute("DELETE FROM users WHERE user_id = %s", (user_id,))
    conn.commit()
