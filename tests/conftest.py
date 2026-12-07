import pytest
from fastapi.testclient import TestClient

from movierec import config
from movierec.api.main import app
from movierec.db import get_db
from movierec.services import fake_data


@pytest.fixture
def client(monkeypatch):
    """A client on fresh fake data, even if config.ini exists."""
    fake_data.reset()
    monkeypatch.setattr(config, "MYSQL", None)  # health check and startup skip MySQL too
    app.dependency_overrides[get_db] = lambda: None
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
