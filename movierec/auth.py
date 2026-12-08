"""Passwords and login tokens. No database access: services/users.py stores what these return.

Passwords are hashed with argon2id (argon2-cffi): slow and memory-hard on purpose, with a random salt per hash.
The hash string carries the algorithm, settings and salt, so it is the only thing stored (users.password_hash).
Login tokens are random; the client keeps the token and the database keeps only its SHA-256 (user_session),
so a leaked database can't be used to log in.
"""
import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

SESSION_DAYS = 30
ph = PasswordHasher()  # argon2id with the library's recommended settings (about 0.1 s per hash)
_dummy_hash = None


def hash_password(password):
    return ph.hash(password)


def check_password(stored_hash, password):
    """True if the password matches. With stored_hash=None (no such user) it still does the same work, so the
    response time doesn't reveal which usernames exist."""
    global _dummy_hash
    if stored_hash is None:
        _dummy_hash = _dummy_hash or ph.hash("not a real password")
        stored_hash, password = _dummy_hash, password + "\0"  # can never match
    try:
        return ph.verify(stored_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def needs_rehash(stored_hash):
    """True when the hash was made with older settings; re-hash the password after a successful login."""
    return ph.check_needs_rehash(stored_hash)


def new_token():
    """(token for the client, its hash for the database)."""
    token = secrets.token_urlsafe(32)
    return token, token_hash(token)


def token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()
