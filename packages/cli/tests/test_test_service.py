"""Test dashboard dispatch using the durable CLI runner and explicit environments."""

import time
from pathlib import Path

import pytest
from conftest import SUCCESS, script, settings

from forge_cli.common import CliError
from forge_cli.test_service import TestService as Service


# @forge:test_case
# id: dashboard_test_dispatch
# name: Dashboard test dispatch
# description: Execute an environment-specific script through the CLI runner,
#   retain failure state and reject unknown environments.
# verifies: []
# @forge:end
def test_dispatch_retains_real_runner_failure(root: Path) -> None:
    script(root, "test/dev.sh", SUCCESS)
    settings(root, {"test/dev": {"environment": "development", "timeout": "10s"}})
    service = Service(root)
    assert service.status()["environments"] == ["development"]
    with pytest.raises(CliError):
        service.start("production")
    service.start("development")
    deadline = time.monotonic() + 10
    while service.status()["running"] and time.monotonic() < deadline:
        time.sleep(0.05)
    status = service.status()
    assert not status["running"]
    # A process exit of zero without actual test evidence must still fail.
    assert status["result"]["state"] == "failed"
    assert status["result"]["run_id"]


def test_running_status_reports_stage_without_exposing_logs(root: Path) -> None:
    """Keep live progress visible without returning arbitrary process output."""
    import json
    from datetime import datetime, timedelta, timezone

    from forge_cli.store import Store

    settings(root, {"test/dev": {"environment": "development"}})
    store = Store(root)
    run = {
        "id": "progress-test",
        "operation": "test",
        "state": "running",
        "created_at": (datetime.now(timezone.utc) - timedelta(seconds=125)).isoformat(),
    }
    store.reserve(run, run["id"], "test")
    directory = store.directory(run["id"])
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "output.log").write_text("Running model\nsecret token\nRunning cli\n")
    store.close()
    import fcntl

    with (directory / "worker.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        status = Service(root).status()
    assert status["running"]
    assert status["active"]["stage"] == "cli"
    assert status["active"]["elapsed_seconds"] >= 125
    assert "secret" not in json.dumps(status)
