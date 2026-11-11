"""Independent regression checks for durable factory handoffs."""

from pathlib import Path

from forge_cli.work import WorkStore


def ticket(identifier: str) -> dict:
    """Make a ready ticket with an explicit observable acceptance criterion."""
    return {
        "version": 1,
        "id": identifier,
        "title": "Exercise handoff",
        "type": "bug",
        "status": "ready",
        "priority": "normal",
        "description": "Regression",
        "model_refs": [],
        "acceptance": [{"id": "AC1", "description": "Works"}],
        "verification": {},
        "delivery": {"base_branch": "main"},
    }


def test_connector_does_not_claim_two_checkout_writers(tmp_path: Path) -> None:
    """A second ticket waits while the connector already owns a running agent."""
    store = WorkStore(tmp_path / "work.sqlite")
    for number in (1, 2):
        store.save(ticket(f"WORK-{number}"), 0)
        store.launch(f"WORK-{number}", "codex", f"request-{number}", "alice", "checkout")
    first = store.claim("alice", "checkout")
    assert first is not None
    assert store.claim("alice", "checkout") is None
    store.report(first["id"], "alice", "checkout", "completed", "Process exited")
    second = store.claim("alice", "checkout")
    assert second is not None and second["id"] != first["id"]


def test_terminal_report_can_retry_after_lost_response(tmp_path: Path) -> None:
    """A committed completion retried after transport loss remains a success."""
    store = WorkStore(tmp_path / "work.sqlite")
    store.save(ticket("WORK-1"), 0)
    store.launch("WORK-1", "codex", "request-1", "alice", "checkout")
    assert store.claim("alice", "checkout") is not None
    store.report("request-1", "alice", "checkout", "completed", "Process exited")
    store.report("request-1", "alice", "checkout", "completed", "Process exited")
    assert store.listing("alice")["launches"][0]["state"] == "completed"


# @forge:test_case
# id: independent_factory_handoff_regressions
# name: Independent Factory Handoff Regressions
# description: Use real records and filesystem locks to check single checkout writers,
#   repeatable completion reports and evidence chronology independent of upload order.
# verifies: []
# @forge:end
def test_checkout_lock_excludes_another_connector(tmp_path: Path) -> None:
    """An already-owned checkout rejects another launch before starting any CLI."""
    import fcntl

    from forge_cli.agent_handoff import run_agent

    lock_path = tmp_path / ".forge/local/agent-checkout.lock"
    lock_path.parent.mkdir(parents=True)
    reports = []
    with lock_path.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        run_agent(
            tmp_path,
            {"id": "different-connector-request"},
            lambda state, detail: reports.append((state, detail)),
        )
    assert reports == [("failed", "Another coding agent already owns this checkout")]
    assert not (tmp_path / ".forge/local/agent-sessions").exists()


def test_evidence_order_uses_producer_time_not_upload_order(tmp_path: Path) -> None:
    """An older report arriving last cannot displace the newer verification run."""
    store = WorkStore(tmp_path / "work.sqlite")
    store.save(ticket("WORK-1"), 0)
    digest = store.listing()["tickets"][0]["digest"]
    common = {
        "ticket": "WORK-1",
        "ticket_digest": digest,
        "layer": "unit",
        "revision": "a" * 40,
        "environment": "test",
        "deployed_revision": None,
        "substitutes": [],
        "working_tree_digest": "b" * 64,
        "source_clean": True,
        "artifacts": {"native.json": "c" * 64},
        "tests": [{"id": "case", "status": "passed", "criteria": ["AC1"]}],
    }
    store.evidence({**common, "id": "new", "collected_at": "2026-11-11T13:00:00+01:00"})
    store.evidence({**common, "id": "old", "collected_at": "2026-11-11T11:59:59Z"})
    assert [e["id"] for e in store.listing()["evidence"]] == ["new", "old"]
