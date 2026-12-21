"""External agents execute real native scripts without the retired Forge runner protocol."""

import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def run_script(
    script: Path, *args: str, cwd: Path, **kwargs: str
) -> subprocess.CompletedProcess[str]:
    """Run a script from an unrelated working directory without runner input/output variables."""
    env = {
        key: value for key, value in os.environ.items() if not key.startswith("FORGE_")
    }
    env.update(FORGE_PYTHON=sys.executable, **kwargs)
    return subprocess.run(
        ["bash", str(script), *args],
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        timeout=45,
        check=False,
    )


@pytest.fixture
def native_project(tmp_path: Path) -> Path:
    """Copy the actual wrappers and native check dispatcher into an isolated project with spaces."""
    project = tmp_path / "native project"
    shutil.copytree(ROOT / ".forge/scripts", project / ".forge/scripts")
    (project / "scripts").mkdir()
    shutil.copy2(
        ROOT / "scripts/run_product_check.py", project / "scripts/run_product_check.py"
    )
    inventory = {
        "version": 1,
        "checks": {
            "pass": {
                "command": [
                    sys.executable,
                    "-c",
                    "from pathlib import Path; Path('ran.txt').write_text('native')",
                ]
            },
            "fail": {"command": [sys.executable, "-c", "raise SystemExit(7)"]},
            "missing-tool": {"command": ["forge-intentionally-missing-native-tool"]},
        },
    }
    (project / ".forge/checks.yaml").write_text(json.dumps(inventory))
    return project


# @forge:test_case
# description: Execute the real shell wrapper and native checks in an isolated repository,
#   without runner environment variables, proving CWD, exit status and list-only behavior.
# id: canonical_native_test_script
# name: Canonical native test script
# symbol: test_native_test_entrypoint_is_relocatable_and_uses_one_inventory
# verifies:
# - criterion: criterion:canonical_direct_test
#   description: The wrapper delegates to the authoritative inventory and exposes
#     failures directly.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:canonical_test_local
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:run_native_product_checks
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:canonical_direct_test
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_native_test_entrypoint_is_relocatable_and_uses_one_inventory(
    native_project: Path, tmp_path: Path
) -> None:
    script = native_project / ".forge/scripts/test/local.sh"
    listing = run_script(script, "--list", cwd=tmp_path)
    assert listing.returncode == 0, listing.stderr
    assert set(json.loads(listing.stdout)["checks"]) == {"pass", "fail", "missing-tool"}
    assert not (native_project / "ran.txt").exists()
    unknown = run_script(script, "pass", "not-a-check", cwd=tmp_path)
    assert unknown.returncode == 2
    assert not (native_project / "ran.txt").exists()
    success = run_script(script, "pass", cwd=tmp_path)
    assert success.returncode == 0, success.stderr
    assert (native_project / "ran.txt").read_text() == "native"
    assert run_script(script, "fail", cwd=tmp_path).returncode == 1
    missing = run_script(script, "missing-tool", cwd=tmp_path)
    assert missing.returncode == 1 and "Traceback" not in missing.stderr
    assert not (native_project / ".forge/local").exists()


# @forge:test_case
# description: Start the real loopback viewer through the canonical deployment script
#   and read its model without runner state, hosted services or deployment-result
#   ingestion.
# id: canonical_local_start_script
# name: Canonical local viewer startup
# symbol: test_deployment_entrypoint_starts_only_the_local_viewer
# verifies:
# - criterion: criterion:canonical_direct_local_start
#   description: An external caller gets the local URL/PID and a real read-only model
#     endpoint.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: criterion:canonical_direct_local_start
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_deploy_local
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_deployment_entrypoint_starts_only_the_local_viewer(
    native_project: Path, tmp_path: Path
) -> None:
    from forge_cli.project import initialize

    initialize(native_project, ["codex"])
    script = native_project / ".forge/scripts/deploy/local.sh"
    assert run_script(script, "--help", cwd=tmp_path).returncode == 0
    unsupported = run_script(script, "--project", str(tmp_path), cwd=tmp_path)
    assert unsupported.returncode == 2 and "checkout is fixed" in unsupported.stderr
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    launched = run_script(script, "--port", str(port), cwd=tmp_path)
    assert launched.returncode == 0, launched.stdout + launched.stderr
    info = json.loads(launched.stdout)
    pid = info["pid"]
    assert info["started"]
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/health", timeout=10
        ) as response:
            health = json.load(response)
        assert health["pid"] == pid and health["mode"] == "read-only"
        reused = run_script(script, "--port", str(port), cwd=tmp_path)
        assert reused.returncode == 0
        assert not json.loads(reused.stdout)["started"]
        assert json.loads(reused.stdout)["pid"] == pid
        # An external factory may clone the same model identity into another worktree.
        other = tmp_path / "other checkout"
        shutil.copytree(
            native_project / ".forge",
            other / ".forge",
            ignore=shutil.ignore_patterns("local"),
        )
        wrong_checkout = run_script(
            other / ".forge/scripts/deploy/local.sh", "--port", str(port), cwd=tmp_path
        )
        assert wrong_checkout.returncode != 0
        assert "checkout" in wrong_checkout.stdout
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/forge-model.json", timeout=30
        ) as response:
            snapshot = json.load(response)
        assert snapshot["model"]["system"]["id"] == "project"
        assert "test_evidence" not in snapshot and "deployment_evidence" not in snapshot
        assert not (native_project / ".forge/local/runs").exists()
        assert not (native_project / ".forge/local/runs.sqlite3").exists()
    finally:
        os.kill(pid, signal.SIGTERM)
        for _ in range(50):
            try:
                urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/api/health", timeout=0.2
                ).close()
            except OSError:
                break
            time.sleep(0.1)


@pytest.mark.parametrize(
    "name,check",
    [
        ("context", "context-e2e"),
        ("install", "customer-install-e2e"),
        ("model_unit", "model-unit"),
        ("cli_unit", "cli-unit"),
        ("repository_unit", "repository-unit"),
        ("dashboard_unit", "dashboard-unit"),
        ("marketing_unit", "marketing-unit"),
        ("local_system", "local-system"),
        ("viewer_system", "viewer-system"),
        ("package_system", "package-system"),
        ("static_system", "static-system"),
        ("model_package_system", "model-package-system"),
        ("viewer_load", "viewer-load"),
        ("release_system", "release-system"),
    ],
)
def test_named_aliases_select_only_their_documented_check(
    native_project: Path,
    tmp_path: Path,
    name: str,
    check: str,
) -> None:
    """Aliases have useful help, inspect without execution and reject accidental extra check IDs."""
    path = native_project / ".forge/checks.yaml"
    inventory = json.loads(path.read_text())
    inventory["checks"][check] = {
        "command": [
            sys.executable,
            "-c",
            f"from pathlib import Path; Path('{name}.txt').write_text('native')",
        ]
    }
    path.write_text(json.dumps(inventory))
    script = native_project / f".forge/scripts/test/{name}.sh"
    help_result = run_script(script, "--help", cwd=tmp_path)
    assert help_result.returncode == 0 and check in help_result.stdout
    listing = run_script(script, "--list", cwd=tmp_path)
    assert listing.returncode == 0
    assert list(json.loads(listing.stdout)["checks"]) == [check]
    assert not (native_project / f"{name}.txt").exists()
    assert run_script(script, "pass", cwd=tmp_path).returncode == 2
    assert not (native_project / "ran.txt").exists()
    result = run_script(script, cwd=tmp_path)
    assert result.returncode == 0, result.stderr
    assert (native_project / f"{name}.txt").read_text() == "native"


def test_real_preflight_and_missing_toolchain(tmp_path: Path) -> None:
    """The actual readiness harness reads a live service and exits after cleaning it up."""
    result = run_script(ROOT / ".forge/scripts/test/preflight_live.sh", cwd=tmp_path)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "real local model server" in result.stdout


def test_preflight_rejects_arguments_and_missing_tools(
    native_project: Path, tmp_path: Path
) -> None:
    """Invalid arguments and unavailable interpreters fail before any server is started."""
    script = native_project / ".forge/scripts/test/preflight_live.sh"
    assert run_script(script, "--help", cwd=tmp_path).returncode == 0
    assert run_script(script, "unexpected", cwd=tmp_path).returncode == 2
    result = run_script(script, cwd=tmp_path)
    assert result.returncode == 1 and "Missing development CLI" in result.stderr


def test_deploy_argument_contract(native_project: Path, tmp_path: Path) -> None:
    script = native_project / ".forge/scripts/deploy/local.sh"
    assert run_script(script, "--help", cwd=tmp_path).returncode == 0
    rejected = run_script(script, "--project", str(tmp_path), cwd=tmp_path)
    assert rejected.returncode == 2
    assert "checkout is fixed" in rejected.stderr


def test_native_default_selection_avoids_duplicate_aliases(
    native_project: Path, tmp_path: Path
) -> None:
    path = native_project / ".forge/checks.yaml"
    inventory = json.loads(path.read_text())
    for name, check in inventory["checks"].items():
        check["default"] = name == "pass"
    path.write_text(json.dumps(inventory))
    script = native_project / ".forge/scripts/test/local.sh"
    assert run_script(script, cwd=tmp_path).returncode == 0
    assert (native_project / "ran.txt").read_text() == "native"
    assert run_script(script, "fail", cwd=tmp_path).returncode == 1


# @forge:test_case
# id: coverage_tests_test_canonical_scripts_test_named_aliases_selec_33aecab6
# name: test_canonical_scripts.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:canonical_test_context
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_install
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_model_unit
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_cli_unit
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_repository_unit
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_dashboard_unit
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_marketing_unit
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_local_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_viewer_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_package_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_static_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:canonical_test_model_package_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: The parameterized test runs the relocated model-package alias with
#     valid, list-only and rejected arguments.
# - subject: code:canonical_test_viewer_load
#   types:
#   - unit.happy
#   - unit.negative
#   description: The parameterized alias test checks relocated execution, list-only
#     behavior and argument rejection for the load target.
# - subject: code:canonical_test_release_system
#   types:
#   - unit.happy
#   - unit.negative
#   description: Run the relocated public-origin alias with correct, inspection-only
#     and invalid arguments.
# symbol: test_named_aliases_select_only_their_documented_check
# @forge:end
# @forge:test_case
# id: coverage_tests_test_canonical_scripts_test_preflight_rejects_a_f0b737d9
# name: test_canonical_scripts.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:live_verification_preflight
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_preflight_rejects_arguments_and_missing_tools
# @forge:end
# @forge:test_case
# id: coverage_tests_test_canonical_scripts_test_real_preflight_and_0071528d
# name: test_canonical_scripts.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: code:live_verification_preflight
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_real_preflight_and_missing_toolchain
# @forge:end


# @forge:test_case
# id: coverage_tests_test_canonical_scripts_test_deploy_argument_contract
# name: test_canonical_scripts.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:canonical_deploy_local
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_deploy_argument_contract
# @forge:end

@pytest.mark.parametrize(
    "target",
    [
        "flow_system",
        "flow_browser",
        "flow_compile_performance",
        "flow_viewer_performance",
        "flow_install_performance",
        "flow_zap",
    ],
)
def test_focused_verification_aliases(native_project: Path, tmp_path: Path, target: str) -> None:
    """Focused aliases select one native check, preserve failure and reject arbitrary args."""
    inventory = native_project / ".forge/checks.yaml"
    data = json.loads(inventory.read_text())
    key = target.replace("_", "-")
    data["checks"][key] = {
        "command": [sys.executable, "-c", "from pathlib import Path; Path('selected.keep').write_text('native')"]
    }
    inventory.write_text(json.dumps(data))
    script = native_project / f".forge/scripts/test/{target}.sh"
    listing = run_script(script, "--list", cwd=tmp_path)
    assert listing.returncode == 0, listing.stderr
    assert list(json.loads(listing.stdout)["checks"]) == [key]
    assert run_script(script, "--help", cwd=tmp_path).returncode == 0
    rejected = run_script(script, "--arbitrary-shell-argument", cwd=tmp_path)
    assert rejected.returncode == 2
    assert "Use --help or --list" in rejected.stderr
    marker = native_project / "selected.keep"
    assert not marker.exists()
    executed = run_script(script, cwd=tmp_path)
    assert executed.returncode == 0, executed.stderr
    assert marker.read_text() == "native"
    data["checks"][key]["command"] = [sys.executable, "-c", "raise SystemExit(7)"]
    inventory.write_text(json.dumps(data))
    assert run_script(script, cwd=tmp_path).returncode == 1


# @forge:test_case
# id: focused_flow_verification_aliases
# name: Focused flow verification alias boundaries
# description: Run canonical aliases in an isolated project; list/help never execute work,
#   default invocation executes exactly the selected check, native failures propagate and
#   undeclared arguments fail before native work executes.
# symbol: test_focused_verification_aliases
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:canonical_test_flow_system
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# - subject: code:canonical_test_flow_browser
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# - subject: code:canonical_test_flow_compile_performance
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# - subject: code:canonical_test_flow_viewer_performance
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# - subject: code:canonical_test_flow_install_performance
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# - subject: code:canonical_test_flow_zap
#   types: [unit.happy, unit.negative]
#   description: Check list/help, native execution and failure forwarding, and argument rejection.
# @forge:end
