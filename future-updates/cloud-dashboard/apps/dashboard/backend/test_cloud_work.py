"""GitHub permission and account isolation at the cloud work boundary."""

import importlib.util
import json
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).parent))
SPEC = importlib.util.spec_from_file_location(
    "cloud_work_api", Path(__file__).with_name("work.py")
)
assert SPEC and SPEC.loader
work = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(work)


# @forge:test_case
# id: cloud_work_authorization
# name: Cloud Work Authorization
# description: Exercise real work persistence with substituted GitHub permissions and identities.
# verifies:
# - criterion: criterion:single_checkout_handoff
#   description: Reject unauthorized mutations and isolate account sessions.
# @forge:end
def test_permissions_and_account_scope(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))
    push = False
    user = 1
    calls = []

    def download(url: str, token: str, limit: int) -> bytes:
        calls.append((url, token))
        if url.endswith("/user"):
            return json.dumps({"id": user, "login": "user" + str(user)}).encode()
        if "/branches/" in url:
            return json.dumps({"commit": {"sha": "a" * 40}}).encode()
        if "/git/trees/" in url:
            return json.dumps({"truncated": False, "tree": []}).encode()
        return json.dumps({"permission": "write" if push else "read"}).encode()

    monkeypatch.setattr(work, "download", download)
    with pytest.raises(ValueError, match="write access"):
        work.handle(
            {
                "repository": "example/notes",
                "token": "private",
                "action": "claim",
                "connector": "machine",
            }
        )
    assert not list(tmp_path.iterdir())
    push = True
    work.handle(
        {
            "repository": "example/notes",
            "token": "private",
            "action": "claim",
            "connector": "machine",
        }
    )
    user = 2
    result = work.handle(
        {"repository": "example/notes", "token": "private", "action": "list"}
    )
    assert result["connectors"] == []
    assert len(calls) == 10  # each call reauthorizes, including the cached database


def test_denied_github_read_never_uses_database(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))

    def denied(*args: Any) -> bytes:
        raise ValueError("denied")

    monkeypatch.setattr(work, "download", denied)
    with pytest.raises(ValueError, match="denied"):
        work.handle({"repository": "example/notes", "token": "expired"})
    assert not list(tmp_path.iterdir())


def test_existing_cloud_tickets_must_match_branch_before_migration(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Preserve previous data and refuse a cutover until the branch holds it."""
    import hashlib

    from forge_cli.work import WorkStore

    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))
    key = hashlib.sha256(b"example/notes").hexdigest()
    old = WorkStore(tmp_path / ("work-" + key))
    ticket = {
        "version": 1,
        "id": "WORK-1",
        "title": "Existing",
        "type": "bug",
        "status": "ready",
        "priority": "normal",
        "description": "",
        "model_refs": [],
        "acceptance": [{"id": "AC1", "description": "Works"}],
        "verification": {},
        "delivery": {"base_branch": "main"},
    }
    old.save(ticket, 0)
    old.launch("WORK-1", "codex", "request-1", "1", "machine")
    old.reconcile("request-1", "1")
    remote: list[dict[str, Any]] = []

    class TicketSource:
        def __init__(self, *args: Any) -> None:
            self.cache = None

        def get(self, key: str) -> Any:
            return next((t for t in remote if t["id"] == key), None)

        def all(self) -> Any:
            return remote

    def download(url: str, token: str, limit: int) -> bytes:
        if url.endswith("/user"):
            return json.dumps({"id": 1, "login": "user"}).encode()
        return b"{}"

    monkeypatch.setattr(work, "download", download)
    monkeypatch.setattr(work, "GitHubTickets", TicketSource)
    request = {
        "repository": "example/notes",
        "token": "private",
        "action": "list",
        "ref": "main",
    }
    with pytest.raises(ValueError, match="Copy existing cloud ticket"):
        work.handle(request)
    assert old.tickets.get("WORK-1") == ticket
    assert not (old.path / "github-ticket-migration.json").exists()
    remote.append(ticket)
    listing = work.handle(request)
    assert listing["tickets"][0]["ticket"] == ticket
    assert listing["launches"][0]["id"] == "request-1"
    assert old.launches.get("request-1") is not None
    assert (old.path / "github-ticket-migration.json").exists()
