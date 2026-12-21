"""Owned local services and immutable data for connected flow acceptance."""

from __future__ import annotations

import json
import selectors
import shutil
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from forge_cli.project import initialize

ROOT = Path(__file__).resolve().parents[1]


def example_project(destination: Path) -> Path:
    """Copy the maintained example as an isolated compilation target."""
    shutil.copytree(
        ROOT / "examples/forge_workspace",
        destination,
        ignore=shutil.ignore_patterns("local", "__pycache__"),
    )
    return destination


def seeded_project(destination: Path, count: int = 120) -> Path:
    """Create actual model files for a bounded, representative read workload."""
    destination.mkdir(parents=True, exist_ok=True)
    initialize(destination, ["codex"])
    system = destination / ".forge/system.yaml"
    system.write_text(
        system.read_text().replace(
            f"name: {destination.name}", "name: Connected Forge verification"
        )
    )
    for index in range(count):
        (destination / f".forge/containers/service_{index}.yaml").write_text(
            json.dumps(
                {
                    "schema_version": "1.0.0",
                    "container": {
                        "id": f"service_{index}",
                        "name": f"Service {index}",
                        "system": "system:project",
                        "kind": "application",
                        "responsibilities": ["Bounded flow acceptance data"],
                        "source_roots": [],
                        "verification": {"required": []},
                    },
                }
            )
        )
    return destination


def authored_bytes(root: Path) -> dict[Path, bytes]:
    """Capture authored inputs, excluding generated local outputs."""
    return {
        p: p.read_bytes()
        for p in (root / ".forge").rglob("*")
        if p.is_file() and "local" not in p.relative_to(root / ".forge").parts
    }


def run_model(root: Path, write: bool = False) -> subprocess.CompletedProcess[str]:
    """Use a real CLI process; a missing dependency or timeout fails acceptance."""
    return subprocess.run(
        [sys.executable, "-m", "forge_model", str(root), *(["--write"] if write else [])],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


@contextmanager
def service(command: list[str], timeout: float = 30) -> Iterator[dict[str, object]]:
    """Own a real service through its readiness line and bounded shutdown."""
    process = subprocess.Popen(
        command,
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        assert process.stdout
        with selectors.DefaultSelector() as selector:
            selector.register(process.stdout, selectors.EVENT_READ)
            assert selector.select(timeout), f"Service did not become ready: {command}"
        line = process.stdout.readline()
        assert line, f"Service exited before readiness: {command}"
        yield json.loads(line)
    finally:
        if process.poll() is None:
            process.terminate()
        try:
            process.communicate(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.communicate(timeout=5)


@contextmanager
def viewer(root: Path) -> Iterator[str]:
    """Serve actual model files and built viewer assets over loopback."""
    with service(
        [sys.executable, "-m", "forge_cli.dashboard", str(root), "0", "--parent-stdin"]
    ) as ready:
        yield f"http://127.0.0.1:{ready['port']}"


def assert_latency(timings: list[float], limit_ms: float, minimum: int) -> None:
    """Check real sample count and numeric p95 rather than elapsed-time labels."""
    ordered = sorted(timings)
    assert len(ordered) >= minimum, {"samples": len(ordered), "minimum": minimum}
    p95 = ordered[min(len(ordered) - 1, int(len(ordered) * 0.95))]
    assert p95 <= limit_ms, {"samples": len(ordered), "p95_ms": p95, "limit_ms": limit_ms}
    print(json.dumps({"samples": len(ordered), "p95_ms": round(p95, 2), "limit_ms": limit_ms}))


def native_release(destination: Path) -> Path:
    """Build the actual platform archive once for a connected test session."""
    import os

    supplied = os.environ.get("FORGE_CUSTOMER_RELEASE_DIR")
    if supplied:
        release = Path(supplied).resolve()
        assert list(release.glob("*.txt")) and list(release.glob("*.tar.gz"))
        return release
    for command in (
        ["make", "cli-build", "marketing-build"],
        [sys.executable, "scripts/build_customer_release.py", "--output", str(destination)],
    ):
        result = subprocess.run(
            command,
            cwd=ROOT,
            capture_output=True,
            text=True,
            env={**os.environ, "FORGE_SITE_BASE": "/forge/"},
            timeout=300,
            check=False,
        )
        assert result.returncode == 0, result.stdout[-4000:] + result.stderr[-4000:]
    return destination


@contextmanager
def distribution(release: Path) -> Iterator[str]:
    """Serve the real static site, installer and built native archives with real redirects."""
    with service(
        [
            str(ROOT / "apps/marketing/node_modules/.bin/tsx"),
            str(ROOT / "apps/marketing/e2e/fixtures/distribution-server.ts"),
            str(release),
        ]
    ) as ready:
        yield str(ready["origin"])


def install_journey(origin: str, destination: Path) -> float:
    """Run an entire website-to-native-viewer journey in one disposable customer home."""
    import os
    import signal
    import socket
    import urllib.request

    started = time.monotonic()
    home = destination / "home"
    home.mkdir(parents=True)
    tools = destination / "system-tools"
    tools.mkdir()
    for name in (
        "bash",
        "sh",
        "curl",
        "tar",
        "gzip",
        "ldd",
        "uname",
        "mktemp",
        "sed",
        "grep",
        "wc",
        "tr",
        "rm",
        "mkdir",
        "shasum",
        "sha256sum",
        "git",
        "getconf",
    ):
        available = shutil.which(name)
        if available:
            (tools / name).symlink_to(available)
    artifacts = destination / "browser"
    artifacts.mkdir()
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("FORGE_", "PYTHON", "UV_", "GIT_"))
    }
    env.update(
        HOME=str(home),
        PATH=str(tools),
        FORGE_HOME=str(home / "user-state"),
        SHELL="/bin/bash",
        GIT_CONFIG_GLOBAL="/dev/null",
        GIT_CONFIG_NOSYSTEM="1",
    )

    def command(args: list[str], customer: bool = True) -> str:
        result = subprocess.run(
            args,
            cwd=ROOT / "apps/marketing",
            env=env if customer else None,
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        assert result.returncode == 0, result.stdout[-3000:] + result.stderr[-3000:]
        return result.stdout

    command(
        [
            "node",
            "e2e/customer-install-driver.mjs",
            "website",
            origin + "/forge/get-started/",
            str(artifacts),
        ],
        False,
    )
    command(["bash", "-c", (artifacts / "copied-install-command.txt").read_text()])
    forge = str(home / ".local/bin/forge")
    project = home / "project"
    project.mkdir()
    command([forge, "--project", str(project), "init"])
    keep = project / ".forge/customer.keep"
    keep.write_text("preserve the customer project")
    before = authored_bytes(project)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    launched = json.loads(
        command(
            [
                forge,
                "--project",
                str(project),
                "launch",
                "--port",
                str(port),
                "--no-browser",
                "--json",
            ]
        )
    )
    try:
        command(
            [
                "node",
                "e2e/customer-install-driver.mjs",
                "dashboard",
                f"http://127.0.0.1:{port}",
                str(artifacts),
            ],
            False,
        )
        assert authored_bytes(project) == before
    finally:
        os.kill(launched["pid"], signal.SIGTERM)
        for _ in range(100):
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.1).close()
            except OSError:
                break
            time.sleep(0.05)
    command([forge, "uninstall", "--json"])
    assert authored_bytes(project) == before
    assert keep.read_text() == "preserve the customer project"
    return (time.monotonic() - started) * 1000
