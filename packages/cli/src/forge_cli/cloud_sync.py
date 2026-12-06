"""Fast-forward the cloud checkout using native Git authority, preserving local work."""

import argparse
import os
import subprocess
import time
from pathlib import Path
from typing import Any

from .checkout import checkout_guard
from .common import CliError, read_object, safe
from .file_records import read, write
from .github_auth import (
    authentication_error,
    origin,
    public_status,
    repository_verified,
    require_login,
)

INTERVAL = 60


class GitFailure(CliError):
    """A native Git failure with a public authentication classification only."""

    def __init__(self, authentication: bool) -> None:
        super().__init__("Git operation failed; check worker credentials and repository state.")
        self.authentication = authentication


def git(root: Path, *args: str) -> str:
    """Run bounded noninteractive Git without exposing native credential errors to the UI."""
    result = subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        text=True,
        timeout=45,
        env={
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_SSH_COMMAND": os.environ.get("GIT_SSH_COMMAND", "ssh -oBatchMode=yes"),
        },
        check=False,
    )
    if result.returncode:
        raise GitFailure(bool(args and args[0] == "fetch" and authentication_error(result.stderr)))
    return result.stdout.strip()


def tracking_branch(root: Path) -> str:
    """Read an explicit tracked branch, defaulting to the worker's initial main branch."""
    path = safe(root, ".forge/cloud.yaml")
    branch = read_object(path).get("branch", "main") if path.is_file() else "main"
    if not isinstance(branch, str) or not branch or branch.startswith("-"):
        raise CliError("Configure a valid cloud tracking branch.")
    git(root, "check-ref-format", "--branch", branch)
    return branch


def position(root: Path) -> dict[str, Any]:
    """Read the actual checkout independently of the last synchronization attempt."""
    branch = git(root, "rev-parse", "--abbrev-ref", "HEAD")
    return {
        "branch": branch,
        "commit": git(root, "rev-parse", "HEAD"),
        "dirty": bool(git(root, "status", "--porcelain", "--untracked-files=normal")),
    }


def active_sessions(root: Path) -> bool:
    """Unresolved sessions block unattended updates even if their owner disappeared."""
    from .work import local_store

    # Safety uses the complete store, not the dashboard's bounded recent-session view.
    return any(
        item["state"] in {"queued", "running", "unknown"}
        for item in local_store(root).launches.all()
    )


def compare(root: Path, value: dict[str, Any]) -> dict[str, Any]:
    """Classify exact fetched history without resetting, stashing or merging divergent work."""
    local, remote = value["commit"], value["remote_commit"]
    ahead, behind = map(
        int, git(root, "rev-list", "--left-right", "--count", f"{local}...{remote}").split()
    )
    value.update(ahead=ahead, behind=behind)
    if ahead and behind:
        value.update(state="diverged", reason="History diverged. Reconcile the branches manually.")
    elif ahead:
        value.update(
            state="ahead",
            reason="Worker has local commits. Push or reconcile them before updating.",
        )
    elif behind:
        value.update(state="update_pending", reason="A newer remote commit is available.")
    else:
        value.update(state="synced", reason="Worker is at the last fetched remote commit.")
    return value


def status(root: Path) -> dict[str, Any]:
    """Present live branch/commit and explicitly labelled last-observed remote state."""
    cloud = bool(os.environ.get("FORGE_CLOUD_WORKER_ID"))
    value: dict[str, Any] = {
        "mode": "cloud" if cloud else "local",
        "state": "local",
        "reason": "Local checkout; automatic synchronization is off.",
        "branch": None,
        "commit": None,
        "last_checked": None,
        "remote_commit": None,
        "tracking_branch": None,
        "dirty": False,
    }
    try:
        value.update(position(root))
        if not cloud:
            return value
        value.update(state="not_configured", reason="Configure origin and worker Git credentials.")
        branch = tracking_branch(root)
        value["tracking_branch"] = branch
        path = safe(root, ".forge/local/cloud-sync.json")
        if path.is_file():
            saved = read(path)
            if saved.get("tracking_branch") == branch:
                value.update(
                    {
                        key: saved[key]
                        for key in ("state", "reason", "last_checked", "remote_commit")
                        if key in saved
                    }
                )
                if value.get("remote_commit"):
                    compare(root, value)
                    # A failed fetch must not become a claim of current synchronization.
                    if saved["state"] in {"error", "auth_required"}:
                        value.update(state="error", reason=saved["reason"])
        if value["branch"] != branch:
            value.update(
                state="update_pending",
                reason="Different worker branch. Switch back explicitly to resume sync.",
            )
        elif value["dirty"]:
            value.update(
                state="update_pending",
                reason="Uncommitted worker changes. Commit or reconcile to resume sync.",
            )
        elif active_sessions(root):
            value.update(
                state="update_pending",
                reason="An agent session is active or unresolved. Updates are paused.",
            )
        else:
            try:
                with checkout_guard(root):
                    pass
            except BlockingIOError:
                value.update(
                    state="update_pending",
                    reason="An agent or synchronization is active. Updates are paused.",
                )
        if value["state"] == "synced" and (
            not value["last_checked"] or time.time() - value["last_checked"] > INTERVAL * 2
        ):
            value.update(
                state="stale", reason="The last remote check is overdue. Check worker sync."
            )
    except (ValueError, OSError, KeyError, TypeError, subprocess.SubprocessError):
        value.update(
            state="error", reason="Checkout status unavailable. Inspect worker repository state."
        )
    if cloud:
        value["github"] = public_status(root)
        if value["github"]["state"] == "auth_required":
            value.update(
                state="auth_required", reason="GitHub sign-in required to sync this repository."
            )
    return value


# @forge:code
# id: synchronize_cloud_checkout
# name: Synchronize Cloud Checkout
# description: Fetch the configured origin branch through native credentials, then fast-forward
#   only an idle clean matching checkout under the shared agent lease; preserve divergence,
#   dirty files and unresolved work and publish an atomic last-observed status.
# component: component:cli_cloud_launcher
# symbol: synchronize
# @forge:end
def synchronize(root: Path) -> dict[str, Any]:
    """Perform one serialized safe update; failures never imply a clean or current checkout."""
    if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
        raise CliError("Automatic checkout synchronization is cloud-only.")
    path = safe(root, ".forge/local/cloud-sync.json")
    value: dict[str, Any] = {
        "state": "error",
        "reason": "Synchronization could not complete.",
        "last_checked": time.time(),
        "remote_commit": None,
    }
    try:
        with checkout_guard(root):
            branch = tracking_branch(root)
            value["tracking_branch"] = branch
            value.update(position(root))
            # Fetch even when dirty so Work can identify the waiting revision. Never
            # invoke reset, stash, checkout or merge until every safety gate passes.
            try:
                git(root, "remote", "get-url", "origin")
            except CliError:
                value.update(
                    state="not_configured",
                    reason="No origin remote. Configure the worker repository remote.",
                )
            else:
                git(
                    root,
                    "fetch",
                    "--no-tags",
                    "origin",
                    f"+refs/heads/{branch}:refs/remotes/origin/{branch}",
                )
                value["last_checked"] = time.time()
                repository_verified(root)
                value["remote_commit"] = git(root, "rev-parse", f"refs/remotes/origin/{branch}")
                compare(root, value)
                if value["branch"] != branch:
                    value.update(
                        state="update_pending",
                        reason="Different worker branch. Switch back explicitly to resume sync.",
                    )
                elif value["dirty"]:
                    value.update(
                        state="update_pending",
                        reason="Uncommitted worker changes. Commit or reconcile to resume sync.",
                    )
                elif active_sessions(root):
                    value.update(
                        state="update_pending",
                        reason="An agent session is active or unresolved. Updates are paused.",
                    )
                elif value["state"] == "update_pending":
                    git(
                        root,
                        "-c",
                        "core.hooksPath=/dev/null",
                        "merge",
                        "--ff-only",
                        "--no-autostash",
                        "--no-overwrite-ignore",
                        "--no-edit",
                        value["remote_commit"],
                    )
                    value.update(position(root))
                    compare(root, value)
            write(path, value)
    except BlockingIOError:
        # The agent owns this lease. Do not block its UI or replace a previous fetch observation.
        return {
            **status(root),
            "state": "update_pending",
            "reason": "An agent or synchronization is active. Updates are paused.",
        }
    except GitFailure as error:
        if error.authentication and origin(root):
            require_login(root)
            value.update(
                state="auth_required", reason="GitHub sign-in required to sync this repository."
            )
        else:
            value.update(
                state="error",
                reason="Fetch or update failed. Check worker networking and repository state.",
            )
        write(path, value)
    except (ValueError, OSError, KeyError, TypeError, subprocess.SubprocessError):
        value.update(
            state="error",
            reason="Fetch or update failed. Check worker Git credentials and repository state.",
        )
        write(path, value)
    return status(root)


def main() -> None:
    """Poll privately from the persistent worker, independently of browser/SSH lifetime."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    args = parser.parse_args()
    while True:
        synchronize(args.root)
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
