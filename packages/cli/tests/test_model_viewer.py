"""Real loopback model-server acceptance without factory participants."""

import json
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

import pytest

from forge_cli.project import initialize


# @forge:test_case
# component: component:cli_dashboard
# description: Boot the real Python model server for an isolated repository, read
#   current snapshots, refuse factory reads and mutation methods, reject hostile hosts
#   and confirm runtime state is not created.
# id: architecture_viewer_no_execution
# name: Read-only architecture viewer
# verifies:
# - criterion: criterion:architecture_viewer_read_only
#   description: Assert the stated acceptance behaviour through the implementation.
# - criterion: criterion:architecture_loopback_only
#   description: Assert the stated acceptance behaviour through the implementation.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: code:bridge_local_dashboard_api
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: component:cli_dashboard
#   types:
#   - security.denied
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:architecture_viewer_read_only
#   types:
#   - security.denied
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:architecture_loopback_only
#   types:
#   - security.denied
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_model_server_is_read_only
# @forge:end
def test_model_server_is_read_only(tmp_path: Path) -> None:
    initialize(tmp_path, ["codex"])
    process = subprocess.Popen(
        [sys.executable, "-m", "forge_cli.dashboard", str(tmp_path), "0", "--parent-stdin"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
    )
    try:
        assert process.stdout is not None
        port = json.loads(process.stdout.readline())["port"]
        origin = f"http://127.0.0.1:{port}"
        with urllib.request.urlopen(origin + "/api/health", timeout=10) as response:
            assert json.load(response)["mode"] == "read-only"
        with urllib.request.urlopen(origin + "/forge-model.json", timeout=30) as response:
            snapshot = json.load(response)
        assert snapshot["model"]["system"]["id"] == "project"
        assert "test_evidence" not in snapshot and "deployment_evidence" not in snapshot
        for endpoint in ("work", "test", "observe", "monitoring", "maintenance"):
            with pytest.raises(urllib.error.HTTPError) as rejected:
                urllib.request.urlopen(origin + "/api/forge/" + endpoint, timeout=10)
            assert rejected.value.code == 404
        for method in ("POST", "PUT", "PATCH", "DELETE"):
            request = urllib.request.Request(origin + "/api/forge/work", data=b"{}", method=method)
            with pytest.raises(urllib.error.HTTPError) as rejected:
                urllib.request.urlopen(request, timeout=10)
            assert rejected.value.code == 405
        request = urllib.request.Request(
            origin + "/forge-model.json", headers={"Host": "attacker.example"}
        )
        with pytest.raises(urllib.error.HTTPError) as rejected:
            urllib.request.urlopen(request, timeout=10)
        assert rejected.value.code == 403
        assert not (tmp_path / ".forge/local/runs.sqlite3").exists()
        assert not (tmp_path / ".forge/local/work").exists()
    finally:
        process.terminate()
        process.wait(timeout=10)
