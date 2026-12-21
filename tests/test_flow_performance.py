"""Explicit bounded local load/soak budgets against actual CLI, browser and installers."""

import json
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from flow_support import (
    ROOT,
    assert_latency,
    authored_bytes,
    distribution,
    install_journey,
    native_release,
    run_model,
    seeded_project,
    viewer,
)


@pytest.mark.parametrize("scenario,duration,clients", [("load", 5, 4), ("soak", 30, 2)])
def test_compilation_performance(
    tmp_path: Path, scenario: str, duration: int, clients: int
) -> None:
    """Measure fresh CLI processes over 120 containers and preserve authored inputs."""
    root = seeded_project(tmp_path / "project")
    before = authored_bytes(root)
    deadline = time.monotonic() + duration

    def client() -> list[float]:
        timings = []
        while time.monotonic() < deadline or len(timings) < 2:
            started = time.monotonic()
            result = run_model(root)
            assert result.returncode == 0, result.stdout + result.stderr
            value = json.loads(result.stdout)
            assert len(value["model"]["container"]) == 120
            assert not [f for f in value["findings"] if f["severity"] == "error"]
            timings.append((time.monotonic() - started) * 1000)
        return timings

    with ThreadPoolExecutor(max_workers=clients) as pool:
        timings = [
            elapsed for batch in pool.map(lambda _: client(), range(clients)) for elapsed in batch
        ]
    assert_latency(timings, 5000, clients * 2)
    assert authored_bytes(root) == before
    print(scenario)


@pytest.mark.parametrize("scenario,duration,clients", [("load", 5, 4), ("soak", 30, 1)])
def test_inspection_performance(tmp_path: Path, scenario: str, duration: int, clients: int) -> None:
    """Include Chromium refresh/render and real model HTTP work in each measured transaction."""
    root = seeded_project(tmp_path / "project")
    before = authored_bytes(root)
    with viewer(root) as origin:
        result = subprocess.run(
            ["node", "e2e/flow-performance-driver.mjs", origin, str(duration), str(clients), "120"],
            cwd=ROOT / "apps/dashboard",
            capture_output=True,
            text=True,
            timeout=150,
            check=False,
        )
        assert result.returncode == 0, result.stdout + result.stderr
        assert_latency(json.loads(result.stdout), 10000, clients * 2)
    assert authored_bytes(root) == before
    print(scenario)


@pytest.fixture(scope="module")
def release(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Reuse the actual built runtime within this performance invocation."""
    return native_release(tmp_path_factory.mktemp("native-flow") / "release")


@pytest.mark.parametrize("scenario,duration,clients", [("load", 5, 2), ("soak", 30, 1)])
def test_installation_performance(
    tmp_path: Path, release: Path, scenario: str, duration: int, clients: int
) -> None:
    """Measure real website, download, native install, browser inspection and uninstall journeys."""
    with distribution(release) as origin:
        deadline = time.monotonic() + duration

        def client(index: int) -> list[float]:
            timings = []
            while time.monotonic() < deadline or len(timings) < 2:
                folder = tmp_path / f"client-{index}-{len(timings)}"
                timings.append(install_journey(origin, folder))
            return timings

        with ThreadPoolExecutor(max_workers=clients) as pool:
            timings = [elapsed for batch in pool.map(client, range(clients)) for elapsed in batch]
        assert_latency(timings, 30000, clients * 2)
    print(scenario)


# @forge:test_case
# id: compilation_load_and_soak
# name: Compilation load and sustained-process gate
# description: Run four fresh CLI clients for five seconds and two for thirty seconds against
#   120 actual containers; require at least two samples per client, correct models, no errors,
#   p95 at most five seconds and unchanged authored data.
# symbol: test_compilation_performance
# verifies: []
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: flow_compile_performance
# covers:
# - subject: flow:compile_documentation
#   types:
#   - performance.load
#   - performance.soak
#   description: Both parameterized workloads measure actual CLI completion and validate every
#     snapshot and immutable authored input.
# - subject: flow:compile_model_pipeline
#   types:
#   - performance.load
#   - performance.soak
#   description: Actual source reading, extraction, validation and serialization participate
#     in every measured fresh CLI call.
# @forge:end
# @forge:test_case
# id: inspection_load_and_soak
# name: Browser inspection load and sustained-render gate
# description: Four actual Chromium clients refresh/render a 120-container model for five seconds,
#   then one for thirty seconds; every HTTP snapshot and rendered system is checked with p95
#   at most ten seconds and unchanged authored data.
# symbol: test_inspection_performance
# verifies: []
# environment:
#   mode: live
#   profile: local_browser
# execution:
#   target: flow_viewer_performance
# covers:
# - subject: flow:inspect_system_context
#   types:
#   - performance.load
#   - performance.soak
#   description: Time actual browser refreshes through the native model service to rendered/readable
#     system context.
# @forge:end
# @forge:test_case
# id: installation_load_and_soak
# name: Native installation flow load and sustained-journey gate
# description: Two isolated customer clients run full real website/native/browser/uninstall
#   journeys for five seconds, then one for thirty seconds; require at least two complete journeys
#   each, no errors, p95 at most thirty seconds and preserved project bytes.
# symbol: test_installation_performance
# verifies: []
# environment:
#   mode: live
#   profile: local_distribution
# execution:
#   target: flow_install_performance
# covers:
# - subject: flow:install_open_source_forge
#   types:
#   - performance.load
#   - performance.soak
#   description: Measure the actual copied website command, archive transport, bundled CLI,
#     initialized model, real browser inspection, shutdown and uninstall rather than a mocked
#     installer or static GET alone.
# @forge:end
