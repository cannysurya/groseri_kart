import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from backend.database import get_session
from backend.main import app


@pytest.fixture(name="client")
def client_fixture():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)

    def get_session_override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = get_session_override
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def test_auth_disabled_when_no_password(client: TestClient, monkeypatch):
    monkeypatch.delenv("APP_PASSWORD", raising=False)

    status_resp = client.get("/api/auth/status")
    assert status_resp.status_code == 200
    assert status_resp.json() == {"auth_enabled": False, "authenticated": True}

    items_resp = client.get("/api/items")
    assert items_resp.status_code == 200


def test_auth_login_cookie_flow(client: TestClient, monkeypatch):
    monkeypatch.setenv("APP_PASSWORD", "secret123")

    # Health endpoint remains public
    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200

    # Protected API rejects unauthenticated requests
    unauth_items = client.get("/api/items")
    assert unauth_items.status_code == 401

    status_before = client.get("/api/auth/status")
    assert status_before.status_code == 200
    assert status_before.json() == {"auth_enabled": True, "authenticated": False}

    # Wrong passcode fails
    bad_login = client.post("/api/auth/login", json={"password": "wrong"})
    assert bad_login.status_code == 401

    # Correct passcode sets persistent cookie
    good_login = client.post("/api/auth/login", json={"password": "secret123"})
    assert good_login.status_code == 200
    assert good_login.json() == {"authenticated": True}
    assert "groseri_session" in good_login.cookies

    # Subsequent requests succeed with cookie
    auth_items = client.get("/api/items")
    assert auth_items.status_code == 200

    status_after = client.get("/api/auth/status")
    assert status_after.json() == {"auth_enabled": True, "authenticated": True}

    # Logout clears cookie
    logout_resp = client.post("/api/auth/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json() == {"authenticated": False}

    after_logout = client.get("/api/items")
    assert after_logout.status_code == 401
