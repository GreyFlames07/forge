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
    store = WorkStore(tmp_path / "work")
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
    store = WorkStore(tmp_path / "work")
    with pytest.raises(ValueError, match="acceptance"):
        store.save({**ticket(), "acceptance": []}, 0)
    store.save(ticket(), 0)
    with pytest.raises(ValueError):
        store.launch("WORK-1", "codex", "../escape", "alice", "machine")


def test_e2e_requires_matching_deployment_and_immutable_evidence(tmp_path: Path) -> None:
    store = WorkStore(tmp_path / "work")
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


def test_status_and_pr_links_do_not_invalidate_acceptance(tmp_path: Path) -> None:
    """Only a change in verification intent invalidates linked test evidence."""
    store = WorkStore(tmp_path / "work")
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
    store = WorkStore(tmp_path / "work")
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
    executable.write_text(f'#!/bin/sh\nprintf "%s" "$FORGE_PYTHON" > "{capture}"\n')
    executable.chmod(0o755)
    monkeypatch.setenv("CAPTURE", str(capture))
    monkeypatch.setattr(agent_handoff.shutil, "which", lambda _: str(executable))
    states: list[str] = []
    agent_handoff.run_agent(
        root,
        {"ticket_data": ticket(), "agent": "codex", "id": "handoff-version"},
        lambda state, detail: states.append(state),
    )
    assert capture.read_text() == sys.executable
    assert states[-1] == "completed"
    import json

    initial = root / ".forge/local/agent-sessions/handoff-version/context.json"
    final = initial.with_name("candidate-context.json")
    assert json.loads(initial.read_text())["origin"] == "ticket"
    assert json.loads(final.read_text())["origin"] == "ticket"


def test_cloud_ticket_edits_leave_source_templates_untouched(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli.work import local_store

    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "fixture")
    templates = root / ".forge/tickets"
    templates.mkdir(exist_ok=True)
    import json

    value = ticket()
    original = json.dumps(value)
    (templates / "WORK-1.json").write_text(original)
    store = local_store(root)
    rev = store.listing()["tickets"][0]["revision"]
    store.save({**value, "title": "Worker edit"}, rev)
    assert (templates / "WORK-1.json").read_text() == original
    assert local_store(root).listing()["tickets"][0]["ticket"]["title"] == "Worker edit"
    fresh = {**value, "id": "WORK-2"}
    store.save(fresh, 0)
    assert not (templates / "WORK-2.json").exists()
    assert len(store.listing()["tickets"]) == 2


def test_cancel_checks_ownership_and_never_replays_a_cancelled_queue(tmp_path: Path) -> None:
    store = WorkStore(tmp_path / "work")
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "cancel-queued", "alice", "machine")
    with pytest.raises(ValueError, match="owned"):
        store.cancel("cancel-queued", "bob")
    store.cancel("cancel-queued", "alice")
    assert store.claim("alice", "machine") is None
    store.launch("WORK-1", "codex", "cancel-running", "alice", "machine")
    store.claim("alice", "machine")
    store.cancel("cancel-running", "alice")
    assert store.launches.get("cancel-running")["cancel_requested"]
    store.report("cancel-running", "alice", "machine", "cancelled", "Stopped by supervisor")
    assert store.listing("alice")["launches"][0]["state"] == "cancelled"


def test_owned_agent_cancellation_kills_native_descendants_and_keeps_changes(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import os
    import time

    from forge_cli import agent_handoff
    from forge_cli.work import local_store

    private = root / ".forge/local/cancel-test"
    private.mkdir(parents=True)
    child_pid = private / "child-pid"
    changed = root / "retained-change.txt"
    executable = private / "codex"
    executable.write_text(f'''#!/bin/sh
printf retained > "{changed}"
sleep 300 &
printf '%s' "$!" > "{child_pid}"
wait
''')
    executable.chmod(0o755)
    monkeypatch.setattr(agent_handoff.shutil, "which", lambda _: str(executable))
    store = local_store(root)
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "cancel-native", "local", "local")
    launch = store.claim("local", "local")
    with ThreadPoolExecutor(1) as pool:
        future = pool.submit(
            agent_handoff.run_agent,
            root,
            launch,
            lambda state, detail: store.report("cancel-native", "local", "local", state, detail),
        )
        deadline = time.monotonic() + 10
        while not child_pid.exists() and time.monotonic() < deadline:
            time.sleep(0.02)
        assert child_pid.exists()
        pid = int(child_pid.read_text())
        store.cancel("cancel-native", "local")
        future.result(timeout=8)
    assert store.launches.get("cancel-native")["state"] == "cancelled"
    assert changed.read_text() == "retained"
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            break
        time.sleep(0.02)
    else:
        pytest.fail("Native descendant survived cancellation")


def test_task_private_store_does_not_change_unrelated_test_project_storage(
    root: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli.work import local_store

    monkeypatch.delenv("FORGE_CLOUD_WORKER_ID", raising=False)
    monkeypatch.setenv("FORGE_TASK_ROOT", str(root))
    local_store(root).save(ticket(), 0)
    assert not (root / ".forge/tickets/WORK-1.json").exists()
    assert (root / ".forge/local/work/tickets/WORK-1.json").is_file()
    other = tmp_path / "independent-project"
    other.mkdir()
    local_store(other).save(ticket(), 0)
    assert (other / ".forge/tickets/WORK-1.json").is_file()
