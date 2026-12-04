"""Exercise real local lifecycle and evidence boundaries without production services."""

import importlib.util
import json
import os
import signal
import socket
import sys
from pathlib import Path
from typing import Any

import pytest
from forge_cli import deployment_evidence as reader
from forge_cli import monitoring

ROOT = Path(__file__).resolve().parents[1]


def module(name: str, path: Path) -> Any:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


tracker = module("tracking", ROOT / "scripts/track_deployments.py")


def test_observation_does_not_claim_deployed_source(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(tracker, "probe", lambda url: "healthy")
    record = tracker.track(tmp_path, "dashboard", "observe")
    assert record["state"] == "observed"
    assert "source" not in record
    evidence = reader.deployment_evidence(tmp_path)
    assert evidence["records"][0]["checks"][0]["health"] == "healthy"
    assert evidence["rejected"] == 0


def test_launch_observe_and_stop_real_isolated_service(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    monkeypatch.setitem(
        tracker.TARGETS,
        "fixture",
        {
            "containers": ["container:fixture"],
            "ports": [port],
            "checks": [f"http://127.0.0.1:{port}/"],
            "command": [
                sys.executable,
                "-m",
                "http.server",
                str(port),
                "--bind",
                "127.0.0.1",
            ],
        },
    )
    record = tracker.track(tmp_path, "fixture", "deploy", wait_seconds=5)
    try:
        assert record["state"] == "succeeded"
        assert record["checks"][0]["health"] == "healthy"
        assert "pid" not in reader.deployment_evidence(tmp_path)["records"][0]
        blocked = tracker.track(tmp_path, "fixture", "deploy", wait_seconds=0)
        assert blocked["state"] == "failed"
        assert "occupied" in blocked["message"]
        assert tracker.probe(f"http://127.0.0.1:{port}/") == "healthy"
    finally:
        os.killpg(record["pid"], signal.SIGTERM)
        os.waitpid(record["pid"], 0)


def test_failed_launch_is_recorded(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(
        tracker.TARGETS,
        "fixture",
        {
            "containers": ["container:fixture"],
            "ports": [],
            "checks": ["http://127.0.0.1:1/"],
            "command": [sys.executable, "-c", "raise SystemExit(1)"],
        },
    )
    record = tracker.track(tmp_path, "fixture", "deploy", wait_seconds=0)
    assert record["state"] == "failed"
    assert record["completed_at"]
    assert reader.deployment_evidence(tmp_path)["records"][0]["state"] == "failed"


def test_reader_rejects_invalid_secret_urls_and_symlinks(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(tracker, "probe", lambda url: "healthy")
    record = tracker.track(tmp_path, "dashboard", "observe")
    directory = tmp_path / ".forge/local/deployments"
    (directory / "invalid.json").write_text("{}")
    secret = {
        **record,
        "checks": [
            {
                "url": "https://user:secret@example.test",
                "health": "healthy",
                "checked_at": tracker.now(),
            }
        ],
    }
    (directory / "secret.json").write_text(json.dumps(secret))
    (directory / "linked.json").symlink_to(directory / (record["id"] + ".json"))
    evidence = reader.deployment_evidence(tmp_path)
    assert len(evidence["records"]) == 1
    assert evidence["rejected"] == 3
    assert "secret" not in json.dumps(evidence)


def test_symlinked_evidence_directory_is_not_read_or_written(tmp_path: Path) -> None:
    (tmp_path / ".forge").symlink_to(ROOT / ".forge", target_is_directory=True)
    with pytest.raises(ValueError):
        tracker.track(tmp_path, "dashboard", "observe")
    assert reader.deployment_evidence(tmp_path)["unavailable"] is True


# @forge:test_case
# id: local_deployment_tracking_tests
# name: Local Deployment Tracking Verification
# description: Start and stop an isolated real HTTP process; prove occupied-port rejection,
#   failed startup persistence, observation-only provenance and safe bounded evidence reading.
# component: component:cli_dashboard
# verifies:
# - criterion: criterion:deployment_tracking_lifecycle
#   description: A real isolated service starts and passes readiness; occupied ports reject
#     safely and cancelled or failed startup cleans up and persists failure.
# - criterion: criterion:deployment_observation_provenance
#   description: Observations contain no source revision, and invalid or secret-bearing records
#     and symlinks are rejected by the exporter.
# @forge:end


def test_interrupt_pending_startup_cleans_owned_process_group(tmp_path: Path) -> None:
    import subprocess
    import time

    code = f"""
import sys
from pathlib import Path
sys.path.insert(0, {str(ROOT / "scripts")!r})
import track_deployments as t
t.ROOT = Path({str(tmp_path)!r})
t.TARGETS['dashboard'] = {{
    'containers': ['container:fixture'], 'ports': [],
    'checks': ['http://127.0.0.1:1/'],
    'command': [sys.executable, '-c', 'import time; time.sleep(60)'],
}}
# Persist the PID immediately for the test to observe ownership before interruption.
class SlowOpener:
    def open(self, *args, **kwargs):
        import time
        (t.ROOT / 'probe.started').write_text('started')
        time.sleep(60)
t.build_opener = lambda *args: SlowOpener()
original = t.subprocess.Popen
def start(*args, **kwargs):
    process = original(*args, **kwargs)
    (t.ROOT / 'child.pid').write_text(str(process.pid))
    return process
t.subprocess.Popen = start
sys.argv = ['tracker', 'deploy']
raise SystemExit(t.main())
"""
    process = subprocess.Popen([sys.executable, "-c", code], stdout=subprocess.DEVNULL)
    child_pid = None
    try:
        deadline = time.monotonic() + 5
        while not (tmp_path / "probe.started").exists() and time.monotonic() < deadline:
            time.sleep(0.05)
        child_pid = int((tmp_path / "child.pid").read_text())
        process.terminate()
        assert process.wait(timeout=8) == 1
        with pytest.raises(ProcessLookupError):
            os.kill(child_pid, 0)
        records = reader.deployment_evidence(tmp_path)["records"]
        assert records[0]["state"] == "failed"
        assert records[0]["completed_at"]
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        if child_pid:
            try:
                os.killpg(child_pid, signal.SIGKILL)
            except ProcessLookupError:
                pass


def declared_model(root: Path, **overrides: Any) -> None:
    """Write a minimal customer monitoring configuration."""
    import yaml

    deployment = {
        "environment": "staging",
        "endpoint": "http://127.0.0.1:8765",
        "monitoring": {
            "checks": [
                {
                    "id": "ready",
                    "kind": "http",
                    "path": "/readyz",
                    "stale_after_seconds": 60,
                }
            ]
        },
        **overrides,
    }
    (root / ".forge").mkdir(exist_ok=True)
    (root / ".forge/containers.yaml").write_text(
        yaml.safe_dump({"containers": [{"id": "api", "deployment": [deployment]}]})
    )


def test_declared_observation_has_identity_expiry_and_exportable_evidence(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from datetime import datetime

    declared_model(tmp_path)
    urls = []
    monkeypatch.setattr(monitoring, "probe", lambda url: urls.append(url) or "healthy")
    record = monitoring.observe_model(tmp_path, "staging")
    assert urls == ["http://127.0.0.1:8765/readyz"]
    check = record["checks"][0]
    assert check["id"] == "ready"
    assert check["containers"] == ["container:api"]
    assert (
        datetime.fromisoformat(check["expires_at"]) - datetime.fromisoformat(check["checked_at"])
    ).total_seconds() == 60
    assert "source" not in record
    assert reader.deployment_evidence(tmp_path)["records"][0]["checks"] == record["checks"]


@pytest.mark.parametrize(
    "endpoint",
    [
        "https://user:secret@example.com",
        "file:///tmp/x",
        "https://example.com/?token=secret",
    ],
)
def test_invalid_declared_endpoints_never_probe(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, endpoint: str
) -> None:
    declared_model(tmp_path, endpoint=endpoint)
    monkeypatch.setattr(monitoring, "probe", lambda url: pytest.fail("Must not probe"))
    with pytest.raises(ValueError):
        monitoring.observe_model(tmp_path, "staging")


def test_declared_paths_and_duplicate_ids_are_rejected(tmp_path: Path) -> None:
    for path in ("//other.example/", "/ready?token=x", "/ready#fragment"):
        declared_model(
            tmp_path,
            monitoring={
                "checks": [
                    {
                        "id": "ready",
                        "kind": "http",
                        "path": path,
                        "stale_after_seconds": 60,
                    }
                ]
            },
        )
        with pytest.raises(ValueError):
            monitoring.observe_model(tmp_path, "staging")
    check = {"id": "ready", "kind": "http", "path": "/", "stale_after_seconds": 60}
    declared_model(tmp_path, monitoring={"checks": [check, dict(check)]})
    with pytest.raises(ValueError, match="unique"):
        monitoring.observe_model(tmp_path, "staging")
    with pytest.raises(ValueError, match="No HTTP"):
        monitoring.observe_model(tmp_path, "production")


def test_real_http_assertions_and_configuration_fingerprints(tmp_path: Path) -> None:
    """A real listener must satisfy the response contract, not just return HTTP 200."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            body = b'{"status":"ready"}' if self.path == "/readyz" else b"<html>fallback</html>"
            self.send_response(200)
            self.end_headers()
            self.wfile.write(body)

    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            endpoint = f"http://127.0.0.1:{server.server_port}"
            check = {
                "id": "ready",
                "kind": "http",
                "path": "/readyz",
                "stale_after_seconds": 60,
                "expect": {"json": {"status": "ready"}},
            }
            declared_model(tmp_path, endpoint=endpoint, monitoring={"checks": [check]})
            first = monitoring.observe_model(tmp_path, "staging")
            assert first["checks"][0]["health"] == "healthy"
            assert reader.deployment_evidence(tmp_path)["rejected"] == 0
            check["expect"]["json"]["status"] = "different"
            declared_model(tmp_path, endpoint=endpoint, monitoring={"checks": [check]})
            changed = monitoring.observe_model(tmp_path, "staging")
            assert changed["checks"][0]["health"] == "unhealthy"
            assert changed["checks"][0]["fingerprint"] != first["checks"][0]["fingerprint"]
            assert (
                tracker.probe(endpoint + "/missing", {"json": {"status": "ready"}}) == "unhealthy"
            )
            assert tracker.probe(endpoint + "/readyz", {"status": 204}) == "unhealthy"
            check["id"] = "fallback"
            check["path"] = "/missing"
            declared_model(
                tmp_path,
                endpoint=endpoint,
                monitoring={
                    "checks": [
                        first["checks"][0]["configuration"],
                        check,
                    ]
                },
            )
            complete = monitoring.observe_model(tmp_path, "staging")
            assert [item["health"] for item in complete["checks"]] == [
                "healthy",
                "unhealthy",
            ]
        finally:
            server.shutdown()
            thread.join()


def test_example_listener_and_cli_gate(tmp_path: Path) -> None:
    """Exercise the shipped example over HTTP and verify the command's failure exit."""
    import subprocess
    import threading
    from http.server import HTTPServer

    example = module("health_demo", ROOT / "examples/forge_workspace/scripts/health_service.py")
    with HTTPServer(("127.0.0.1", 0), example.ReadinessHandler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            check = {
                "id": "ready",
                "kind": "http",
                "path": "/readyz",
                "stale_after_seconds": 60,
                "expect": {"json": {"status": "ready", "service": "forge-workspace-health-demo"}},
            }
            declared_model(
                tmp_path,
                endpoint=f"http://127.0.0.1:{server.server_port}",
                monitoring={"checks": [check]},
            )
            command = [
                sys.executable,
                str(ROOT / "scripts/track_deployments.py"),
                "observe",
                "--target",
                "model",
                "--root",
                str(tmp_path),
                "--environment",
                "staging",
            ]
            assert subprocess.run(command, capture_output=True, check=False).returncode == 0
        finally:
            server.shutdown()
            thread.join()
    assert subprocess.run(command, capture_output=True, check=False).returncode == 1


def test_tracked_deploy_fails_when_declared_assertion_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A successful HTTP status alone cannot mark a tracked deployment ready."""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    endpoint = f"http://127.0.0.1:{port}"
    declared_model(
        tmp_path,
        environment="local",
        endpoint=endpoint,
        monitoring={
            "checks": [
                {
                    "id": "ready",
                    "kind": "http",
                    "path": "/readyz",
                    "stale_after_seconds": 60,
                    "expect": {"json": {"status": "wrong"}},
                }
            ]
        },
    )
    monkeypatch.setitem(
        tracker.TARGETS,
        "fixture",
        {
            "containers": ["container:api"],
            "ports": [port],
            "checks": [endpoint + "/readyz"],
            "command": [
                sys.executable,
                str(ROOT / "examples/forge_workspace/scripts/health_service.py"),
                "--port",
                str(port),
            ],
        },
    )
    record = tracker.track(tmp_path, "fixture", "deploy", wait_seconds=1)
    assert record["state"] == "failed"
    assert record["checks"][0]["configuration"]["expect"]["json"]["status"] == "wrong"
    assert tracker.probe(endpoint + "/readyz") == "unhealthy"


def test_reader_rejects_changed_fingerprint(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Configuration cannot be altered independently of its observation fingerprint."""
    declared_model(tmp_path)
    monkeypatch.setattr(monitoring, "probe", lambda url: "healthy")
    record = monitoring.observe_model(tmp_path, "staging")
    path = tmp_path / ".forge/local/deployments" / (record["id"] + ".json")
    record["checks"][0]["configuration"]["path"] = "/different"
    path.write_text(json.dumps(record))
    assert reader.deployment_evidence(tmp_path)["rejected"] == 1
    assert reader.deployment_evidence(tmp_path)["records"] == []


def test_repository_test_mapping_uses_exact_source_identity() -> None:
    """File suites and exact symbols map; similarly named tests in other files do not."""
    import runpy
    from pathlib import Path

    adapter = runpy.run_path(
        str(Path(__file__).resolve().parents[1] / ".forge/scripts/test/run.py")
    )
    records = [
        {"id": "suite", "file": "a.py"},
        {"id": "case", "file": "a.py", "symbol": "test_one"},
        {"id": "other", "file": "b.py", "symbol": "test_one"},
    ]
    assert [r["id"] for r in adapter["links"](records, "a.py", ["test_one"])] == ["suite", "case"]
    assert adapter["links"](records, "c.py", ["test_one"]) == []
