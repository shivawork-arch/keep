import asyncio

import httpx
import pytest

from app.github_api import GitHub, GitHubError


def github_that_answers(status: int, body: dict, seen: list[str]) -> GitHub:
    """A GitHub client whose network is fake: it notes each request and always gives this answer."""
    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(f"{request.method} {request.url.path}")
        return httpx.Response(status, json=body)

    return GitHub("fake-token", client=httpx.AsyncClient(transport=httpx.MockTransport(answer)))


@pytest.mark.parametrize("level", ["admin", "write", "read", "none"])
def test_user_permission_returns_githubs_answer(level):
    seen = []
    gh = github_that_answers(200, {"permission": level, "role_name": "custom"}, seen)
    assert asyncio.run(gh.user_permission("o/r", "alice")) == level
    assert seen == ["GET /repos/o/r/collaborators/alice/permission"]


def test_user_permission_fails_loudly_when_github_refuses():
    gh = github_that_answers(404, {"message": "Not Found"}, [])
    with pytest.raises(GitHubError):
        asyncio.run(gh.user_permission("o/r", "ghost"))
