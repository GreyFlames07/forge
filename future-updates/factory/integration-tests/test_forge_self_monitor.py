"""Durable repository audit limits, exact-source capture and native selector boundaries."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "forge_self_monitor", ROOT / ".forge/scripts/maintain/forge.py"
)
monitor = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = monitor
spec.loader.exec_module(monitor)


def git(root: Path, *args: str) -> str:
    """Run local Git without touching another checkout."""
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()


def repository(root: Path) -> None:
    """Create isolated Forge knowledge source with explicit local-only generated paths."""
    root.mkdir()
    (root / ".gitignore").write_text(".forge/local/\n.env*\n!.env.example\n")
    (root / ".forge/knowledge").mkdir(parents=True)
    (root / ".forge/knowledge/runtime.md").write_text("Forge runtime guidance\n")
    git(root, "init", "-b", "codex/test-monitor")
    git(root, "add", ".")
    git(
        root,
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@localhost",
        "commit",
        "-qm",
        "chore: source",
    )


# @forge:test_case
# id: forge_self_monitor_source_safety
# symbol: test_snapshot_preserves_dirty_owner_and_rejects_source_races
# name: Forge monitor source safety
# description: Capture actual dirty Git source without changing owner history/index, exclude
#   ignored credentials/generated data and reject mixed captures.
# verifies:
# - criterion: criterion:maintenance_audit_snapshot
#   description: Disposable repositories prove isolated capture never mutates the owner's source.
# @forge:end
def test_snapshot_preserves_dirty_owner_and_rejects_source_races(tmp_path: Path) -> None:
    owner = tmp_path / "owner"
    repository(owner)
    (owner / ".forge/knowledge/runtime.md").write_text("Updated Forge runtime\n")
    (owner / "new.md").write_text("New Forge context\n")
    (owner / ".env").write_text("PRIVATE=not-a-real-secret")
    (owner / ".forge/maintenance.yaml").write_text(json.dumps({"version": 1, "enabled": True}))
    identity = monitor.source_identity(owner)
    head, index = git(owner, "rev-parse", "HEAD"), git(owner, "diff", "--cached")
    target = tmp_path / "job/candidate"
    target.parent.mkdir()
    revision = monitor.snapshot(owner, target, identity)
    assert revision == git(target, "rev-parse", "HEAD")
    assert not (target / ".env").exists()
    assert not json.loads((target / ".forge/maintenance.yaml").read_text())["enabled"]
    assert json.loads((owner / ".forge/maintenance.yaml").read_text())["enabled"]
    assert (target / "new.md").read_text() == "New Forge context\n"
    assert (target / ".forge/knowledge/runtime.md").read_text() == "Updated Forge runtime\n"
    assert git(owner, "rev-parse", "HEAD") == head
    assert git(owner, "diff", "--cached") == index
    assert monitor.source_identity(owner) == identity
    (owner / "new.md").write_text("Concurrent edit\n")
    with pytest.raises(ValueError, match="changed during capture"):
        monitor.snapshot(owner, tmp_path / "raced", identity)


def test_snapshot_rejects_external_source_symlink(tmp_path: Path) -> None:
    owner = tmp_path / "owner"
    repository(owner)
    outside = tmp_path / "private.txt"
    outside.write_text("private")
    (owner / "linked.py").symlink_to(outside)
    with pytest.raises(ValueError, match="external source symlink"):
        monitor.snapshot(owner, tmp_path / "copy", monitor.source_identity(owner))


@pytest.mark.parametrize(
    "case",
    [
        {"framework": "pytest", "selector": "../../private.py"},
        {"framework": "pytest", "selector": "scripts/prepare_release.py"},
        {"framework": "pytest", "selector": "packages/cli/tests/test_work.py;echo"},
        {"framework": "shell", "selector": "packages/cli/tests/test_work.py"},
    ],
)
def test_regression_manifest_never_selects_shell_or_non_test_code(
    tmp_path: Path, case: dict
) -> None:
    directory = tmp_path / ".forge/local"
    directory.mkdir(parents=True)
    (directory / "maintenance-audit.json").write_text(json.dumps({"regressions": [case]}))
    with pytest.raises(ValueError):
        monitor.regressions(tmp_path)


# @forge:test_case
# id: forge_self_monitor_durable_limits
# symbol: test_cycle_reserves_once_and_restart_blocks_uncertain_dispatch
# name: Forge monitor durable limits
# description: Persist dispatch before invocation, recover interruption without redispatch, and
#   enforce unchanged-source blocking on actual JSON records.
# verifies:
# - criterion: criterion:maintenance_audit_bounds
#   description: Restarted controller state cannot rerun an uncertain native process.
# @forge:end
def test_cycle_reserves_once_and_restart_blocks_uncertain_dispatch(
    tmp_path: Path, monkeypatch
) -> None:
    root = tmp_path / "owner"
    repository(root)
    config = {
        "checks": ["native"],
        "audit_interval_seconds": 21600,
        "max_pending": 3,
        "max_agents_per_day": 2,
        "max_jobs": 20,
    }
    monkeypatch.setattr(monitor, "configuration", lambda _: config)
    monkeypatch.setattr(monitor, "settings", lambda _: {"enabled": True})
    monkeypatch.setattr(monitor, "run_checks", lambda *args, **kw: {"state": "passed"})
    calls = []

    def interrupted(owner, settings, source, incident, checks):
        calls.append(incident["id"])
        state = json.loads((root / ".forge/local/self-monitor/state.json").read_text())
        assert state["attempts"][-1]["state"] == "running"
        raise KeyboardInterrupt()

    monkeypatch.setattr(monitor, "audit", interrupted)
    with pytest.raises(KeyboardInterrupt):
        monitor.cycle(root)
    assert len(calls) == 1
    second = monitor.cycle(root)
    assert second["state"] == "already_audited_source"
    assert not second["agent_dispatched"]
    assert len(calls) == 1


@pytest.mark.parametrize("guard", ["max_pending", "max_agents_per_day"])
def test_cycle_enforces_pending_and_daily_limits(tmp_path: Path, monkeypatch, guard: str) -> None:
    root = tmp_path / "owner"
    repository(root)
    config = {
        "checks": ["native"],
        "audit_interval_seconds": 600,
        "max_pending": 1,
        "max_agents_per_day": 1,
        "max_jobs": 20,
    }
    monkeypatch.setattr(monitor, "configuration", lambda _: config)
    monkeypatch.setattr(monitor, "settings", lambda _: {"enabled": True})
    monkeypatch.setattr(monitor, "run_checks", lambda *args, **kw: {"state": "passed"})
    monkeypatch.setattr(
        monitor, "audit", lambda *args: pytest.fail("Guard allowed native dispatch")
    )
    if guard == "max_pending":
        monkeypatch.setattr(monitor, "pending", lambda _: [{"id": "existing"}])
    else:
        directory = root / ".forge/local/self-monitor"
        directory.mkdir(parents=True)
        (directory / "state.json").write_text(
            json.dumps(
                {
                    "attempts": [
                        {
                            "source_digest": "other",
                            "state": "completed",
                            "day": monitor.datetime.now(monitor.UTC).date().isoformat(),
                            "at": 0,
                        }
                    ]
                }
            )
        )
    result = monitor.cycle(root)
    assert result["state"] == (
        "awaiting_reviews" if guard == "max_pending" else "daily_agent_limit"
    )
    assert not result["agent_dispatched"]


def test_cycle_recovers_reserved_unknown_work_without_redispatch(
    tmp_path: Path, monkeypatch
) -> None:
    """A persisted running reservation from a dead process becomes blocked, never retried."""
    root = tmp_path / "owner"
    repository(root)
    config = {
        "checks": ["native"],
        "audit_interval_seconds": 600,
        "max_pending": 3,
        "max_agents_per_day": 2,
        "max_jobs": 20,
    }
    monkeypatch.setattr(monitor, "configuration", lambda _: config)
    monkeypatch.setattr(monitor, "settings", lambda _: {"enabled": True})
    monkeypatch.setattr(monitor, "run_checks", lambda *args, **kw: {"state": "passed"})
    monkeypatch.setattr(
        monitor, "audit", lambda *args: pytest.fail("Interrupted work was redispatched")
    )
    source = monitor.source_identity(root)
    directory = root / ".forge/local/self-monitor"
    directory.mkdir(parents=True)
    key = "INC-interrupted"
    monitor.write(
        directory / "state.json",
        {
            "attempts": [
                {
                    "incident": key,
                    "source_digest": source["working_tree_digest"],
                    "state": "running",
                    "day": "2000-01-01",
                    "at": 0,
                }
            ]
        },
    )
    episodes = monitor.Records(root / ".forge/local/maintenance/incidents")
    episodes.put(key, {"id": key, "state": "investigating", "dispatch": "running"})
    result = monitor.cycle(root)
    assert result["state"] == "already_audited_source"
    assert episodes.get(key)["state"] == "blocked"
    assert episodes.get(key)["dispatch"] == "unknown"
    assert monitor.read_object(directory / "state.json")["attempts"][0]["state"] == "unknown"


def test_dependency_symlinks_stay_out_of_candidate_source(tmp_path: Path) -> None:
    """Actual Git must ignore dependency symlinks while still exposing new native tests."""
    root = tmp_path / "owner"
    repository(root)
    outside = tmp_path / "dependencies"
    outside.mkdir()
    (root / "apps/dashboard").mkdir(parents=True)
    (root / "packages/model").mkdir(parents=True)
    (root / "apps/dashboard/node_modules").symlink_to(outside, target_is_directory=True)
    (root / "packages/model/.venv").symlink_to(outside, target_is_directory=True)
    (root / "tests").mkdir()
    (root / "tests/test_forge_runtime.py").write_text("# New Forge native test\n")
    assert "node_modules" in git(root, "status", "--short", "--untracked-files=all")
    monitor.exclude_runtime_paths(root)
    status = git(root, "status", "--short", "--untracked-files=all")
    assert "node_modules" not in status
    assert ".venv" not in status
    assert "tests/" in status


@pytest.mark.parametrize("with_xml", [False, True])
def test_failed_native_evidence_never_gets_a_success_badge(tmp_path: Path, with_xml: bool) -> None:
    """A failed check aggregate or actual failing JUnit remains failed in review evidence."""
    source = tmp_path / "candidate"
    source.mkdir()
    report = tmp_path / ("case.xml" if with_xml else "acceptance.json")
    report.write_text(
        '<testsuite><testcase name="native"><failure>real assertion</failure>'
        "</testcase></testsuite>"
        if with_xml
        else '{"state":"failed"}'
    )
    row = monitor.capture_native(
        source,
        tmp_path,
        "INC-check",
        "verification",
        "candidate",
        [report],
        outcome="succeeded" if with_xml else "failed",
    )
    assert row["state"] == "failed"
    directory = source / ".forge/local/maintenance/candidates/INC-check/candidate/.forge/local/runs"
    assert monitor.Records(directory, "run").get(row["id"])["run"]["state"] == "failed"


def test_audit_supplies_the_shared_model_packet_before_native_dispatch(tmp_path, monkeypatch) -> None:
    """Actual packet generation is reused by the controller; no live coding agent is invoked."""
    from forge_cli.views import context

    class ReachedAgent(Exception):
        pass

    monkeypatch.setattr(monitor, "snapshot", lambda *a: "a" * 40)
    monkeypatch.setattr(monitor, "bootstrap", lambda *a: None)
    monkeypatch.setattr(monitor, "inventory", lambda *a: {"checks": {}})
    monkeypatch.setattr(monitor, "context", lambda source, *a, **kw: context(ROOT, *a, **kw))

    def agent(source, agent, prompt, *args):
        packet = json.loads((tmp_path / ".forge/local/self-monitor/jobs/INC-context/context.json")
                            .read_text())
        assert packet["origin"] == "continuous_audit"
        assert packet["obligations"]["flows"]
        assert packet["obligations"]["tests"]
        assert '"obligations"' in prompt
        raise ReachedAgent

    monkeypatch.setattr(monitor, "invoke_native", agent)
    with pytest.raises(ReachedAgent):
        monitor.audit(tmp_path, {"agent_timeout_seconds": 60}, {}, {"id": "INC-context"}, {})
