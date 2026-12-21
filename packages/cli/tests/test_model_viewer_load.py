"""Small connected capacity gate against the actual local viewer and model files."""

import json
import subprocess
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from forge_cli.project import initialize


def test_representative_viewer_capacity_and_read_consistency(tmp_path: Path) -> None:
    """Four real clients read a seeded model for three seconds without mutation or errors."""
    initialize(tmp_path, ["codex"])
    for index in range(120):
        payload = {
            "schema_version": "1.0.0",
            "container": {
                "id": f"service_{index}",
                "name": f"Service {index}",
                "system": "system:project",
                "kind": "application",
                "responsibilities": ["Representative modeled boundary."],
                "source_roots": [],
                "verification": {"required": []},
            },
        }
        (tmp_path / f".forge/containers/service_{index}.yaml").write_text(json.dumps(payload))
    authored = {p: p.read_bytes() for p in (tmp_path / ".forge").rglob("*.yaml")}
    process = subprocess.Popen(
        [sys.executable, "-m", "forge_cli.dashboard", str(tmp_path), "0", "--parent-stdin"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
    )
    try:
        assert process.stdout
        port = json.loads(process.stdout.readline())["port"]
        deadline = time.monotonic() + 3

        def read_journey() -> list[float]:
            timings = []
            while time.monotonic() < deadline or len(timings) < 2:
                started = time.monotonic()
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/forge-model.json", timeout=10
                ) as response:
                    assert response.status == 200
                    snapshot = json.load(response)
                assert snapshot["model"]["system"]["id"] == "project"
                assert len(snapshot["model"]["container"]) == 120
                assert not [f for f in snapshot["findings"] if f["severity"] == "error"]
                timings.append((time.monotonic() - started) * 1000)
            return timings

        with ThreadPoolExecutor(max_workers=4) as pool:
            futures = [pool.submit(read_journey) for _ in range(4)]
            timings = sorted(t for future in futures for t in future.result())
        p95 = timings[min(len(timings) - 1, int(len(timings) * 0.95))]
        assert len(timings) >= 8
        assert p95 <= 5000, {"samples": len(timings), "p95_ms": p95}
        assert all(p.read_bytes() == content for p, content in authored.items())
    finally:
        process.terminate()
        process.communicate(timeout=10)


# @forge:test_case
# id: representative_viewer_capacity
# name: Connected viewer capacity
# description: Boot the actual viewer with 120 authored containers, run four concurrent
#   HTTP clients for three seconds, assert correct error-free snapshots and p95 at
#   most five seconds, and compare authored bytes after load.
# symbol: test_representative_viewer_capacity_and_read_consistency
# verifies:
# - criterion: criterion:representative_viewer_capacity
#   description: Four actual clients receive consistent read-only snapshots within
#     the declared initial local acceptance budget.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: viewer_load
# covers:
# - subject: component:cli_dashboard
#   types:
#   - performance.load
#   - data.correctness
#   description: Measure actual endpoint latency and verify the returned model and
#     persisted source under concurrent load.
# - subject: criterion:representative_viewer_capacity
#   types:
#   - system.happy
#   description: Assert the workload, numeric latency threshold and no unintended
#     source mutation.
# @forge:end
