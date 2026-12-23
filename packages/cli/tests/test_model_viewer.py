"""Real loopback model-server acceptance without factory participants."""

import json
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from forge_cli import dashboard
from forge_cli.project import initialize


def test_overlapping_model_reads_share_work_and_later_reads_see_edits(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Concurrent navigation shares a real crawl; a later refresh sees authored changes."""
    initialize(tmp_path, ["codex"])
    original = dashboard.export_snapshot
    calls = 0
    ready = threading.Barrier(4)

    def export(root: Path) -> dict:
        nonlocal calls
        calls += 1
        return original(root)

    monkeypatch.setattr(dashboard, "export_snapshot", export)
    reader = dashboard._ModelReader(tmp_path)

    def read() -> dict:
        ready.wait(timeout=10)
        return reader.read()

    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(read) for _ in range(4)]
        snapshots = [future.result(timeout=30) for future in futures]
    assert calls == 1
    assert all(snapshot is snapshots[0] for snapshot in snapshots)
    path = tmp_path / ".forge/system.yaml"
    # Use the schema-independent source bytes to establish that a later read is fresh.
    path.write_text(path.read_text() + "\n# Changed after the first read\n")
    refreshed = reader.read()
    assert calls == 2
    assert refreshed["sources"][".forge/system.yaml"].endswith("# Changed after the first read\n")


def test_model_read_failure_does_not_poison_retry(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An unavailable model can be read again after the input problem is corrected."""
    initialize(tmp_path, ["codex"])
    original = dashboard.export_snapshot

    def unavailable(root: Path) -> dict:
        raise OSError("temporarily unavailable")

    monkeypatch.setattr(dashboard, "export_snapshot", unavailable)
    reader = dashboard._ModelReader(tmp_path)
    with pytest.raises(OSError, match="temporarily unavailable"):
        reader.read()
    monkeypatch.setattr(dashboard, "export_snapshot", original)
    assert reader.read()["model"]["system"]["id"] == "project"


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
