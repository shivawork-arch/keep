import pytest
from fastapi.testclient import TestClient

from app import main

TUNNEL = {"cf-connecting-ip": "203.0.113.7"}  # cloudflared adds this to every tunnelled request


@pytest.fixture
def client():
    return TestClient(main.app)  # no lifespan: blocked requests must not reach any database


@pytest.mark.parametrize("method, path", [
    ("GET", "/stats"), ("GET", "/graph"), ("GET", "/decisions/KEEP-D-001"), ("GET", "/openapi.json"),
    ("POST", "/ask"), ("POST", "/agents/pr-review"), ("POST", "/decisions"),
])
def test_tunnel_cannot_reach_private_endpoints(client, method, path):
    assert client.request(method, path, headers=TUNNEL).status_code == 404


def test_tunnel_reaches_only_the_webhook_and_health():
    assert main.is_public_path("/github/webhook")
    assert main.is_public_path("/health")
    assert not main.is_public_path("/health-report")
