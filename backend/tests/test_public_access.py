from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app import main
from app.config import Settings
from tests.fakes import API_KEY, FakeDB

TUNNEL = {"cf-connecting-ip": "203.0.113.7"}  # cloudflared adds this to every tunnelled request
KEY = {"X-KEEP-Key": API_KEY}
PRIVATE = [
    ("GET", "/stats"), ("GET", "/graph"), ("GET", "/activity"), ("GET", "/decisions/KEEP-D-001"), ("GET", "/docs"),
    ("GET", "/openapi.json"), ("POST", "/ask"), ("POST", "/agents/pr-review"), ("POST", "/decisions"),
]


@pytest.fixture
def client():
    main.app.state.settings = SimpleNamespace(keep_api_key=API_KEY)
    return TestClient(main.app)  # no lifespan: blocked requests must not reach any database


@pytest.mark.parametrize("method, path", PRIVATE)
def test_tunnel_cannot_reach_private_endpoints(client, method, path):
    assert client.request(method, path, headers=TUNNEL).status_code == 404


def test_tunnel_is_blocked_even_with_the_key(client):
    assert client.get("/stats", headers={**TUNNEL, **KEY}).status_code == 404


@pytest.mark.parametrize("method, path", PRIVATE)
@pytest.mark.parametrize("headers", [
    {}, {"X-KEEP-Key": ""}, {"X-KEEP-Key": API_KEY[:-1]}, {"X-KEEP-Key": "ké".encode("latin-1")},
], ids=["missing", "empty", "wrong", "non-ascii"])
def test_private_endpoints_need_the_key(client, method, path, headers):
    assert client.request(method, path, headers=headers).status_code == 401


def test_right_key_gets_through(client):
    main.app.state.db = FakeDB()
    assert client.get("/graph", headers=KEY).status_code == 200


def test_every_route_except_the_public_ones_is_locked(client):
    """A new endpoint must be locked by default."""
    paths = {r.path for r in main.app.routes} - main.PUBLIC_PATHS
    assert paths
    for path in paths:
        assert client.get(path).status_code == 401, path


def test_only_the_webhook_and_health_are_public():
    assert main.is_public_path("/github/webhook")
    assert main.is_public_path("/health")
    assert not main.is_public_path("/health-report")


@pytest.mark.parametrize("key", [None, "", "short"])
def test_backend_refuses_to_start_without_a_strong_key(monkeypatch, tmp_path, key):
    for name in ("MONGO_URI", "NEO4J_URI", "NEO4J_USER", "NEO4J_PASSWORD", "OLLAMA_URL", "GITHUB_WEBHOOK_SECRET"):
        monkeypatch.setenv(name, "x")
    monkeypatch.delenv("KEEP_API_KEY", raising=False)
    if key is not None:
        monkeypatch.setenv("KEEP_API_KEY", key)
    with pytest.raises(ValidationError, match="keep_api_key"):
        Settings(_env_file=tmp_path / "missing.env")
