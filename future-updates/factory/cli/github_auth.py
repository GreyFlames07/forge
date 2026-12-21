"""Worker-owned GitHub CLI device login; only public progress crosses the SSH tunnel."""

import fcntl
import hashlib
import math
import os
import re
import selectors
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .common import CliError, safe
from .file_records import locked, read, write

DEVICE_URL = "https://github.com/login/device"
LOGIN_TIMEOUT = 600
ACTIVE = {"starting", "pending"}
AUTH_ERRORS = (
    "could not read username",
    "authentication failed",
    "invalid username",
    "repository not found",
    "permission denied (publickey)",
    "invalid credentials",
)


def origin(root: Path) -> tuple[str, str] | None:
    """Accept only credential-free github.com repository origins, never a browser-supplied URL."""
    result = subprocess.run(
        ["git", "-C", str(root), "remote", "get-url", "origin"],
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    value = result.stdout.strip()
    match = re.fullmatch(
        r"(?:https://github\.com/|git@github\.com:)([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+?)(?:\.git)?",
        value,
    )
    return (value, match[1]) if match else None


def authentication_error(message: str) -> bool:
    """Distinguish credential rejection from DNS, TLS and general transport failures."""
    return any(part in message.lower() for part in AUTH_ERRORS)


def location(root: Path) -> Path:
    """Locate private per-checkout login coordination, excluded from model/versioned source."""
    return safe(root, ".forge/local/github-auth")


def public_status(root: Path) -> dict[str, Any]:
    """Read only allowlisted public progress, expiring codes and rejecting changed origins."""
    target = origin(root)
    if not os.environ.get("FORGE_CLOUD_WORKER_ID") or target is None:
        return {"state": "unsupported", "reason": "Use native Git authentication for this remote."}
    value: dict[str, Any] = {"state": "unknown", "reason": "GitHub access has not been checked."}
    path = location(root) / "status.json"
    if path.exists():
        try:
            saved = read(path)
            if not isinstance(saved, dict) or not isinstance(saved.get("state"), str):
                raise ValueError("Invalid authentication record")
        except (OSError, ValueError):
            return {
                "state": "failed",
                "reason": "Worker GitHub sign-in state is unavailable.",
                "repository": target[1],
            }
        if saved.get("origin_digest") == hashlib.sha256(target[0].encode()).hexdigest():
            value = {
                key: saved[key]
                for key in ("state", "reason", "user_code", "verification_uri", "expires_at")
                if key in saved
            }
    if not isinstance(value.get("reason"), str):
        value = {"state": "failed", "reason": "Invalid GitHub login state. Reconnect to retry."}
    value["reason"] = "".join(char for char in value["reason"][:500] if char.isprintable())
    if value.get("state") in ACTIVE:
        expires = value.get("expires_at")
        if not isinstance(expires, (int, float)) or not math.isfinite(expires):
            value = {"state": "failed", "reason": "Invalid GitHub login state. Reconnect to retry."}
        elif time.time() >= expires:
            value = {
                "state": "expired",
                "reason": "GitHub sign-in expired. Reconnect to request a new code.",
            }
    if value.get("state") in ACTIVE:
        lease_path = safe(root, ".forge/local/github-auth/native.lock")
        with lease_path.open("a") as lease:
            try:
                fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                pass
            else:
                value = {
                    "state": "failed",
                    "reason": "GitHub sign-in was interrupted. Reconnect to retry.",
                }
    if value.get("state") == "pending":
        if not re.fullmatch(r"[A-Z0-9]{4}-[A-Z0-9]{4}", str(value.get("user_code", ""))):
            value = {"state": "failed", "reason": "Invalid GitHub login state. Reconnect to retry."}
        else:
            value["verification_uri"] = DEVICE_URL
    if value.get("state") != "pending":
        value.pop("user_code", None)
        value.pop("verification_uri", None)
    return {**value, "repository": target[1]}


def require_login(root: Path) -> None:
    """Record native Git authentication rejection without overwriting an active device request."""
    with locked(location(root)):
        if public_status(root)["state"] in ACTIVE:
            return
        target = origin(root)
        if target:
            write(
                location(root) / "status.json",
                {
                    "state": "auth_required",
                    "reason": "GitHub sign-in required to sync this repository.",
                    "origin_digest": hashlib.sha256(target[0].encode()).hexdigest(),
                },
            )


def repository_verified(root: Path) -> None:
    """Clear a previous auth failure after an actual successful repository fetch."""
    target = origin(root)
    if target is None:
        return
    with locked(location(root)):
        current = public_status(root)
        if current["state"] in ACTIVE or current["state"] == "authenticated":
            return
        write(
            location(root) / "status.json",
            {
                "state": "authenticated",
                "reason": "GitHub repository access verified.",
                "origin_digest": hashlib.sha256(target[0].encode()).hexdigest(),
            },
        )


# @forge:code
# id: connect_worker_github
# name: Connect Worker GitHub
# description: Supervise native GitHub CLI device authorization inside the worker under a
#   cross-process lease; expose only a fixed verification URL and expiring public code,
#   verify repository access and retain credentials solely in the worker's native home.
# component: component:cli_cloud_launcher
# symbol: GitHubAuth
# @forge:end
class GitHubAuth:
    """Own one bounded native login, independently of client/browser connection lifetime."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.thread: threading.Thread | None = None
        self.stop = threading.Event()

    def _save(self, value: dict[str, Any], state: str, reason: str) -> dict[str, Any]:
        value.update(state=state, reason=reason)
        if state != "pending":
            value.pop("user_code", None)
            value.pop("verification_uri", None)
        write(location(self.root) / "status.json", value)
        return public_status(self.root)

    def check(self) -> dict[str, Any]:
        """Probe the exact configured repository, not merely whether an account is logged in."""
        if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
            raise CliError("GitHub device sign-in is cloud-only.")
        target = origin(self.root)
        if target is None:
            return public_status(self.root)
        with locked(location(self.root)):
            current = public_status(self.root)
            if current["state"] in ACTIVE:
                return current
            value = {"origin_digest": hashlib.sha256(target[0].encode()).hexdigest()}
            try:
                result = subprocess.run(
                    ["git", "-C", str(self.root), "ls-remote", "--exit-code", "origin", "HEAD"],
                    capture_output=True,
                    text=True,
                    timeout=45,
                    check=False,
                    env={
                        **os.environ,
                        "GIT_TERMINAL_PROMPT": "0",
                        "GIT_SSH_COMMAND": os.environ.get("GIT_SSH_COMMAND", "ssh -oBatchMode=yes"),
                    },
                )
            except (OSError, subprocess.SubprocessError):
                return self._save(
                    value, "error", "GitHub access check failed. Check worker networking."
                )
            if result.returncode == 0:
                return self._save(value, "authenticated", "GitHub repository access verified.")
            if authentication_error(result.stderr):
                return self._save(
                    value, "auth_required", "GitHub sign-in required for this repository."
                )
            return self._save(
                value,
                "error",
                "GitHub access could not be checked. Check worker networking and repository URL.",
            )

    def start(self) -> dict[str, Any]:
        """Deduplicate concurrent requests and start only a worker-owned github.com login."""
        if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
            raise CliError("GitHub device sign-in is cloud-only.")
        from .github_app import configuration

        if configuration(self.root):
            raise CliError("GitHub access is managed by the deployment's repository-scoped App.")
        target = origin(self.root)
        if target is None:
            raise CliError("Device sign-in supports github.com repository origins only.")
        if shutil.which("gh") is None:
            raise CliError("Worker GitHub CLI is missing. Update the worker runtime image.")
        if os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN"):
            raise CliError(
                "GitHub credentials are supplied by deployment secrets. Rotate that secret "
                "or remove it before using device sign-in."
            )
        with locked(location(self.root)):
            current = public_status(self.root)
            if current["state"] in ACTIVE:
                return current
            running = safe(self.root, ".forge/local/github-auth/native.lock")
            lease = running.open("a")
            try:
                fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                lease.close()
                raise CliError("A previous native GitHub login is still finishing. Retry shortly.")
            value = {
                "attempt": uuid.uuid4().hex,
                "origin_digest": hashlib.sha256(target[0].encode()).hexdigest(),
                "expires_at": time.time() + LOGIN_TIMEOUT,
            }
            self._save(value, "starting", "Requesting a GitHub device code…")
            self.stop.clear()
            self.thread = threading.Thread(
                target=self._run, args=(value, target, lease), daemon=True
            )
            self.thread.start()
        return public_status(self.root)

    def _run(self, value: dict[str, Any], target: tuple[str, str], lease: Any) -> None:
        child = None
        try:
            child = subprocess.Popen(
                [
                    "gh",
                    "auth",
                    "login",
                    "--hostname",
                    "github.com",
                    "--git-protocol",
                    "https",
                    "--web",
                ],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                env={
                    **os.environ,
                    "GH_BROWSER": "true",
                    "GH_PROMPT_DISABLED": "1",
                    "NO_COLOR": "1",
                },
                pass_fds=(lease.fileno(),),
                start_new_session=True,
            )
            assert child.stdout is not None
            os.set_blocking(child.stdout.fileno(), False)
            buffer = ""
            next_origin_check = 0.0
            with selectors.DefaultSelector() as selector:
                selector.register(child.stdout, selectors.EVENT_READ)
                while child.poll() is None:
                    if self.stop.is_set() or time.time() >= value["expires_at"]:
                        self._save(
                            value,
                            "expired",
                            "GitHub sign-in expired or was cancelled. Reconnect to retry.",
                        )
                        return
                    if time.monotonic() >= next_origin_check:
                        if origin(self.root) != target:
                            self._save(
                                value,
                                "failed",
                                "Repository remote changed. Check it before reconnecting GitHub.",
                            )
                            return
                        next_origin_check = time.monotonic() + 2
                    for _key, _ in selector.select(timeout=0.25):
                        chunk = os.read(child.stdout.fileno(), 4096)
                        if not chunk:
                            selector.unregister(child.stdout)
                            continue
                        buffer = (buffer + chunk.decode(errors="replace"))[-8192:]
                        plain = re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", buffer)
                        code = re.search(
                            r"First copy your one-time code:\s*([A-Z0-9]{4}-[A-Z0-9]{4})", plain
                        )
                        if code and value["state"] != "pending":
                            value.update(user_code=code[1], verification_uri=DEVICE_URL)
                            self._save(
                                value,
                                "pending",
                                "Authorize this worker in GitHub, then return here.",
                            )
            if child.returncode or origin(self.root) != target:
                self._save(value, "failed", "GitHub sign-in did not complete. Reconnect to retry.")
                return
            result = subprocess.run(
                ["gh", "auth", "setup-git", "--hostname", "github.com"],
                capture_output=True,
                timeout=30,
                check=False,
            )
            if result.returncode:
                self._save(
                    value, "failed", "GitHub signed in, but native Git configuration failed."
                )
                return
            if target[0].startswith("git@"):
                subprocess.run(
                    [
                        "git",
                        "-C",
                        str(self.root),
                        "remote",
                        "set-url",
                        "origin",
                        f"https://github.com/{target[1]}.git",
                    ],
                    check=True,
                    capture_output=True,
                )
                value["origin_digest"] = hashlib.sha256(
                    f"https://github.com/{target[1]}.git".encode()
                ).hexdigest()
            self._save(value, "complete", "GitHub authorized. Verifying repository access…")
            checked = self.check()
            if checked["state"] == "authenticated":
                from .cloud_sync import synchronize

                synchronize(self.root)
            elif checked["state"] == "auth_required":
                self._save(
                    value,
                    "access_denied",
                    "Repository access denied. Reconnect with another GitHub account.",
                )
        except (ValueError, OSError, KeyError, subprocess.SubprocessError):
            self._save(
                value, "failed", "GitHub sign-in failed. Check the worker runtime and reconnect."
            )
        finally:
            if child and child.poll() is None:
                os.killpg(child.pid, 15)
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    os.killpg(child.pid, 9)
                    child.wait(timeout=5)
            if child and child.stdout:
                child.stdout.close()
            lease.close()

    def close(self) -> None:
        """Cancel only this service's owned login when the worker dashboard stops."""
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=8)
