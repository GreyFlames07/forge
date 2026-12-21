"""Live ZAP application scans of the actual packaged viewer and static distribution surface."""

import subprocess
from pathlib import Path
from typing import Iterator

import pytest
from flow_support import (
    ROOT,
    authored_bytes,
    distribution,
    install_journey,
    native_release,
    seeded_project,
    viewer,
)
from zap_support import scan


@pytest.fixture(scope="module")
def served_distribution(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    """Keep actual website/artifact infrastructure available for both connected scans."""
    root = tmp_path_factory.mktemp("zap-distribution")
    release = native_release(root / "release")
    with distribution(release) as origin:
        yield origin


def test_zap_viewer(tmp_path: Path, served_distribution: str) -> None:
    """Render the real application before scanning its HTML/assets/model query boundary."""
    root = seeded_project(tmp_path / "project", count=1)
    before = authored_bytes(root)
    with viewer(root) as origin:
        actual = subprocess.run(
            ["node", "e2e/flow-performance-driver.mjs", origin, ".01", "1", "1"],
            cwd=ROOT / "apps/dashboard",
            capture_output=True,
            text=True,
            check=False,
            timeout=45,
        )
        assert actual.returncode == 0, actual.stdout + actual.stderr
        scan(origin, "/?probe=forge", tmp_path / "zap")
    assert authored_bytes(root) == before
    assert served_distribution.startswith("http://127.0.0.1:")


def test_zap_installation_surface(tmp_path: Path, served_distribution: str) -> None:
    """Complete a real installation/browser journey, then scan its actual public-site surface."""
    install_journey(served_distribution, tmp_path / "customer")
    scan(
        served_distribution, "/forge/get-started/?probe=forge", tmp_path / "zap", static_pages=True
    )


# @forge:test_case
# id: zap_viewer_flow
# name: ZAP viewer boundary scan
# description: Render the real viewer with Chromium, then run real ZAP spider/passive
#   and selected XSS/traversal/SQL active rules on the loopback HTML/assets endpoint;
#   require no high/medium alerts, no off-origin URLs and unchanged authored inputs.
# symbol: test_zap_viewer
# verifies: []
# environment:
#   mode: live
#   profile: local_distribution
# execution:
#   target: flow_zap
# covers:
# - subject: flow:inspect_system_context
#   types:
#   - security.zap
#   description: Actual Chromium and ZAP use the native viewer and model service; scan
#     results fail on high/medium findings rather than substituting HTTP mocks.
# @forge:end
# @forge:test_case
# id: zap_installation_flow
# name: ZAP installation surface scan
# description: Serve source-built native archives and the actual static site, complete
#   a native installer/browser journey, then use real ZAP passive and selected active
#   application scans confined to its loopback installation URL.
# symbol: test_zap_installation_surface
# verifies: []
# environment:
#   mode: live
#   profile: local_distribution
# execution:
#   target: flow_zap
# covers:
# - subject: flow:install_open_source_forge
#   types:
#   - security.zap
#   description: The actual website/native/client participants are exercised before scanning
#     the installation surface; unexpected high/medium findings fail. Only the documented
#     static-host framing limitation is accepted.
# @forge:end
