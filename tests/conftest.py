"""API tests run against the test database, built with:

    python scripts/setup_db.py --database movie_rec_test --sample --reset

They log in as movie_app from config.ini. Set MOVIEREC_TEST_DB to use another database. Every user a test creates
is named zz_test_..., and they are deleted (with everything they own) after each test. Passwords are hashed with
cheap argon2 settings here so the tests stay fast; the app itself uses the library's defaults.
"""
import itertools
import os

import pymysql
import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient

from movierec import auth, config, db
from movierec.api.main import app
from movierec.services import recs

TEST_DB = os.environ.get("MOVIEREC_TEST_DB", "movie_rec_test")
_names = itertools.count(1)


@pytest.fixture(scope="session")
def test_db():
    if config.MYSQL is None:
        pytest.skip("No config.ini: run python scripts/setup_db.py")
    original = config.MYSQL
    config.MYSQL = {**original, "database": TEST_DB}
    recs._catalog = None  # don't reuse a catalog loaded from another database
    try:
        with db.connect():
            pass
    except pymysql.MySQLError as exc:
        config.MYSQL = original
        pytest.skip(f"Test database {TEST_DB} unavailable ({exc.args[-1]}). Build it with: "
                    f"python scripts/setup_db.py --database {TEST_DB} --sample --reset")
    yield
    config.MYSQL = original
    recs._catalog = None


@pytest.fixture
def sql(test_db):
    """sql(query, args) -> rows, run on the test database (for picking movies and checking tables)."""
    def run(query, args=None):
        with db.connect() as conn, conn.cursor() as cur:
            cur.execute(query, args)
            rows = cur.fetchall()
            conn.commit()
            return rows
    return run


@pytest.fixture
def client(test_db, sql, monkeypatch):
    monkeypatch.setattr(auth, "ph", PasswordHasher(time_cost=1, memory_cost=8, parallelism=1))
    monkeypatch.setattr(auth, "_dummy_hash", None)
    monkeypatch.setattr(auth, "needs_rehash", lambda stored: False)  # never weaken the seeded users' hashes
    with TestClient(app) as c:
        yield c
    sql(r"DELETE FROM users WHERE username LIKE 'zz\_test\_%'")


@pytest.fixture
def new_user(client):
    """new_user() -> the id of a fresh user with no ratings, saved movies or preferences. The client is then logged
    in as that user (its Authorization header carries their token) until the next new_user()."""
    def make():
        r = client.post("/api/users", json={"username": f"zz_test_{os.getpid()}_{next(_names)}",
                                            "password": "test password"})
        assert r.status_code == 201
        client.headers["Authorization"] = f"Bearer {r.json()['token']}"
        return r.json()["user_id"]
    return make
