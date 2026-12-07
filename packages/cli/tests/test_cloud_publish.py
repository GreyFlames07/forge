"""Real Git publication boundaries with an explicitly substituted GitHub PR service."""

import subprocess
from contextlib import nullcontext
from pathlib import Path
from typing import Any

import pytest
from test_work import ticket

from forge_cli import cloud_executor
from forge_cli.cloud_publish import publish
from forge_cli.common import CliError
from forge_cli.file_records import write
from forge_cli.work import local_store


def git(root: Path, *args: str) -> str:
    """Exercise local Git without network credentials."""
    return subprocess.check_output(
        ["git", "-C", str(root), *args], text=True, stderr=subprocess.PIPE
    ).strip()


# @forge:test_case
# id: cloud_candidate_publication_boundary
# name: Cloud Candidate Publication Boundary
# description: Export a real committed candidate into fresh coordinator Git metadata, push to an
#   isolated bare repository and substitute only GitHub PR creation; reject revoked authorization.
# verifies:
# - criterion: criterion:cloud_ticket_publication
#   description: Publish a feature ref once, preserve main and never import task Git configuration.
# @forge:end
@pytest.mark.parametrize("revoked_at", [None, "before_push", "before_pr"])
def test_real_git_publication_preserves_main_and_does_not_import_task_config(
    root: Path, monkeypatch: pytest.MonkeyPatch, revoked_at: str | None
) -> None:
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "fixture")
    monkeypatch.setattr(cloud_executor, "PROJECT", root)
    git(root, "init", "-b", "main")
    git(root, "config", "user.name", "Publication fixture")
    git(root, "config", "user.email", "fixture@example.invalid")
    (root / "README.md").write_text("Baseline")
    git(root, "add", ".")
    git(root, "commit", "-m", "test: baseline")
    baseline = git(root, "rev-parse", "HEAD")
    git(root, "remote", "add", "origin", "https://github.com/example/forge.git")
    remote = root / ".forge/local/remote.git"
    git(root, "init", "--bare", str(remote))
    git(root, "push", str(remote), "main")
    candidate = root / ".forge/local/candidate"
    git(root, "clone", "--no-local", str(root), str(candidate))
    git(candidate, "config", "user.name", "Candidate fixture")
    git(candidate, "config", "user.email", "candidate@example.invalid")
    git(candidate, "config", "core.sshCommand", "false")
    (candidate / "README.md").write_text("Candidate change")
    git(candidate, "add", "README.md")
    git(candidate, "commit", "-m", "fix: candidate change")
    head = git(candidate, "rev-parse", "HEAD")
    store = local_store(root)
    value = ticket()
    value["delivery"]["open_pull_request"] = True
    store.save(value, 0)
    store.launch("WORK-1", "codex", "publish-fixture", "local", "local")
    launch = store.claim("local", "local")
    session = root / ".forge/local/agent-sessions/publish-fixture"
    session.mkdir(parents=True, exist_ok=True)
    write(
        session / "candidate.json", {"baseline": baseline, "branch": "codex/work-publish-fixture"}
    )
    calls = []

    def revoke() -> None:
        saved = store.listing()["tickets"][0]
        saved["ticket"]["delivery"]["open_pull_request"] = False
        store.save(saved["ticket"], saved["revision"])

    def native(args: list[str], cwd: Path | None = None) -> str:
        if revoked_at == "before_push" and args[:2] == ["git", "merge-base"]:
            revoke()
        if revoked_at == "before_pr" and "push" in args:
            revoke()
        if args[0] == "gh":
            calls.append(args)
            return "https://github.com/example/forge/pull/1"
        return git(
            cwd or root,
            "-c",
            f"url.{remote.as_uri()}.insteadOf=https://github.com/example/forge.git",
            *args[1:],
        )

    def command(path: Path, args: list[str]) -> list[str]:
        return [args[0], "-C", str(path), *args[1:]]

    if revoked_at:
        with pytest.raises(CliError, match="permission"):
            publish(candidate, session, launch, native, command, nullcontext)
        assert not calls
        assert git(remote, "rev-parse", "refs/heads/main") == baseline
        pushed = subprocess.run(
            [
                "git",
                "-C",
                str(remote),
                "show-ref",
                "--verify",
                "refs/heads/codex/work-publish-fixture",
            ],
            capture_output=True,
        )
        assert (pushed.returncode == 0) == (revoked_at == "before_pr")
        return
    publish(candidate, session, launch, native, command, nullcontext)
    assert git(remote, "rev-parse", "refs/heads/main") == baseline
    assert git(remote, "rev-parse", "refs/heads/codex/work-publish-fixture") == head
    assert len(calls) == 1 and "--draft" in calls[0]
    assert (
        local_store(root).tickets.get("WORK-1")["delivery"]["pull_request"]
        == "https://github.com/example/forge/pull/1"
    )
    configured = subprocess.run(
        ["git", "-C", str(session / "publication"), "config", "--get", "core.sshCommand"],
        capture_output=True,
    )
    assert configured.returncode == 1
    with pytest.raises(CliError, match="already"):
        publish(candidate, session, launch, native, command, nullcontext)
    assert len(calls) == 1


def test_revoked_delivery_permission_blocks_before_any_external_call(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "fixture")
    monkeypatch.setattr(cloud_executor, "PROJECT", root)
    store = local_store(root)
    value = ticket()
    value["delivery"]["open_pull_request"] = True
    rev = store.save(value, 0)["revision"]
    store.launch("WORK-1", "codex", "revoked", "local", "local")
    launch = store.claim("local", "local")
    value["delivery"]["open_pull_request"] = False
    store.save(value, rev)

    def forbidden(*args: Any) -> Any:
        pytest.fail("No native or remote operation is authorized after revocation")

    with pytest.raises(CliError, match="permission"):
        publish(root, root / ".forge/local/revoked", launch, forbidden, forbidden, nullcontext)
