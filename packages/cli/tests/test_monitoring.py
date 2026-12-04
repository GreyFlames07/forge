"""Customer-project observation entry points and local dashboard evidence."""

import json
import os
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest
import yaml

from forge_cli.monitoring import run_project
from forge_cli.project import initialize


@pytest.fixture
def monitored(root: Path):
    """Expose a disposable service and declare checks in two environments."""

    class Ready(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/readyz" else 503)
            self.end_headers()

    server = ThreadingHTTPServer(("127.0.0.1", 0), Ready)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    endpoint = f"http://127.0.0.1:{server.server_port}"
    document = {
        "schema_version": "1.0.0",
        "containers": [
            {
                "id": "api",
                "name": "API",
                "system": "system:project",
                "kind": "application",
                "deployment": [
                    {
                        "environment": env,
                        "endpoint": endpoint,
                        "monitoring": {
                            "checks": [
                                {
                                    "id": "ready",
                                    "kind": "http",
                                    "path": path,
                                    "stale_after_seconds": 60,
                                }
                            ]
                        },
                    }
                    for env, path in [("dev", "/readyz"), ("staging", "/failed")]
                ],
            }
        ],
        "flows": [],
    }
    (root / ".forge/containers.yaml").write_text(yaml.safe_dump(document))
    template = (root / ".forge/scripts/observe/dev.sh").read_text()
    (root / ".forge/scripts/observe/staging.sh").write_text(
        template.replace("bound to dev", "bound to staging").replace(
            "--environment dev", "--environment staging"
        )
    )
    from forge_cli.common import config

    cfg = config(root)
    cfg["operations"]["observe/staging"] = {"environment": "staging"}
    (root / ".forge/operations.yaml").write_text(yaml.safe_dump(cfg))
    yield root
    server.shutdown()
    server.server_close()
    thread.join()


def test_customer_script_observes_selected_environment(monitored: Path) -> None:
    assert run_project(monitored, "dev") is True
    assert run_project(monitored, "staging") is False
    records = [
        json.loads(path.read_text())
        for path in (monitored / ".forge/local/deployments").glob("*.json")
    ]
    assert {record["environment"] for record in records} == {"dev", "staging"}
    assert not (monitored / "packages").exists()
    assert not (monitored / "scripts").exists()
    # The same entry point emits the runner's canonical result contract.
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "forge_cli",
            "--project",
            str(monitored),
            "run",
            "observe",
            "--dev",
            "--json",
        ],
        capture_output=True,
        text=True,
        timeout=20,
    )
    assert result.returncode == 0, result.stderr
    assert json.loads(result.stdout)["state"] == "succeeded"


def test_observation_never_falls_back_to_another_environment(monitored: Path) -> None:
    with pytest.raises(ValueError, match="exactly one observe"):
        run_project(monitored, "production")
    template = (monitored / ".forge/scripts/observe/dev.sh").read_text()
    (monitored / ".forge/scripts/observe/staging.sh").write_text(template)
    with pytest.raises(ValueError):
        run_project(monitored, "staging")
    with pytest.raises(ValueError):
        run_project(monitored, "../dev")
    assert not (monitored / ".forge/local/deployments").exists()


def test_init_preserves_customer_observer(root: Path) -> None:
    script = root / ".forge/scripts/observe/dev.sh"
    script.write_text("# customer-owned observer\n")
    initialize(root, ["codex"], None, False)
    assert script.read_text() == "# customer-owned observer\n"
    script.unlink()
    group = root / ".forge/scripts/observe"
    group.mkdir(exist_ok=True)
    (group / "local.sh").write_text("# existing operation\n")
    initialize(root, ["codex"], None, False)
    assert not script.exists()


def test_observer_rejects_symlink(root: Path, tmp_path: Path) -> None:
    script = root / ".forge/scripts/observe/dev.sh"
    script.unlink()
    script.symlink_to(tmp_path / "outside.sh")
    with pytest.raises(ValueError):
        run_project(root, "local")


def test_packaged_dashboard_observes_and_exports(monitored: Path) -> None:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    process = subprocess.Popen(
        [sys.executable, "-m", "forge_cli.dashboard", str(monitored), str(port)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        env=os.environ.copy(),
    )
    try:
        for _ in range(100):
            try:
                with urlopen(base + "/api/forge/observe", timeout=1) as response:
                    assert json.load(response) == {"available": True}
                break
            except OSError:
                time.sleep(0.05)
        else:
            pytest.fail("Dashboard failed to start")
        headers = {"Content-Type": "application/json", "X-Forge-Observe": "1", "Origin": base}
        for body, origin, code in [
            ({"environment": "local"}, "https://elsewhere.test", 403),
            ({"environment": "local", "command": "anything"}, base, 400),
        ]:
            with pytest.raises(HTTPError) as error:
                urlopen(
                    Request(
                        base + "/api/forge/observe",
                        data=json.dumps(body).encode(),
                        headers={**headers, "Origin": origin},
                    ),
                    timeout=5,
                )
            assert error.value.code == code
        with urlopen(
            Request(
                base + "/api/forge/observe", data=b'{"environment":"staging"}', headers=headers
            ),
            timeout=15,
        ) as response:
            assert json.load(response) == {"completed": True, "healthy": False}
        with urlopen(base + "/api/forge/monitoring", timeout=5) as response:
            status = json.load(response)
        assert status["completed_at"] > 0 and not status["running"]
        assert status["settings"]["interval_seconds"] == 60
        with urlopen(
            Request(
                base + "/api/forge/monitoring",
                data=b'{"interval_seconds":60,"environments":["dev"]}',
                headers=headers,
            ),
            timeout=5,
        ) as response:
            assert json.load(response)["settings"]["environments"] == ["dev"]
        with pytest.raises(HTTPError) as error:
            urlopen(
                Request(
                    base + "/api/forge/monitoring",
                    data=b'{"interval_seconds":1,"environments":["dev"]}',
                    headers=headers,
                ),
                timeout=5,
            )
        assert error.value.code == 400
        with urlopen(base + "/forge-model.json", timeout=10) as response:
            snapshot = json.load(response)
        assert snapshot["deployment_evidence"]["records"][0]["environment"] == "staging"
        assert snapshot["deployment_evidence"]["records"][0]["checks"][0]["health"] == "unhealthy"
        assert "sources" in snapshot and "structure_previews" in snapshot
    finally:
        process.terminate()
        process.wait(timeout=5)


# @forge:test_case
# id: customer_monitoring_portability
# name: Customer monitoring portability
# description: Initialize an isolated project and exercise its observer, runner result,
#   environment selection, loopback authorization and dashboard evidence with a real HTTP fixture.
# component: component:cli_dashboard
# verifies: []
# @forge:end


def test_dashboard_resolves_selector_from_configuration(monitored: Path) -> None:
    from forge_cli.common import config
    from forge_cli.store import Store

    script = monitored / ".forge/scripts/observe/dev.sh"
    script.rename(script.with_name("development_check.sh"))
    cfg = config(monitored)
    cfg["operations"]["observe/development_check"] = cfg["operations"].pop("observe/dev")
    (monitored / ".forge/operations.yaml").write_text(yaml.safe_dump(cfg))
    assert run_project(monitored, "dev") is True
    run = Store(monitored).list()[0]
    assert run["selector"] == "development_check"
    assert run["environment"] == "dev"
    assert run["source"]["working_tree_digest"] is None
    assert run["result"]["artifacts"] == ["deployment.json"]
    cfg["operations"]["observe/duplicate"] = {"environment": "dev"}
    (monitored / ".forge/operations.yaml").write_text(yaml.safe_dump(cfg))
    with pytest.raises(ValueError, match="exactly one"):
        run_project(monitored, "dev")


def test_observation_service_runs_only_explicit_checks(monitored: Path) -> None:
    from forge_cli.observation_service import ObservationService
    from forge_cli.store import Store

    service = ObservationService(monitored)
    assert not service.status()["running"]
    assert not (monitored / ".forge/local/runs.sqlite3").exists()
    assert service.check("dev") is True
    assert len(Store(monitored).list()) == 1
    assert service.status()["completed_at"] > 0
    assert service.check("staging") is False
    assert len(Store(monitored).list()) == 2
    service.lock.acquire()
    try:
        with pytest.raises(ValueError, match="already running"):
            service.check("dev")
    finally:
        service.lock.release()


def test_scheduler_runs_only_configured_environments_and_stops(monitored: Path) -> None:
    from forge_cli.observation_service import ObservationService
    from forge_cli.store import Store

    service = ObservationService(monitored)
    original = json.loads((monitored / ".forge/settings.json").read_text())
    assert service.update_settings({"interval_seconds": 10, "environments": ["dev"]}) == {
        "interval_seconds": 10,
        "environments": ["dev"],
    }
    assert (
        json.loads((monitored / ".forge/settings.json").read_text())["model"] == original["model"]
    )
    with pytest.raises(ValueError):
        service.update_settings({"interval_seconds": 10, "environments": ["unknown"]})
    service.start()
    try:
        deadline = time.monotonic() + 16
        while service.completed == 0 and time.monotonic() < deadline:
            time.sleep(0.1)
        assert service.completed > 0
        assert [run["environment"] for run in Store(monitored).list()] == ["dev"]
    finally:
        service.close()
        assert service.thread is not None
        service.thread.join(timeout=3)
        assert not service.thread.is_alive()
