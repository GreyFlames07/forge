"""Loopback dashboard hosting with explicit project identity and same-origin actions."""

import json
import os
import re
import signal
import socketserver
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from concurrent.futures import Future, ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from forge_model.project_settings import project_record
from forge_model.source import Repository

from .common import CliError, config, safe
from .observation_service import ObservationService
from .project import resources
from .services import request
from .snapshot import export_snapshot
from .test_service import TestService

# @forge:component
# id: cli_dashboard
# name: CLI Dashboard Launcher
# description: Open the loopback local dashboard at a project-specific forge.localhost URL.
# container: container:workbench_cli
# responsibilities:
# - Serve only bundled assets and model snapshots for one fixed project.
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
    if data.get("repository_id") != identity or data.get("service") != "forge-local":
        raise CliError("Port belongs to another service or project; choose --port")
    if not no_browser:
        webbrowser.open(url)
    return {
        "url": url,
        "pid": data.get("pid"),
        "repository_id": identity,
        "mode": "local",
    }


def allowed_host(root: Path, port: int, host: str | None) -> bool:
    """Accept only local dashboard hosts, including the cloud tunnel's local port."""
    if host in {f"127.0.0.1:{port}", f"localhost:{port}", f"{project_hostname(root)}:{port}"}:
        return True
    if os.environ.get("FORGE_CLOUD_WORKER_ID") and host:
        match = re.fullmatch(r"(?:127\.0\.0\.1|localhost):([0-9]{1,5})", host)
        return bool(match and 1 <= int(match[1]) <= 65535)
    return False


def serve(root: Path, port: int, watch_parent: bool = False) -> None:
    """Serve a fixed project and explicit same-origin observation requests."""
    asset_root = None if watch_parent else assets()
    repository_id = project_record(Repository(root))["repository_id"]

    observer = ObservationService(root)
    tester = TestService(root)
    from .github_auth import GitHubAuth

    github = GitHubAuth(root)
    from .codex_auth import CodexAuth

    codex = CodexAuth(root)
    model_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="forge-model")
    model_lock = threading.Lock()
    pending_model: Future[dict[str, Any]] | None = None

    def live_model() -> dict[str, Any]:
        # Concurrent readers share only an in-flight crawl. A later refresh reads files again.
        nonlocal pending_model
        with model_lock:
            if pending_model is None or pending_model.done():
                pending_model = model_pool.submit(export_snapshot, root)
            pending = pending_model
        return pending.result()

    class Handler(BaseHTTPRequestHandler):
        def address_string(self) -> str:
            return (
                "local-ssh"
                if os.environ.get("FORGE_DASHBOARD_SOCKET")
                else super().address_string()
            )

        def end_headers(self) -> None:
            # Prevent another site framing the local UI and tricking users into
            # clicking controls that execute repository operations.
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Content-Security-Policy", "frame-ancestors 'none'")
            self.send_header("Referrer-Policy", "no-referrer")
            super().end_headers()

        def reply(self, status: int, value: dict[str, Any]) -> None:
            content = json.dumps(value).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(content)))
            self.end_headers()
            self.wfile.write(content)

        def do_POST(self) -> None:
            host = self.headers.get("Host")
            if (
                not allowed_host(root, port, host)
                or self.headers.get("Origin") != f"http://{host}"
                or self.headers.get("X-Forge-Observe") != "1"
                or self.headers.get("Content-Type") != "application/json"
            ):
                return self.reply(403, {"error": "Same-origin local requests only."})
            if self.path == "/api/forge/work":
                from .agent_handoff import start_local
                from .work import dispatch, local_store

                try:
                    length = int(self.headers.get("Content-Length", "0"))
                    if not 0 < length <= 65536 or self.headers.get("Transfer-Encoding"):
                        return self.reply(413, {"error": "Invalid request size"})
                    self.connection.settimeout(5)
                    value = json.loads(self.rfile.read(length))
                    if not isinstance(value, dict) or value.get("action") not in {
                        "save",
                        "launch",
                        "list",
                        "activity",
                        "reconcile",
                        "cancel",
                        "sync",
                        "github_check",
                        "github_login",
                        "codex_check",
                        "codex_login",
                    }:
                        raise ValueError("Unknown work request")
                    if value.get("action") == "activity":
                        from .agent_activity import activity

                        return self.reply(200, activity(root, value["id"]))
                    from .cloud_sync import status, synchronize

                    if value.get("action") in {"codex_check", "codex_login"}:
                        if set(value) != {"action"}:
                            raise ValueError("Unexpected Codex sign-in fields")
                        result = (
                            codex.check(force=True)
                            if value["action"] == "codex_check"
                            else codex.start()
                        )
                        return self.reply(200, {"codex": result})
                    if (
                        value.get("action") == "launch"
                        and value.get("agent") == "codex"
                        and os.environ.get("FORGE_CLOUD_WORKER_ID")
                        and codex.check(force=True)["state"] != "authenticated"
                    ):
                        raise ValueError(
                            "Sign in to Codex on this worker before starting a ticket."
                        )
                    if value.get("action") in {"github_check", "github_login"}:
                        if set(value) != {"action"}:
                            raise ValueError("Unexpected GitHub sign-in fields")
                        result = (
                            github.check() if value["action"] == "github_check" else github.start()
                        )
                        return self.reply(200, {"github": result})
                    if value.get("action") == "sync":
                        return self.reply(200, {"checkout": synchronize(root)})
                    # Cloud ticket edits and queue reservations mutate only private records.
                    # They must remain responsive while the executor owns its source lease.
                    result = dispatch(local_store(root), value)
                    if value.get("action") == "list":
                        result["checkout"] = status(root)
                        result["agents"] = {"codex": codex.check()}
                    if value.get("action") == "launch":
                        start_local(root)
                    return self.reply(200, result)
                except (ValueError, OSError, KeyError, TypeError) as error:
                    return self.reply(400, {"error": str(error)})
            if self.path == "/api/forge/monitoring":
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                    if not 0 < length <= 4096 or self.headers.get("Transfer-Encoding"):
                        return self.reply(413, {"error": "Invalid request size."})
                    self.connection.settimeout(5)
                    value = json.loads(self.rfile.read(length))
                    if not isinstance(value, dict):
                        raise ValueError("Expected monitoring settings")
                    return self.reply(200, {"settings": observer.update_settings(value)})
                except (ValueError, OSError):
                    return self.reply(400, {"error": "Invalid monitoring settings or environment."})
            if self.path == "/api/forge/maintenance":
                from .maintenance_config import set_mode

                try:
                    length = int(self.headers.get("Content-Length", "0"))
                    if not 0 < length <= 4096 or self.headers.get("Transfer-Encoding"):
                        return self.reply(413, {"error": "Invalid request size."})
                    self.connection.settimeout(5)
                    value = json.loads(self.rfile.read(length))
                    if not isinstance(value, dict) or set(value) != {
                        "target",
                        "mode",
                        "expected_digest",
                    }:
                        raise ValueError("Choose a target, mode and current configuration")
                    return self.reply(
                        200,
                        set_mode(root, value["target"], value["mode"], value["expected_digest"]),
                    )
                except (ValueError, OSError, KeyError, TypeError) as error:
                    return self.reply(400, {"error": str(error)})
            if self.path not in {"/api/forge/observe", "/api/forge/test"}:
                return self.reply(404, {"error": "Unknown endpoint."})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 1024 or self.headers.get("Transfer-Encoding"):
                    return self.reply(413, {"error": "Invalid request size."})
                self.connection.settimeout(5)
                value = json.loads(self.rfile.read(length))
                if (
                    not isinstance(value, dict)
                    or set(value) != {"environment"}
                    or not isinstance(value["environment"], str)
                    or not value["environment"].strip()
                    or len(value["environment"]) > 128
                ):
                    return self.reply(400, {"error": "Choose an environment."})
            except (ValueError, OSError):
                return self.reply(400, {"error": "Invalid observation request."})
            try:
                if self.path == "/api/forge/test":
                    tester.start(value["environment"])
                    return self.reply(202, tester.status())
                healthy = observer.check(value["environment"])
                self.reply(200, {"completed": True, "healthy": healthy})
            except CliError as error:
                return self.reply(400, {"error": str(error)})
            except (ValueError, OSError, subprocess.SubprocessError):
                self.reply(503, {"error": "Could not run checks. Inspect the CLI run history."})

        def do_GET(self) -> None:
            if not allowed_host(root, port, self.headers.get("Host")):
                self.send_error(403)
                return
            path = urllib.parse.urlsplit(self.path).path
            if path == "/api/health":
                from .cloud_worker import executor_ready

                content = json.dumps(
                    {
                        "service": "forge-local",
                        "worker_id": os.environ.get("FORGE_CLOUD_WORKER_ID"),
                        "capabilities": ["github_device_login", "codex_device_login"],
                        "status": "ok" if executor_ready() else "starting",
                        "repository_id": repository_id,
                        "pid": os.getpid(),
                    }
                ).encode()
                kind = "application/json"
            elif path == "/api/forge/work":
                from .cloud_sync import status
                from .work import local_store

                return self.reply(
                    200,
                    {
                        **local_store(root).listing(),
                        "checkout": status(root),
                        "agents": {"codex": codex.check()},
                    },
                )
            elif path in {"/api/forge/test-artifact", "/api/forge/maintenance-artifact"}:
                from .test_reports import artifact

                try:
                    query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
                    if path == "/api/forge/maintenance-artifact":
                        from .maintenance import review_artifact

                        target = review_artifact(
                            root, query["incident"][0], query["stage"][0], query["name"][0]
                        )
                    else:
                        target = artifact(root, query["run"][0], query["name"][0])
                    content = target.read_bytes()
                except (ValueError, OSError, KeyError):
                    self.send_error(404)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Disposition", "attachment")
                self.send_header("Content-Length", str(len(content)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(content)
                return
            elif path == "/api/forge/observe":
                try:
                    available = any(
                        key == "observe" or key.startswith("observe/")
                        for key in config(root).get("operations", {})
                    )
                except ValueError:
                    available = False
                return self.reply(200, {"available": available})
            elif path == "/api/forge/test":
                try:
                    return self.reply(200, tester.status())
                except (ValueError, OSError):
                    return self.reply(503, {"error": "Invalid test configuration."})
            elif path == "/api/forge/monitoring":
                try:
                    return self.reply(200, observer.status())
                except (ValueError, OSError):
                    return self.reply(503, {"error": "Invalid Forge monitoring settings."})
            elif path == "/api/forge/maintenance":
                from .maintenance import status as maintenance_status

                try:
                    return self.reply(200, maintenance_status(root))
                except (ValueError, OSError):
                    return self.reply(503, {"error": "Invalid maintenance configuration."})
            elif path in {
                "/api/forge/maintenance-review",
                "/api/forge/maintenance-review-artifact",
            }:
                from .maintenance_review import artifact as retained_artifact
                from .maintenance_review import detail

                try:
                    query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
                    if path == "/api/forge/maintenance-review":
                        return self.reply(200, detail(root, query["incident"][0]))
                    target = retained_artifact(
                        root, query["incident"][0], query["stage"][0], query["name"][0]
                    )
                    with target.open("rb") as stream:
                        data = stream.read(128_001)
                    return self.reply(
                        200,
                        {
                            "content": data[:128_000].decode("utf-8", errors="replace"),
                            "truncated": len(data) > 128_000,
                        },
                    )
                except (ValueError, OSError, KeyError):
                    return self.reply(404, {"error": "Review evidence is unavailable or changed."})
            elif path == "/forge-model.json":
                try:
                    content = json.dumps(live_model()).encode()
                except (ValueError, OSError):
                    return self.reply(503, {"error": "Could not read the configured local model."})
                kind = "application/json"
            else:
                if path.startswith("/api/"):
                    return self.reply(404, {"error": "Unknown endpoint."})
                if asset_root is None:
                    self.send_error(404)
                    return
                import mimetypes

                try:
                    target = safe(
                        asset_root, urllib.parse.unquote(path).lstrip("/") or "index.html"
                    )
                except ValueError:
                    self.send_error(403)
                    return
                if not target.is_file():
                    self.send_error(404)
                    return
                content = target.read_bytes()
                kind = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            self.send_response(200)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(content)

    socket_path = os.environ.get("FORGE_DASHBOARD_SOCKET")
    if socket_path and os.environ.get("FORGE_CLOUD_WORKER_ID"):
        path = Path(socket_path)
        if path != Path("/var/lib/forge/home/dashboard.sock") or path.is_symlink():
            raise CliError("Invalid private worker dashboard socket")
        path.unlink(missing_ok=True)
        server: Any = socketserver.ThreadingUnixStreamServer(str(path), Handler)
        path.chmod(0o600)
    else:
        server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        port = server.server_port
    observer.start()
    from .agent_handoff import start_local

    start_local(root)
    print(json.dumps({"port": port}), flush=True)

    def shutdown() -> None:
        server.shutdown()

    if threading.current_thread() is threading.main_thread():
        signal.signal(
            signal.SIGTERM, lambda *_: threading.Thread(target=shutdown, daemon=True).start()
        )
    if watch_parent:

        def parent_closed() -> None:
            sys.stdin.buffer.read()
            shutdown()

        threading.Thread(target=parent_closed, daemon=True).start()
    try:
        server.serve_forever()
    finally:
        github.close()
        codex.close()
        observer.close()
        server.server_close()
        model_pool.shutdown(wait=True, cancel_futures=True)


if __name__ == "__main__":
    serve(Path(sys.argv[1]), int(sys.argv[2]), "--parent-stdin" in sys.argv[3:])

# @forge:code
# id: launch_cli_dashboard
# name: Launch Cli Dashboard
# description: Start a loopback server serving only
#   a fixed project and bundled assets at its folder-based forge.localhost hostname.
# component: component:cli_dashboard
# @forge:end
