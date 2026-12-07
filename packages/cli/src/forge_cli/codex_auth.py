"""Worker-native Codex device authorization with bounded public progress."""

import fcntl
import os
import re
import selectors
import shutil
import subprocess
import threading
import time
from pathlib import Path
from typing import Any

from .common import CliError, safe
from .file_records import locked, read, write

DEVICE_URL = "https://auth.openai.com/codex/device"
ACTIVE = {"starting", "pending"}


def directory(root: Path) -> Path:
    """Locate private login coordination without reading native credentials."""
    return safe(root, ".forge/local/codex-auth")


def public_status(root: Path) -> dict[str, Any]:
    """Expose fixed status fields, invalidating expired or interrupted device codes."""
    if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
        return {"state": "unsupported", "reason": "Use your local coding-agent login."}
    path = directory(root) / "status.json"
    if not path.exists():
        return {"state": "unknown", "reason": "Codex access has not been checked."}
    try:
        value = read(path)
        state = value["state"]
        if state in ACTIVE:
            if not isinstance(value.get("expires_at"), (int, float)) or not (
                time.time() < value["expires_at"] <= time.time() + 901
            ):
                return {"state": "expired", "reason": "Codex sign-in expired. Reconnect to retry."}
            with (directory(root) / "native.lock").open("a") as lease:
                try:
                    fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError:
                    pass
                else:
                    return {
                        "state": "failed",
                        "reason": "Codex sign-in was interrupted. Reconnect.",
                    }
        result = {"state": state, "reason": str(value["reason"])[:500]}
        if state == "pending":
            if not re.fullmatch(r"[A-Z0-9]{4}-[A-Z0-9]{5}", str(value.get("user_code", ""))):
                raise ValueError("Invalid device code")
            result.update(
                user_code=value["user_code"],
                verification_uri=DEVICE_URL,
                expires_at=value["expires_at"],
            )
        return result
    except (OSError, ValueError, KeyError, TypeError):
        return {"state": "failed", "reason": "Codex sign-in state unavailable. Reconnect."}


# @forge:code
# id: connect_worker_codex
# name: Connect Worker Codex
# description: Supervise a bounded native Codex device login under a cross-process lease;
#   publish only a fixed verification destination and expiring code, retaining native credentials.
# component: component:cli_cloud_launcher
# symbol: CodexAuth
# @forge:end
class CodexAuth:
    """Own one native device login independent of the browser connection."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.stop = threading.Event()
        self.thread: threading.Thread | None = None
        self.checked = 0.0

    def _save(self, state: str, reason: str, **fields: Any) -> dict[str, Any]:
        write(directory(self.root) / "status.json", {"state": state, "reason": reason, **fields})
        return public_status(self.root)

    def check(self, force: bool = False) -> dict[str, Any]:
        """Check native login status without returning account details or credential output."""
        if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
            return public_status(self.root)
        with locked(directory(self.root)):
            current = public_status(self.root)
            if current["state"] in ACTIVE or (not force and time.monotonic() - self.checked < 30):
                return current
            self.checked = time.monotonic()
            if shutil.which("codex") is None:
                return self._save("missing", "Codex CLI is missing. Update the worker runtime.")
            try:
                result = subprocess.run(
                    ["codex", "login", "status"], capture_output=True, timeout=10, check=False
                )
                if result.returncode == 0:
                    return self._save("authenticated", "Codex is signed in on this worker.")
                return self._save("auth_required", "Sign in to Codex before starting a ticket.")
            except (OSError, subprocess.SubprocessError):
                return self._save("error", "Codex login check failed. Inspect the worker runtime.")

    def start(self) -> dict[str, Any]:
        """Start one fixed native flow; never accept browser-supplied commands or destinations."""
        if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
            raise CliError("Worker Codex sign-in is cloud-only.")
        if shutil.which("codex") is None:
            raise CliError("Codex CLI is missing. Update the worker runtime.")
        if os.environ.get("OPENAI_API_KEY") or os.environ.get("CODEX_ACCESS_TOKEN"):
            raise CliError(
                "Codex credentials are deployment-managed; rotate the deployment secret."
            )
        with locked(directory(self.root)):
            current = public_status(self.root)
            if current["state"] in ACTIVE:
                return current
            lease = (directory(self.root) / "native.lock").open("a")
            try:
                fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                lease.close()
                raise CliError("A previous Codex login is finishing. Retry shortly.")
            expires = time.time() + 900
            self._save("starting", "Requesting a Codex device code…", expires_at=expires)
            self.stop.clear()
            self.thread = threading.Thread(target=self._run, args=(lease, expires), daemon=True)
            self.thread.start()
        return public_status(self.root)

    def _run(self, lease: Any, expires: float) -> None:
        child = None
        try:
            child = subprocess.Popen(
                ["codex", "login", "--device-auth"],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                start_new_session=True,
                pass_fds=(lease.fileno(),),
                env={**os.environ, "NO_COLOR": "1"},
            )
            assert child.stdout is not None
            os.set_blocking(child.stdout.fileno(), False)
            buffer = ""
            with selectors.DefaultSelector() as selector:
                selector.register(child.stdout, selectors.EVENT_READ)
                while child.poll() is None:
                    if self.stop.is_set() or time.time() >= expires:
                        self._save("expired", "Codex sign-in expired or was cancelled. Reconnect.")
                        return
                    for _key, _ in selector.select(timeout=0.25):
                        chunk = os.read(child.stdout.fileno(), 4096)
                        if not chunk:
                            selector.unregister(child.stdout)
                            continue
                        buffer = (buffer + chunk.decode(errors="replace"))[-8192:]
                        plain = re.sub(r"\x1b\[[0-9;?]*[A-Za-z]", "", buffer)
                        code = re.search(
                            r"one-time code[^\n]*\n\s*([A-Z0-9]{4}-[A-Z0-9]{5})", plain
                        )
                        if code:
                            self._save(
                                "pending",
                                "Authorize this worker in Codex, then return here.",
                                user_code=code[1],
                                expires_at=expires,
                            )
            self.checked = 0
            # Clear pending before probing; check() must not reuse a completed attempt.
            self._save("complete", "Verifying Codex sign-in…")
            checked = self.check(force=True)
            if child.returncode or checked["state"] != "authenticated":
                self._save("failed", "Codex sign-in did not complete. Reconnect to retry.")
        except (OSError, ValueError, subprocess.SubprocessError):
            self._save("failed", "Codex sign-in failed. Inspect the runtime and reconnect.")
        finally:
            if child and child.poll() is None:
                from .execution import stop

                stop(child)
            if child and child.stdout:
                child.stdout.close()
            lease.close()

    def close(self) -> None:
        """Stop this service's own login without modifying native credentials."""
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=8)
