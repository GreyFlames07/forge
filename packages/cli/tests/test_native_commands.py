"""Unified CLI commands transparently hand off to project-owned scripts."""

import json
import os
import shlex
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
import yaml

from forge_cli.project import initialize


def invoke(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    """Run the real CLI with no retired runner environment variables."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("FORGE_")}
    return subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), *args],
        cwd=root.parent,
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )


@pytest.fixture
def native_root(tmp_path: Path) -> Path:
    """Create an isolated model project whose scripts are owned by the test caller."""
    root = tmp_path / "project with spaces"
    initialize(root, ["codex"])
    return root


# @forge:test_case
# description: Invoke the real CLI and assert literal arguments, project CWD, native
#   output, exact failures and no runner variables or result store.
# id: unified_native_cli_handoff
# name: Unified native CLI handoff
# symbol: test_cli_streams_native_output_and_exit_status
# verifies:
# - criterion: criterion:canonical_cli_handoff
#   description: Explicit test/deploy targets hand off directly to the actual native
#     shell scripts.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: criterion:canonical_cli_handoff
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
@pytest.mark.parametrize("operation", ["test", "deploy"])
def test_cli_streams_native_output_and_exit_status(native_root: Path, operation: str) -> None:
    script = native_root / f".forge/scripts/{operation}/dev.sh"
    script.parent.mkdir(parents=True)
    script.write_text("""#!/usr/bin/env bash
set -eu
printf '%s\\n' "$PWD" "$1"
printf '%s\\n' "native stderr" >&2
[[ -z "${FORGE_INPUT:-}${FORGE_RESULT:-}${FORGE_RUN_ID:-}${FORGE_OUTPUT_DIR:-}" ]]
exit 7
""")
    literal = "space ; $(must-not-execute)"
    result = invoke(native_root, operation, "dev", "--", literal)
    assert result.returncode == 7, result.stdout + result.stderr
    assert result.stdout.splitlines() == [str(native_root.resolve()), literal]
    assert result.stderr.strip() == "native stderr"
    assert not (native_root / "must-not-execute").exists()
    assert not (native_root / ".forge/local/runs").exists()
    listing = invoke(native_root, operation, "--list", "--json")
    assert listing.returncode == 0, listing.stderr + listing.stdout
    assert json.loads(listing.stdout)["targets"][0]["target"] == "dev"


def test_cli_requires_explicit_safe_targets(native_root: Path, tmp_path: Path) -> None:
    for args in [("test",), ("deploy",), ("test", "../outside"), ("deploy", "missing")]:
        assert invoke(native_root, *args).returncode == 2
    folder = native_root / ".forge/scripts/test"
    folder.mkdir(parents=True)
    outside = tmp_path / "outside.sh"
    outside.write_text("touch should-not-run")
    (folder / "dev.sh").symlink_to(outside)
    assert invoke(native_root, "test", "dev").returncode == 2
    assert not (native_root / "should-not-run").exists()


def configure_live_target(root: Path, port: int) -> None:
    """Declare a live test and preflight probing an actual loopback HTTP service."""
    system_path = root / ".forge/system.yaml"
    system = yaml.safe_load(system_path.read_text())
    system["system"]["verification_policy"] = {
        "schema_version": "1.0.0",
        "types": {},
        "environments": {
            "beta": {
                "mode": "live",
                "dependencies": {"container:test_app": "real"},
                "preflight": "check_beta",
            }
        },
    }
    system_path.write_text(yaml.safe_dump(system))
    containers = root / ".forge/containers/test_app.yaml"
    containers.parent.mkdir(exist_ok=True)
    containers.write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "container": {
                    "id": "test_app",
                    "name": "Test application",
                    "system": "system:" + system["system"]["id"],
                    "kind": "application",
                    "responsibilities": ["Serve a real HTTP response."],
                    "source_roots": [],
                },
            }
        )
    )
    tests = root / "tests"
    tests.mkdir(exist_ok=True)
    test = {
        "id": "live_journey",
        "name": "Live journey",
        "symbol": "test_live_journey",
        "description": "Check the connected application.",
        "verifies": [],
        "environment": {"mode": "live", "profile": "beta"},
        "execution": {"target": "system"},
    }
    (tests / "test_live.py").write_text(
        "# @forge:test_case\n"
        + "".join("# " + line + "\n" for line in yaml.safe_dump(test).splitlines())
        + "# @forge:end\ndef test_live_journey():\n    pass\n"
    )
    scripts = root / ".forge/scripts/test"
    scripts.mkdir(parents=True, exist_ok=True)
    probe = (
        "import urllib.request; "
        f"r=urllib.request.urlopen('http://127.0.0.1:{port}/ready', timeout=2); "
        "assert r.read() == b'actual-service'; print('preflight connected')"
    )
    (scripts / "check_beta.sh").write_text(
        f"#!/bin/sh\n{shlex.quote(sys.executable)} -c {shlex.quote(probe)}\n"
    )
    (scripts / "system.sh").write_text(
        "#!/bin/sh\necho native-system-test\ntouch system-executed\n"
    )


# @forge:test_case
# description: Use the real CLI against a temporary HTTP service, require environment
#   selection, preserve passive reads, hand off after a successful probe and block
#   after service shutdown.
# id: live_test_preflight_handoff
# name: Live test preflight handoff
# symbol: test_live_environment_preflight_connects_and_fails_closed
# verifies:
# - criterion: criterion:verification_live_preflight
#   description: A connected service allows native handoff; unavailable infrastructure
#     blocks it.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: criterion:verification_live_preflight
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:preflight_native_environment
#   types:
#   - system.happy
#   description: The actual CLI contacts a real HTTP readiness service and blocks
#     the native test after that service stops.
# @forge:end
def test_live_environment_preflight_connects_and_fails_closed(native_root: Path) -> None:
    """Real CLI requires environment selection and probes a real service before native handoff."""

    class Handler(BaseHTTPRequestHandler):
        requests = 0

        def do_GET(self) -> None:
            Handler.requests += 1
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"actual-service")

        def log_message(self, format: str, *args: object) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        configure_live_target(native_root, server.server_port)
        assert invoke(native_root, "test", "system").returncode == 2
        assert not (native_root / "system-executed").exists()
        # A static read/list must not probe or start the native test.
        listing = invoke(native_root, "test", "--list", "--json")
        assert listing.returncode == 0
        target = next(t for t in json.loads(listing.stdout)["targets"] if t["target"] == "system")
        assert target["command"] == ["forge", "test", "--environment", "beta", "system"]
        assert Handler.requests == 0
        checked = invoke(native_root, "check", "--verification", "--json")
        assert checked.returncode == 1
        assert any(
            f["code"] == "verification_declaration_missing"
            for f in json.loads(checked.stdout)["findings"]
        )
        assert not (native_root / "system-executed").exists()
        context = invoke(native_root, "context", "--scope", "test_case:live_journey")
        assert context.returncode == 1
        assert "forge test --environment beta system" in context.stdout
        assert Handler.requests == 0
        run = invoke(native_root, "test", "--environment", "beta", "system")
        assert run.returncode == 0, run.stdout + run.stderr
        assert run.stdout.splitlines() == ["preflight connected", "native-system-test"]
        assert Handler.requests == 1
        (native_root / "system-executed").unlink()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
    failed = invoke(native_root, "test", "--environment", "beta", "system")
    assert failed.returncode != 0
    assert "native-system-test" not in failed.stdout
    assert not (native_root / "system-executed").exists()


def test_preflight_cannot_run_before_target_validation(native_root: Path) -> None:
    """A missing target cannot trigger a configured environment's script."""
    configure_live_target(native_root, 1)
    preflight = native_root / ".forge/scripts/test/check_beta.sh"
    preflight.write_text("touch preflight-executed\n")
    result = invoke(native_root, "test", "--environment", "beta", "missing")
    assert result.returncode == 2
    assert not (native_root / "preflight-executed").exists()


@pytest.mark.parametrize(
    "arguments",
    [
        ("check", "--verification"),
        ("model", "validate", "--verification"),
        ("doctor", "--verification"),
    ],
)
def test_verification_audit_is_nonzero_and_pinpoints_gaps(
    native_root: Path,
    arguments: tuple[str, ...],
) -> None:
    """All public validation front doors surface precise verification diagnostics."""
    configure_live_target(native_root, 1)
    result = invoke(native_root, *arguments, "--json")
    assert result.returncode == 1, result.stdout + result.stderr
    payload = json.loads(result.stdout)
    findings = payload.get("findings", payload.get("model", {}).get("findings", []))
    assert any(f["ref"] == "container:test_app" for f in findings)


def test_script_metadata_binds_environment_without_test_annotations(native_root: Path) -> None:
    """Aggregate targets cannot bypass the guard merely because per-test mappings use shards."""
    configure_live_target(native_root, 1)
    (native_root / "tests/test_live.py").unlink()
    container = native_root / ".forge/containers/test_app.yaml"
    value = yaml.safe_load(container.read_text())
    value["container"]["source_roots"] = [".forge/scripts"]
    container.write_text(yaml.safe_dump(value))
    script = native_root / ".forge/scripts/test/system.sh"
    component = {
        "id": "test_operations",
        "name": "Test operations",
        "description": "Own native test scripts.",
        "container": "container:test_app",
        "responsibilities": ["Run requested checks."],
    }
    code = {
        "id": "system_target",
        "name": "System target",
        "description": "A metadata-bound aggregate target.",
        "component": "component:test_operations",
        "extensions": {
            "org.forge.script": {
                "schema_version": "1.0.0",
                "operation": "test",
                "target": "system",
                "environment": "beta",
                "requires": [],
                "arguments": [],
                "effects": "Runs the native target.",
                "relates_to": ["container:test_app"],
            }
        },
    }
    blocks = "".join(
        "# @forge:"
        + kind
        + "\n"
        + "".join("# " + line + "\n" for line in yaml.safe_dump(payload).splitlines())
        + "# @forge:end\n"
        for kind, payload in [("component", component), ("code", code)]
    )
    script.write_text(blocks + "echo native-system-test\n")
    preflight = native_root / ".forge/scripts/test/check_beta.sh"
    preflight.write_text(
        "# @forge:code\n# id: readiness_fixture\n# name: Readiness fixture\n"
        "# description: An isolated readiness seam.\n"
        "# component: component:test_operations\n# @forge:end\necho isolated-readiness-seam\n"
    )
    assert invoke(native_root, "test", "system").returncode == 2
    result = invoke(native_root, "test", "--environment", "beta", "system")
    assert result.returncode == 0, result.stdout + result.stderr
    assert result.stdout.splitlines() == ["isolated-readiness-seam", "native-system-test"]


# @forge:test_case
# id: native_script_environment_binding
# name: Metadata-bound native environment guard
# description: Without per-test annotations, a modeled aggregate script still requires
#   its declared environment; an isolated native readiness seam precedes exact handoff.
# symbol: test_script_metadata_binds_environment_without_test_annotations
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:preflight_native_environment
#   types:
#   - unit.happy
#   - unit.negative
#   description: Reject absent environment selection and preserve preflight-before-handoff
#     ordering for metadata-bound targets.
# @forge:end
