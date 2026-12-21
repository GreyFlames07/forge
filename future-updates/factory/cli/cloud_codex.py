"""Present native worker Codex sign-in through the existing pinned SSH tunnel."""

import sys
import time
import webbrowser
from typing import Any

from .cloud_github import worker_request
from .codex_auth import ACTIVE, DEVICE_URL
from .common import CliError


# @forge:code
# id: launch_worker_codex_login
# name: Launch Worker Codex Login
# description: Check worker-native Codex login, display its expiring public device code in the
#   client terminal and leave resumable progress in Work without transferring local credentials.
# component: component:cli_cloud_launcher
# symbol: connect_codex
# @forge:end
def connect_codex(port: int, no_browser: bool) -> dict[str, Any]:
    """Connect the worker's coding CLI, waiting only in an interactive terminal."""
    try:
        value = worker_request(port, "codex_check", "codex")
        if value["state"] == "auth_required":
            value = worker_request(port, "codex_login", "codex")
        deadline = time.monotonic() + 30
        while value["state"] == "starting" and time.monotonic() < deadline:
            time.sleep(0.25)
            value = worker_request(port, "list", "codex")
        if value["state"] == "pending":
            print("\nConnect this worker to Codex.", file=sys.stderr)
            print("Open: " + DEVICE_URL, file=sys.stderr)
            print("Code: " + value["user_code"], file=sys.stderr)
            if not no_browser:
                webbrowser.open(DEVICE_URL)
            if sys.stdin.isatty():
                deadline = time.monotonic() + 900
                while value["state"] in ACTIVE and time.monotonic() < deadline:
                    time.sleep(2)
                    value = worker_request(port, "list", "codex")
        if value["state"] not in {"authenticated", "pending", "unsupported"}:
            print(
                "Codex: " + value.get("reason", "Check Work for connection status."),
                file=sys.stderr,
            )
        return value
    except CliError:
        return {
            "state": "error",
            "reason": "Worker Codex login unavailable. Check runtime in Work.",
        }
