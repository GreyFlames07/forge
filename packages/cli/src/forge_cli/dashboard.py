"""Read-only, fixed-repository architecture viewer on loopback."""

import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from concurrent.futures import Future
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from socketserver import TCPServer
from typing import Any

from forge_model.project_settings import project_record
from forge_model.source import Repository

from .common import CliError, safe
from .http import request
from .project import resources
from .snapshot import export_snapshot

# @forge:component
# id: cli_dashboard
# name: Architecture viewer server
# description: Serve model-owned source and bundled viewer assets for one fixed repository,
#   without execution services or mutation APIs.
# container: container:workbench_cli
# responsibilities:
# - Serve the fixed local repository model and bundled viewer assets on loopback.
# - Reject mutation requests and unrelated hosts without starting factory services.
# verification:
#   required: []
#   additional:
#   - type: performance.load
#     environment: live
#     dependencies:
#     - container:workbench_cli
#     workload:
#       scenario: expected
#       concurrent_users: 4
#       duration_seconds: 3
#       data_profile: 120 authored containers, actual local CLI/viewer and isolated
#         temporary repository files.
#       action_mix:
#         refresh_model: 1.0
#     thresholds:
#     - metric: model_refresh_p95
#       operator: <=
#       value: 5000
#       unit: ms
#     - metric: error_rate
#       operator: <=
#       value: 0
#       unit: percent
#   - type: data.correctness
#     environment: live
#     dependencies:
#     - container:workbench_cli
# @forge:end


def assets() -> Path:
    """Use a built checkout dashboard or bundled distribution assets."""
    checkout = Path(__file__).resolve().parents[4] / "apps/dashboard/dist"
    path = checkout if (checkout / "index.html").is_file() else resources() / "dashboard"
    if not (path / "index.html").is_file():
        raise CliError("Dashboard assets missing; build apps/dashboard or install a complete wheel")
    return path


def project_hostname(root: Path) -> str:
    """Return a DNS-safe local browser hostname for the project folder."""
    slug = re.sub(r"[^a-z0-9]+", "-", root.resolve().name.lower()).strip("-")
    slug = slug[:63].rstrip("-") or "project"
    return f"{slug}.forge.localhost"


def launch(root: Path, port: int, no_browser: bool) -> dict[str, Any]:
    """Open a project only after verifying dashboard identity and availability."""
    identity = project_record(Repository(root))["repository_id"]
    assets()
    url = f"http://{project_hostname(root)}:{port}"
    health_url = f"http://127.0.0.1:{port}/api/health"
    started = False
    try:
        data = request(health_url)
    except CliError:
        directory = safe(root, ".forge/local")
        directory.mkdir(parents=True, exist_ok=True)
        with safe(root, ".forge/local/dashboard.log").open("ab") as log:
            process = subprocess.Popen(
                [sys.executable, "-m", "forge_cli.dashboard", str(root), str(port)],
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=log,
                start_new_session=True,
            )
        started = True
        for _ in range(100):
            if process.poll() is not None:
                raise CliError("Local dashboard could not bind the port; inspect dashboard.log")
            try:
                data = request(health_url)
                break
            except CliError:
                time.sleep(0.05)
        else:
            process.terminate()
            raise CliError("Local dashboard did not become ready")
    if (
        data.get("repository_id") != identity
        or data.get("service") != "forge-model-viewer"
        or data.get("checkout_id") != checkout_identity(root)
    ):
        raise CliError("Port belongs to another service, checkout or older viewer; choose --port")
    if not no_browser:
        webbrowser.open(url)
    return {
        "url": url,
        "pid": data.get("pid"),
        "repository_id": identity,
        "mode": "local",
        "started": started,
    }


def checkout_identity(root: Path) -> str:
    """Distinguish local worktrees sharing a model ID without publishing absolute paths."""
    return hashlib.sha256(str(root.resolve()).encode()).hexdigest()


def allowed_host(root: Path, port: int, host: str | None) -> bool:
    """Reject DNS rebinding and every non-loopback host."""
    return host in {f"127.0.0.1:{port}", f"localhost:{port}", f"{project_hostname(root)}:{port}"}


class _LoopbackHTTPServer(ThreadingHTTPServer):
    """Bind the numeric loopback interface without HTTPServer's reverse-DNS lookup."""

    def server_bind(self) -> None:
        """Retain normal socket checks and derive HTTP metadata from the bound address."""
        TCPServer.server_bind(self)
        self.server_name = str(self.server_address[0])
        self.server_port = self.server_address[1]


# @forge:code
# id: bind_loopback_viewer
# name: Bind Loopback Viewer Without DNS
# description: Bind the numeric loopback interface with ordinary OS port checks; derive
#   HTTP metadata directly rather than waiting on unrelated reverse-DNS infrastructure.
# component: component:cli_dashboard
# symbol: _LoopbackHTTPServer
# verification:
#   required: []
# @forge:end


class _ModelReader:
    """Share an in-flight read; each later refresh still reads current source."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.lock = threading.Lock()
        self.pending: Future[dict[str, Any]] | None = None

    def read(self) -> dict[str, Any]:
        """Return one shared model for overlapping requests, without retaining stale results."""
        with self.lock:
            owner = self.pending is None or self.pending.done()
            if owner:
                self.pending = Future()
            pending = self.pending
        assert pending is not None
        if owner:
            try:
                pending.set_result(export_snapshot(self.root))
            except BaseException as error:
                pending.set_exception(error)
        return pending.result()


def serve(root: Path, port: int, watch_parent: bool = False) -> None:
    """Serve read-only model/asset requests; no factory services are imported or started."""
    asset_root = assets()
    identity = project_record(Repository(root))["repository_id"]
    model_reader = _ModelReader(root)

    class Handler(BaseHTTPRequestHandler):
        def end_headers(self) -> None:
            self.send_header("X-Frame-Options", "DENY")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self'; "
                "img-src 'self' data:; font-src 'self'; connect-src 'self'; "
                "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
            )
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def reply(self, status: int, value: Any) -> None:
            data = json.dumps(value).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)

        def do_GET(self) -> None:
            if not allowed_host(root, server.server_port, self.headers.get("Host")):
                return self.reply(403, {"error": "Local model viewer hosts only"})
            path = urllib.parse.urlsplit(self.path).path
            if path == "/api/health":
                return self.reply(
                    200,
                    {
                        "service": "forge-model-viewer",
                        "mode": "read-only",
                        "repository_id": identity,
                        "checkout_id": checkout_identity(root),
                        "pid": os.getpid(),
                    },
                )
            if path == "/forge-model.json":
                try:
                    snapshot = model_reader.read()
                except (ValueError, OSError):
                    return self.reply(503, {"error": "Could not read the configured model"})
                return self.reply(200, snapshot)
            if path.startswith("/api/") or asset_root is None:
                return self.reply(404, {"error": "Unknown model viewer endpoint"})
            import mimetypes

            try:
                target = safe(asset_root, urllib.parse.unquote(path).lstrip("/") or "index.html")
            except ValueError:
                return self.reply(403, {"error": "Asset path outside viewer"})
            if not target.is_file():
                return self.reply(404, {"error": "Asset unavailable"})
            data = target.read_bytes()
            self.send_response(200)
            self.send_header(
                "Content-Type", mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            )
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)

        def do_HEAD(self) -> None:
            self.do_GET()

        def do_POST(self) -> None:
            self.reply(405, {"error": "Forge is a read-only architecture viewer"})

        do_PUT = do_POST
        do_PATCH = do_POST
        do_DELETE = do_POST

    server = _LoopbackHTTPServer(("127.0.0.1", port), Handler)
    print(json.dumps({"port": server.server_port}), flush=True)
    parent = os.getppid()

    def stop(_signal: int, _frame: Any) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    if watch_parent:

        def watch() -> None:
            while os.getppid() == parent:
                time.sleep(0.5)
            server.shutdown()

        threading.Thread(target=watch, daemon=True).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    import argparse

    arguments = argparse.ArgumentParser(description=__doc__)
    arguments.add_argument("root", type=Path)
    arguments.add_argument("port", type=int)
    arguments.add_argument("--watch-parent", "--parent-stdin", action="store_true")
    parsed = arguments.parse_args()
    serve(parsed.root.resolve(), parsed.port, parsed.watch_parent)
