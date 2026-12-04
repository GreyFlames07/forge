"""Ticket contract, concurrent edits and one-shot agent handoff regressions."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from forge_cli.work import WorkStore


def ticket() -> dict:
    """Return a generic ready ticket with explicit acceptance criteria."""
    return {
        "version": 1,
        "id": "WORK-1",
        "title": "Repair notes",
        "type": "bug",
        "status": "ready",
        "priority": "normal",
        "description": "Repair failed writes",
        "model_refs": [],
        "acceptance": [{"id": "AC1", "description": "Writes persist"}],
        "verification": {},
        "delivery": {"base_branch": "main"},
    }


# @forge:test_case
# id: project_work_contract
# name: Project Work Contract
# description: Exercise durable ticket validation, edit conflicts and concurrent one-shot claims.
# verifies:
# - criterion: criterion:ticket_edit_integrity
#   description: Check durable ticket revisions, conflicts and acceptance IDs.
# - criterion: criterion:single_checkout_handoff
#   description: Check duplicate launch suppression and one-shot claims.
# @forge:end
def test_ticket_conflicts_and_claim_once(tmp_path: Path) -> None:
    store = WorkStore(tmp_path / "work.sqlite")
    original = ticket()
    revision = store.save(original, 0)["revision"]
    assert revision > 0
    assert store.save(original, 0)["revision"] == revision
    with pytest.raises(ValueError, match="changed"):
        store.save({**original, "title": "Conflicting change"}, 0)
    store.launch("WORK-1", "codex", "request-1", "alice", "machine")
    assert store.launch("WORK-1", "codex", "request-1", "alice", "machine") == "request-1"
    with pytest.raises(ValueError, match="another launch"):
        store.launch("WORK-1", "claude", "request-1", "alice", "machine")
    with ThreadPoolExecutor(max_workers=2) as pool:
        claimed = list(pool.map(lambda _: store.claim("alice", "machine"), range(2)))
    assert sum(run is not None for run in claimed) == 1
    assert store.claim("bob", "different-machine") is None
    with pytest.raises(ValueError):
        store.report("request-1", "bob", "machine", "completed", "")
    store.report("request-1", "alice", "machine", "completed", "Review required")
    assert store.listing("alice")["launches"][0]["state"] == "completed"
    assert store.listing()["tickets"][0]["ticket"]["status"] == "ready"


def test_ready_criteria_and_traversal_rejected(tmp_path: Path) -> None:
    store = WorkStore(tmp_path / "work.sqlite")
    with pytest.raises(ValueError, match="acceptance"):
        store.save({**ticket(), "acceptance": []}, 0)
    store.save(ticket(), 0)
    with pytest.raises(ValueError):
        store.launch("WORK-1", "codex", "../escape", "alice", "machine")


def test_e2e_requires_matching_deployment_and_immutable_evidence(tmp_path: Path) -> None:
    store = WorkStore(tmp_path / "work.sqlite")
    store.save(ticket(), 0)
    evidence = {
        "id": "test-1",
        "ticket": "WORK-1",
        "ticket_digest": "a" * 64,
        "source_clean": True,
        "collected_at": "2026-11-11T12:00:00+00:00",
        "layer": "e2e",
        "revision": "b" * 40,
        "working_tree_digest": None,
        "environment": "staging",
        "deployed_revision": "c" * 40,
        "substitutes": [],
        "artifacts": {"report.json": "d" * 64},
        "tests": [{"id": "test", "status": "passed", "criteria": ["AC1"]}],
    }
    with pytest.raises(ValueError, match="tested revision"):
        store.evidence(evidence)
    evidence["deployed_revision"] = "b" * 40
    store.evidence(evidence)
    store.evidence(evidence)
    with pytest.raises(ValueError, match="overwritten"):
        store.evidence({**evidence, "substitutes": ["mock database"]})
    assert len(store.listing()["evidence"]) == 1


def test_connector_replays_terminal_outbox_without_relaunch(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Reconnect flushes a saved completion through a local HTTP service before claiming work."""
    import hashlib
    import json
    import subprocess
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    from forge_cli.agent_handoff import connect

    received = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            value = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            received.append(value)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps({"launch": None}).encode())

        def log_message(self, *args: object) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
        subprocess.run(
            ["git", "remote", "add", "origin", "https://github.com/example/notes.git"],
            cwd=tmp_path,
            check=True,
        )
        origin = f"http://127.0.0.1:{server.server_port}"
        namespace = hashlib.sha256((origin + "example/notes" + "machine").encode()).hexdigest()
        outbox = tmp_path / ".forge/local/connector-outbox" / namespace
        outbox.mkdir(parents=True)
        (outbox / "completion.json").write_text(
            json.dumps(
                {
                    "action": "report",
                    "id": "request",
                    "state": "completed",
                    "detail": "Review required",
                }
            )
        )
        connect(tmp_path, origin, "example/notes", "machine", "test-token", once=True)
        assert [value["action"] for value in received] == ["report", "claim"]
        assert not list(outbox.iterdir())
    finally:
        server.shutdown()
        server.server_close()


def test_status_and_pr_links_do_not_invalidate_acceptance(tmp_path: Path) -> None:
    """Only a change in verification intent invalidates linked test evidence."""
    store = WorkStore(tmp_path / "work.sqlite")
    value = ticket()
    store.save(value, 0)
    original = store.listing()["tickets"][0]["digest"]
    value["status"] = "done"
    value["delivery"]["pull_request"] = "https://github.com/example/notes/pull/1"
    store.save(value, store.listing()["tickets"][0]["revision"])
    assert store.listing()["tickets"][0]["digest"] == original
    value["acceptance"][0]["description"] = "New acceptance requirement"
    store.save(value, store.listing()["tickets"][0]["revision"])
    assert store.listing()["tickets"][0]["digest"] != original


def test_delayed_completion_after_reconciliation_can_be_replayed(tmp_path: Path) -> None:
    """An owned final report after offline reconciliation does not wedge its outbox."""
    store = WorkStore(tmp_path / "work.sqlite")
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "request", "alice", "machine")
    store.claim("alice", "machine")
    row = store.launches.get("request")
    store.launches.put("request", {**row, "updated": 0})
    store.reconcile("request", "alice")
    with pytest.raises(ValueError):
        store.report("request", "alice", "machine", "running", "Late heartbeat")
    store.report("request", "alice", "machine", "completed", "Review required")
    store.report("request", "alice", "machine", "completed", "Review required")
    assert store.listing("alice")["launches"][0]["state"] == "completed"


def test_agent_handoff_exposes_the_running_forge_interpreter(
    root: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An agent can use the same Forge installation even if global forge is stale."""
    import sys

    from forge_cli import agent_handoff

    executable = tmp_path / "agent"
    capture = tmp_path / "interpreter"
    executable.write_text('#!/bin/sh\nprintf "%s" "$FORGE_PYTHON" > "$CAPTURE"\n')
    executable.chmod(0o755)
    monkeypatch.setenv("CAPTURE", str(capture))
    monkeypatch.setattr(agent_handoff.shutil, "which", lambda _: str(executable))
    monkeypatch.setattr(agent_handoff, "context", lambda *args: ("", False))
    states: list[str] = []
    agent_handoff.run_agent(
        root,
        {"ticket_data": ticket(), "agent": "codex", "id": "handoff-version"},
        lambda state, detail: states.append(state),
    )
    assert capture.read_text() == sys.executable
    assert states[-1] == "completed"
