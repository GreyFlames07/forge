"""Real Git synchronization and task isolation; no substituted Git implementation."""

import subprocess
from pathlib import Path
from typing import Any

import pytest

from forge_cli.checkout import checkout_guard
from forge_cli.cloud_sync import status, synchronize
from forge_cli.work import local_store


def git(root: Path, *args: str) -> str:
    """Invoke the actual local Git implementation for isolated acceptance fixtures."""
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()


@pytest.fixture
def repositories(root: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Path, Path, Path]:
    """Create a client, bare remote and independently cloned worker repository."""
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "test-sync")
    remote = root.parent / (root.name + "-remote.git")
    worker = root.parent / (root.name + "-worker")
    git(root, "init", "-b", "main")
    git(root, "config", "user.name", "Sync acceptance")
    git(root, "config", "user.email", "sync@example.invalid")
    (root / "README.md").write_text("baseline\n")
    git(root, "add", ".")
    git(root, "commit", "-m", "test: baseline")
    git(root, "init", "--bare", str(remote))
    git(root, "remote", "add", "origin", str(remote))
    git(root, "push", "origin", "main")
    git(root, "clone", "--branch", "main", str(remote), str(worker))
    git(worker, "config", "user.name", "Worker test")
    git(worker, "config", "user.email", "worker@example.invalid")
    return root, remote, worker


def push(client: Path) -> str:
    """Publish a new committed revision through the actual bare remote."""
    (client / "README.md").write_text("pushed update\n")
    git(client, "add", "README.md")
    git(client, "commit", "-m", "test: publish update")
    git(client, "push", "origin", "main")
    return git(client, "rev-parse", "HEAD")


# @forge:test_case
# id: safe_cloud_checkout_git_sync
# name: Safe Cloud Checkout Git Synchronization
# description: Push to a real isolated bare remote and exercise fast-forward, dirty/index/untracked
#   preservation, active leases, unresolved sessions, divergence and fetch errors.
# verifies:
# - criterion: criterion:cloud_checkout_safe_sync
#   description: Only idle clean histories advance; local work and unresolved sessions survive.
# - criterion: criterion:cloud_checkout_visibility
#   description: Report actual branch/commit and last-fetched pending or failure state.
# @forge:end
def test_pushed_commit_fast_forwards_and_repeats_without_changes(repositories: tuple) -> None:
    client, _, worker = repositories
    revision = push(client)
    observed = synchronize(worker)
    assert observed["state"] == "synced"
    assert observed["commit"] == observed["remote_commit"] == revision
    assert observed["branch"] == "main"
    assert (worker / "README.md").read_text() == "pushed update\n"
    assert synchronize(worker)["commit"] == revision


@pytest.mark.parametrize("kind", ["tracked", "staged", "untracked"])
def test_dirty_files_survive_pending_update(repositories: tuple, kind: str) -> None:
    client, _, worker = repositories
    before = git(worker, "rev-parse", "HEAD")
    path = worker / ("README.md" if kind != "untracked" else "agent-notes.txt")
    path.write_text("worker edits must survive\n")
    if kind == "staged":
        git(worker, "add", path.name)
    revision = push(client)
    observed = synchronize(worker)
    assert observed["state"] == "update_pending" and observed["dirty"]
    assert observed["commit"] == before and observed["remote_commit"] == revision
    assert path.read_text() == "worker edits must survive\n"


def test_agent_lease_blocks_update_then_releases(repositories: tuple) -> None:
    client, _, worker = repositories
    before = git(worker, "rev-parse", "HEAD")
    revision = push(client)
    with checkout_guard(worker):
        observed = synchronize(worker)
        assert observed["state"] == "update_pending"
        assert git(worker, "rev-parse", "HEAD") == before
    assert synchronize(worker)["commit"] == revision


@pytest.mark.parametrize("state", ["queued", "running", "unknown"])
def test_unresolved_session_blocks_clean_checkout(repositories: tuple, state: str) -> None:
    from test_work import ticket

    client, _, worker = repositories
    store = local_store(worker)
    store.save(ticket(), 0)
    git(worker, "add", ".forge/tickets")
    git(worker, "commit", "-m", "test: version ticket")
    # Publish that commit so this test isolates session gating rather than divergence.
    git(worker, "push", "origin", "main")
    git(client, "pull", "--ff-only", "origin", "main")
    store.launch("WORK-1", "codex", "session-1", "local", "local")
    if state != "queued":
        store.claim("local", "local")
    if state == "unknown":
        store.report("session-1", "local", "local", "unknown", "Owner disappeared")
    before = git(worker, "rev-parse", "HEAD")
    push(client)
    observed = synchronize(worker)
    assert observed["state"] == "update_pending" and "session" in observed["reason"]
    assert observed["commit"] == before


@pytest.mark.parametrize("diverged", [True, False])
def test_local_commits_are_never_reset_or_merged(repositories: tuple, diverged: bool) -> None:
    client, _, worker = repositories
    (worker / "agent.txt").write_text("worker commit\n")
    git(worker, "add", "agent.txt")
    git(worker, "commit", "-m", "test: preserve worker commit")
    before = git(worker, "rev-parse", "HEAD")
    if diverged:
        push(client)
    observed = synchronize(worker)
    assert observed["state"] == ("diverged" if diverged else "ahead")
    assert observed["commit"] == before
    assert (worker / "agent.txt").read_text() == "worker commit\n"


@pytest.mark.parametrize("detached", [True, False])
def test_another_branch_is_not_changed(repositories: tuple, detached: bool) -> None:
    client, _, worker = repositories
    git(worker, "checkout", "--detach" if detached else "-b", *([] if detached else ["agent-task"]))
    before = git(worker, "rev-parse", "HEAD")
    push(client)
    assert synchronize(worker)["state"] == "update_pending"
    assert git(worker, "rev-parse", "HEAD") == before


def test_remote_failure_and_missing_config_are_explicit(repositories: tuple) -> None:
    _, remote, worker = repositories
    git(worker, "remote", "set-url", "origin", str(remote / "does-not-exist"))
    assert synchronize(worker)["state"] == "error"
    git(worker, "remote", "remove", "origin")
    assert synchronize(worker)["state"] == "not_configured"


def test_local_checkout_is_observation_only(
    repositories: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, _, worker = repositories
    monkeypatch.delenv("FORGE_CLOUD_WORKER_ID")
    assert status(worker)["mode"] == "local"
    with pytest.raises(ValueError, match="cloud-only"):
        synchronize(worker)


def test_cloud_agent_owns_isolated_worktree_and_main_lease(
    repositories: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    from test_work import ticket

    from forge_cli import agent_handoff

    _, _, worker = repositories
    before = git(worker, "rev-parse", "HEAD")
    observed = []

    def native(root: Path, launch: dict, report: Any, lock_fd: int, owner: Path) -> None:
        assert root != owner == worker
        assert git(root, "branch", "--show-current") == "forge/work-isolated-task"
        (root / "README.md").write_text("agent edits\n")
        assert synchronize(owner)["state"] == "update_pending"
        assert (owner / "README.md").read_text() == "baseline\n"
        observed.append(root)
        report("completed", "Isolated candidate retained")

    monkeypatch.setattr(agent_handoff, "_run_agent", native)
    agent_handoff.run_agent(
        worker, {"id": "isolated-task", "ticket_data": ticket()}, lambda *a: None
    )
    assert observed and git(worker, "rev-parse", "HEAD") == before
    assert (observed[0] / "README.md").read_text() == "agent edits\n"


def test_status_exposes_live_agent_lease_and_stale_observation(repositories: tuple) -> None:
    from forge_cli.file_records import read, write

    _, _, worker = repositories
    synchronize(worker)
    with checkout_guard(worker):
        assert status(worker)["state"] == "update_pending"
    path = worker / ".forge/local/cloud-sync.json"
    value = read(path)
    write(path, {**value, "last_checked": 1})
    assert status(worker)["state"] == "stale"


def test_old_unresolved_session_is_not_hidden_by_dashboard_history_limit(
    repositories: tuple,
) -> None:
    from test_work import ticket

    from forge_cli.cloud_sync import active_sessions

    _, _, worker = repositories
    store = local_store(worker)
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "old-unresolved", "local", "local")
    original = store.launches.get("old-unresolved")
    assert original is not None
    for index in range(101):
        identity = f"completed-{index}"
        store.launches.put(
            identity,
            {
                **original,
                "id": identity,
                "state": "completed",
                "created": original["created"] + index + 1,
            },
        )
    assert all(row["state"] == "completed" for row in store.listing()["launches"])
    assert active_sessions(worker)


def test_incoming_tracked_file_cannot_overwrite_ignored_worker_file(repositories: tuple) -> None:
    client, _, worker = repositories
    ignore = client / ".gitignore"
    ignore.write_text("secret.env\n")
    git(client, "add", ".gitignore")
    git(client, "commit", "-m", "test: runtime secret is ignored")
    git(client, "push", "origin", "main")
    assert synchronize(worker)["state"] == "synced"
    before = git(worker, "rev-parse", "HEAD")
    (worker / "secret.env").write_text("worker-only test value\n")
    (client / "secret.env").write_text("incoming tracked data\n")
    git(client, "add", "--force", "secret.env")
    git(client, "commit", "-m", "test: incoming path collision")
    git(client, "push", "origin", "main")
    assert synchronize(worker)["state"] == "error"
    assert git(worker, "rev-parse", "HEAD") == before
    assert (worker / "secret.env").read_text() == "worker-only test value\n"
