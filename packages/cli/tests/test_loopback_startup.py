"""The real loopback viewer must start even when hostname resolution is unavailable."""

import json
import selectors
import socket
import subprocess
import sys
import urllib.request
from http.server import BaseHTTPRequestHandler
from pathlib import Path

import pytest

from forge_cli import dashboard
from forge_cli.project import initialize


def test_real_viewer_starts_without_reverse_dns(tmp_path: Path) -> None:
    """Run the actual server with a resolver that rejects any reverse-DNS request."""
    initialize(tmp_path, ["codex"])
    code = """import runpy, socket, sys

def unavailable(*args, **kwargs):
    raise AssertionError("A loopback-only viewer must not call reverse DNS")

socket.getfqdn = unavailable
sys.argv = ["forge_cli.dashboard", sys.argv[1], "0", "--watch-parent"]
runpy.run_module("forge_cli.dashboard", run_name="__main__")
"""
    process = subprocess.Popen(
        [sys.executable, "-c", code, str(tmp_path)],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        assert process.stdout
        with selectors.DefaultSelector() as selector:
            selector.register(process.stdout, selectors.EVENT_READ)
            assert selector.select(15), "Viewer did not announce readiness"
        line = process.stdout.readline()
        if not line:
            _, error = process.communicate(timeout=5)
            pytest.fail(error)
        port = json.loads(line)["port"]
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=5) as response:
            assert json.load(response)["service"] == "forge-model-viewer"
    finally:
        if process.poll() is None:
            process.terminate()
        process.communicate(timeout=10)


def test_loopback_bind_preserves_port_conflicts() -> None:
    """Avoiding DNS never bypasses the OS rejection of an already occupied port."""
    with socket.socket() as occupied:
        occupied.bind(("127.0.0.1", 0))
        occupied.listen()
        with pytest.raises(OSError):
            dashboard._LoopbackHTTPServer(occupied.getsockname(), BaseHTTPRequestHandler)


# @forge:test_case
# id: viewer_loopback_binding_boundaries
# name: Viewer loopback startup boundaries
# description: Start the actual viewer with an explicitly failing reverse-DNS substitute,
#   require real health HTTP readiness and retain OS rejection of an occupied port.
# locator: file
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:bind_loopback_viewer
#   types: [unit.happy, unit.negative]
#   description: DNS-independent startup succeeds; an occupied socket remains an error.
# @forge:end
