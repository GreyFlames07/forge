"""Client presentation of the worker's public GitHub device flow over pinned SSH forwarding."""

import json
import re
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from typing import Any

from .common import CliError
from .github_auth import ACTIVE, DEVICE_URL
from .services import NoRedirect


def worker_request(port: int, action: str, provider: str = "github") -> dict[str, Any]:
    """Use the protected same-origin worker API; never send local credentials."""
    if provider not in {"github", "codex"}:
        raise CliError("Unsupported worker login provider")
    base = f"http://127.0.0.1:{port}"
    request = urllib.request.Request(
        base + "/api/forge/work",
        data=json.dumps({"action": action}).encode(),
        headers={"Content-Type": "application/json", "X-Forge-Observe": "1", "Origin": base},
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        with opener.open(request, timeout=60) as response:
            raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("Oversized worker response")
        value = json.loads(raw)
        auth = (
            (value["checkout"]["github"] if provider == "github" else value["agents"]["codex"])
            if action == "list"
            else value[provider]
        )
        if not isinstance(auth, dict) or not isinstance(auth.get("state"), str):
            raise ValueError("Invalid worker response")
        auth = {
            key: auth[key]
            for key in (
                "state",
                "reason",
                "user_code",
                "verification_uri",
                "expires_at",
                "repository",
            )
            if key in auth
        }
        if auth["state"] == "pending":
            from .codex_auth import DEVICE_URL as CODEX_URL

            destination = DEVICE_URL if provider == "github" else CODEX_URL
            pattern = (
                r"[A-Z0-9]{4}-[A-Z0-9]{4}" if provider == "github" else r"[A-Z0-9]{4}-[A-Z0-9]{5}"
            )
            if auth.get("verification_uri") != destination or not re.fullmatch(
                pattern, str(auth.get("user_code", ""))
            ):
                raise ValueError("Invalid verification destination or code")
        return auth
    except urllib.error.HTTPError as error:
        try:
            value = json.loads(error.read(65536))
            detail = str(value.get("error", "Worker rejected GitHub sign-in."))[:500]
        except (ValueError, OSError, AttributeError):
            detail = "Worker rejected GitHub sign-in. Check the runtime version."
        raise CliError(detail) from error
    except (ValueError, OSError, KeyError, TypeError) as error:
        raise CliError(
            "Worker GitHub sign-in is unavailable. Check its runtime version and connection."
        ) from error


# @forge:code
# id: launch_worker_github_login
# name: Launch Worker GitHub Login
# description: Present only the worker's public device code and fixed GitHub URL on stderr,
#   wait in interactive terminals or return pending JSON for automation, then open cloud Work.
# component: component:cli_cloud_launcher
# symbol: connect_github
# @forge:end
def connect_github(port: int, no_browser: bool) -> dict[str, Any]:
    """Show a device code; terminals wait and automation receives public pending state."""
    try:
        auth = worker_request(port, "github_check")
        if auth["state"] == "auth_required":
            auth = worker_request(port, "github_login")
    except CliError as error:
        print("GitHub: " + str(error), file=sys.stderr)
        return {"state": "error", "reason": str(error)}
    deadline = time.monotonic() + 30
    while auth["state"] == "starting" and time.monotonic() < deadline:
        time.sleep(0.25)
        auth = worker_request(port, "list")
    if auth["state"] != "pending":
        if auth["state"] not in {"authenticated", "unsupported"}:
            print("GitHub: " + auth.get("reason", "Check sign-in in Work."), file=sys.stderr)
        return auth
    print("\nConnect the worker to GitHub to enable sync.", file=sys.stderr)
    print("Open: " + DEVICE_URL, file=sys.stderr)
    print("Code: " + auth["user_code"], file=sys.stderr)
    print(
        "Review GitHub CLI permissions in the browser. Credentials stay on the worker.",
        file=sys.stderr,
    )
    if not no_browser:
        webbrowser.open(DEVICE_URL)
    if not sys.stdin.isatty():
        print(
            "Complete authorization in your browser; progress is also available in Work.",
            file=sys.stderr,
        )
        return auth
    print("Waiting for authorization…", file=sys.stderr)
    deadline = time.monotonic() + 600
    while auth["state"] in ACTIVE and time.monotonic() < deadline:
        time.sleep(2)
        auth = worker_request(port, "list")
    if auth["state"] == "authenticated":
        print("GitHub connected. Repository access verified.", file=sys.stderr)
    else:
        print(
            "GitHub: " + auth.get("reason", "Reconnect from Work to finish sign-in."),
            file=sys.stderr,
        )
    return auth
