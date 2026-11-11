#!/usr/bin/env python3
"""Register a GitHub App through GitHub's owner-approved manifest flow.

Secrets are written to a new mode-0600 dotenv file, never printed. The browser
owner reviews GitHub's requested permissions before approving registration.
"""

import argparse
import html
import json
import os
import secrets
import threading
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def validate_origin(value: str) -> str:
    """Accept HTTPS origins and loopback-only HTTP origins."""
    url = urllib.parse.urlsplit(value)
    if (
        url.scheme not in ("http", "https")
        or not url.hostname
        or url.username
        or url.password
        or url.path
        or url.query
        or url.fragment
        or (url.scheme == "http" and url.hostname not in ("localhost", "127.0.0.1"))
    ):
        raise ValueError("Use an HTTPS origin or local HTTP origin without a trailing slash")
    return value


def save_credentials(path: Path, result: dict[str, str], dashboard: str, auth: str) -> None:
    """Create a private credentials file without overwriting existing configuration."""
    values = {
        "DASHBOARD_ORIGIN": dashboard,
        "AUTH_ORIGIN": auth,
        "VITE_GITHUB_AUTH_ORIGIN": auth,
        "GITHUB_CLIENT_ID": result["client_id"],
        "GITHUB_CLIENT_SECRET": result["client_secret"],
        "STATE_SECRET": secrets.token_hex(32),
    }
    if any(
        not isinstance(value, str) or any(c in value for c in '\r\n\x00"\\')
        for value in values.values()
    ):
        raise ValueError("Unexpected registration response")
    # O_EXCL also refuses existing symlinks. Parent is supplied by the operator.
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as stream:
        stream.write("".join(f'{name}="{value}"\n' for name, value in values.items()))


def build_manifest(name: str, dashboard: str, auth: str, address: str) -> dict[str, object]:
    """Build a GitHub App manifest for branch tickets without a webhook."""
    validate_origin(dashboard)
    validate_origin(auth)
    return {
        "name": name,
        "url": dashboard,
        "redirect_url": f"http://{address}/callback",
        "callback_urls": [auth + "/auth/github/callback"],
        "public": False,
        "default_permissions": {
            "contents": "write",
            "pull_requests": "read",
            "checks": "read",
            "statuses": "read",
        },
        "default_events": [],
        # Omit optional hook_attributes: this viewer never receives webhook events.
        "request_oauth_on_install": False,
    }


def registration_page(title: str, description: str, actions: str = "") -> str:
    """Render the dashboard's shared auth shell with escaped text and trusted action markup."""
    template_path = Path(__file__).resolve().parents[1] / "apps/dashboard/auth/page.json"
    template = json.loads(template_path.read_text())["template"]
    values = {
        "TITLE": html.escape(title),
        "DESCRIPTION": html.escape(description),
        "STEP": "GitHub App Setup",
        "ACTIONS": actions,
        "SCRIPT": "",
        "NOTE": (
            "Repository contents write access allows ticket commits. "
            "No webhook or deployment permissions."
        ),
    }
    import re

    return re.sub(r"\{\{(\w+)\}\}", lambda match: values[match.group(1)], template)


def main() -> None:
    """Start a loopback registration page and wait for owner approval."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", default="Forge Local Dashboard")
    parser.add_argument("--dashboard-origin", default="http://localhost:4185", type=validate_origin)
    parser.add_argument("--auth-origin", default="http://localhost:4185", type=validate_origin)
    parser.add_argument("--output", type=Path, default=Path("apps/dashboard/.env.local"))
    args = parser.parse_args()
    if args.output.exists() or not args.output.parent.is_dir():
        parser.error(
            "Output must be a new file in an existing directory; existing secrets are preserved"
        )
    state = secrets.token_urlsafe(32)
    done = threading.Event()
    success = False
    manifest: dict[str, object] = {}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *values: object) -> None:
            """Suppress request logging so one-time codes never reach logs."""

        def send_error(
            self, code: int, message: str | None = None, explain: str | None = None
        ) -> None:
            """Render rejected or expired setup links in the shared dashboard theme."""
            page = registration_page(
                "Setup Link Unavailable",
                "This registration link is invalid or has expired. "
                "Restart the registration helper to open a new link.",
            )
            self.send_response(code)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; style-src 'unsafe-inline'; "
                "frame-ancestors 'none'; base-uri 'none'",
            )
            self.end_headers()
            self.wfile.write(page.encode())

        def do_GET(self) -> None:
            """Serve registration or consume a state-bound one-time callback."""
            nonlocal success
            url = urllib.parse.urlsplit(self.path)
            query = urllib.parse.parse_qs(url.query)
            if self.headers.get("Host") != address:
                self.send_error(400)
                return
            if url.path == "/" and query.get("state") == [state]:
                page = registration_page(
                    "Connect GitHub",
                    "Register a GitHub App, then choose which repositories "
                    "your dashboard can read. GitHub will ask you to approve access.",
                    '<form method="post" action="https://github.com/settings/apps/new?state='
                    + state
                    + '"><input type="hidden" name="manifest" value="'
                    + html.escape(json.dumps(manifest), quote=True)
                    + '"><button class="button primary">Register GitHub App</button></form>',
                )
            elif (
                url.path == "/callback"
                and query.get("state") == [state]
                and len(query.get("code", [""])[0]) < 1024
                and query.get("code")
            ):
                code = urllib.parse.quote(query["code"][0], safe="")
                try:
                    request = urllib.request.Request(
                        "https://api.github.com/app-manifests/" + code + "/conversions",
                        method="POST",
                        headers={
                            "Accept": "application/vnd.github+json",
                            "User-Agent": "Forge-App-Setup",
                        },
                    )
                    with urllib.request.urlopen(request, timeout=30) as response:
                        result = json.load(response)
                    save_credentials(args.output, result, args.dashboard_origin, args.auth_origin)
                    success = True
                    page = registration_page(
                        "App Registered",
                        "Credentials were saved locally. Install the app on the "
                        "repositories you want to view, then restart the local dashboard.",
                        '<a class="button primary" href="https://github.com/settings/apps">'
                        "Open GitHub Apps</a>",
                    )
                except (OSError, ValueError, KeyError, TypeError):
                    page = registration_page(
                        "Registration Unsuccessful",
                        "We couldn’t save the app configuration. "
                        "Check the local output path, then restart registration. Your existing "
                        "configuration has been preserved.",
                        '<a class="button" href="https://github.com/settings/apps">'
                        "Open GitHub Apps</a>",
                    )
                done.set()
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'none'; style-src 'unsafe-inline'; form-action https://github.com; "
                "frame-ancestors 'none'; base-uri 'none'",
            )
            self.end_headers()
            self.wfile.write(page.encode())

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    address = f"127.0.0.1:{server.server_port}"
    manifest.update(build_manifest(args.name, args.dashboard_origin, args.auth_origin, address))
    link = f"http://{address}/?state={state}"
    print("Approve registration in your browser: " + link, flush=True)
    webbrowser.open(link)
    server.timeout = 1
    import time

    deadline = time.monotonic() + 600
    while not done.is_set() and time.monotonic() < deadline:
        server.handle_request()
    server.server_close()
    if not success:
        parser.exit(
            1,
            "App registration did not complete. No existing configuration was changed.\n",
        )
    print(
        f"App credentials saved privately to {args.output}. "
        "Install the app in GitHub, then restart the dashboard."
    )


if __name__ == "__main__":
    main()

# @forge:component
# id: github_app_registration
# name: Github App Registration
# description: Serve loopback GitHub App registration and save owner-approved credentials into a
#   new private file.
# container: container:repository_tools
# responsibilities:
# - Serve loopback GitHub App registration and save owner-approved credentials into a new private
#   file.
# @forge:end

# @forge:code
# id: register_dashboard_app
# name: Register Dashboard App
# description: Register a GitHub App through GitHub's owner-approved manifest flow.
# component: component:github_app_registration
# @forge:end
