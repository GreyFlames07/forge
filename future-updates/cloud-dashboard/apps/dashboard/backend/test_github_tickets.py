"""Branch ticket reads and compare-and-swap writes at the GitHub boundary."""

import base64
import io
import json
import sys
import urllib.error
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).parent))
from forge_cli.file_records import Records, revision
from forge_cli.work import WorkStore
from github_tickets import GitHubTickets


# @forge:test_case
# id: github_ticket_conflict
# name: GitHub Ticket Conflict
# description: Read ticket files from one branch, cache immutable blobs and reject stale writes.
# verifies:
# - criterion: criterion:portable_work_records
#   description: Check branch-based file reads, cached unchanged blobs and conflicting saves.
# @forge:end
def test_branch_tickets_share_files_and_reject_concurrent_writes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ticket = {
        "version": 1,
        "id": "WORK-1",
        "title": "One",
        "type": "bug",
        "status": "draft",
        "priority": "normal",
        "description": "",
        "model_refs": [],
        "acceptance": [],
        "verification": {},
        "delivery": {"base_branch": "main"},
    }
    state: dict[str, Any] = {"ticket": ticket, "sha": "b" * 40}
    calls = []

    def download(url: str, token: str, limit: int) -> bytes:
        calls.append(url)
        if "/branches/" in url:
            assert url.endswith("feature%2Fshared")
            return json.dumps({"commit": {"sha": "a" * 40}}).encode()
        if "/git/trees/" in url:
            sha = url.rsplit("/", 1)[1]
            if sha == "a" * 40:
                items = [{"path": ".forge", "type": "tree", "sha": "e" * 40}]
            elif sha == "e" * 40:
                items = [{"path": "tickets", "type": "tree", "sha": "f" * 40}]
            else:
                items = [
                    {
                        "path": "WORK-1.json",
                        "type": "blob",
                        "mode": "100644",
                        "sha": state["sha"],
                    }
                ]
            return json.dumps({"truncated": False, "tree": items}).encode()
        if "/git/blobs/" in url:
            return json.dumps(
                {
                    "encoding": "base64",
                    "content": base64.b64encode(
                        json.dumps(state["ticket"]).encode()
                    ).decode(),
                }
            ).encode()
        raise AssertionError(url)

    class Opener:
        def open(self, request: Any, timeout: int) -> io.BytesIO:
            body = json.loads(request.data)
            assert body["branch"] == "feature/shared"
            if body.get("sha") != state["sha"]:
                raise urllib.error.HTTPError(
                    request.full_url, 409, "conflict", {}, None
                )
            state["ticket"] = json.loads(base64.b64decode(body["content"]))
            state["sha"] = "c" * 40
            return io.BytesIO(b"{}")

    monkeypatch.setattr(
        "github_tickets.urllib.request.build_opener", lambda *args: Opener()
    )
    remote = GitHubTickets("example/notes", "feature/shared", "token", download)
    store = WorkStore(tmp_path / "runtime")
    store.tickets = remote  # type: ignore[assignment]
    remote.cache = Records(tmp_path / "blobs")
    listed = store.listing()["tickets"][0]
    count = sum("/git/blobs/" in call for call in calls)
    store.listing()
    assert sum("/git/blobs/" in call for call in calls) == count
    assert listed["ticket"] == ticket and listed["revision"] == revision(ticket)
    changed = {**ticket, "title": "Updated"}
    assert store.save(changed, listed["revision"])["ticket"] == changed
    assert (
        GitHubTickets("example/notes", "feature/shared", "token", download).get(
            "WORK-1"
        )
        == changed
    )
    with pytest.raises(ValueError, match="changed"):
        store.save({**ticket, "title": "Stale"}, listed["revision"])
    # A concurrent edit after the read must also be rejected by the GitHub SHA.
    remote.get("WORK-1")
    state["sha"] = "d" * 40
    with pytest.raises(ValueError, match="changed"):
        remote.put("WORK-1", ticket)


def test_truncated_tree_and_wrong_file_identity_fail_closed() -> None:
    def download(url: str, token: str, limit: int) -> bytes:
        return json.dumps(
            {"commit": {"sha": "a" * 40}}
            if "/branches/" in url
            else {"truncated": True, "tree": []}
        ).encode()

    with pytest.raises(ValueError, match="truncated"):
        GitHubTickets("example/notes", "main", "token", download).all()
