"""Public CLI acceptance covering named scripts and durable execution."""

import json
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

import pytest
from conftest import SUCCESS, script, settings

from forge_cli.main import main
from forge_cli.store import Store


def invoke(root: Path, capsys: pytest.CaptureFixture[str], *args: str) -> tuple[int, object]:
    """Invoke the actual parser and decode its public JSON response."""
    code = main(["--project", str(root), "--json", *args])
    captured = capsys.readouterr()
    return code, json.loads(captured.out)


# @forge:test_case
# id: cli_named_selection
# name: test_named_custom_and_single_script
# description: Checks filesystem-driven custom and single-script execution.
# symbol: test_named_custom_and_single_script
# verifies:
# - criterion: criterion:named_script_selection
#   description: Checks filesystem-driven custom and single-script execution.
# - criterion: criterion:flow_execute_project_operation_30_behavior
#   description: Actual CLI script execution resolves named scripts and persists
#     successful execution results.
# @forge:end
def test_named_custom_and_single_script(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "check_authentication/dev.sh", SUCCESS)
    script(root, "cleanup.sh", SUCCESS)
    code, result = invoke(root, capsys, "run", "check_authentication", "--dev")
    assert code == 0 and result["script"] == ".forge/scripts/check_authentication/dev.sh"
    assert result["state"] == "succeeded"
    code, result = invoke(root, capsys, "run", "cleanup")
    assert code == 0 and result["state"] == "succeeded"
    persisted = Store(root).get(result["id"])
    assert persisted["state"] == "succeeded"
    assert persisted["script"] == ".forge/scripts/cleanup.sh"
    assert len(Store(root).list()) == 2


def test_selection_is_explicit(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "test/dev.sh", SUCCESS)
    script(root, "test/staging.sh", SUCCESS)
    code, result = invoke(root, capsys, "test")
    assert code == 0 and set(result["scripts"]) == {"dev", "staging"}
    for args in [
        ("test", "--dev", "--staging"),
        ("test", "--unknown"),
        ("test", "--dev", "--time", "1s"),
    ]:
        code, result = invoke(root, capsys, *args)
        assert code == 2
    assert Store(root).list() == []


def test_run_list_and_reserved_and_ambiguous_names(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    script(root, "health/dev.sh", SUCCESS)
    code, result = invoke(root, capsys, "run", "--list")
    assert code == 0 and result["scripts"]["health"].endswith("/")
    script(root, "health.sh", SUCCESS)
    assert invoke(root, capsys, "run", "--list")[0] == 2
    (root / ".forge/scripts/health.sh").unlink()
    script(root, "test/help.sh", SUCCESS)
    assert invoke(root, capsys, "test", "--list")[0] == 2


def test_symlink_and_traversal_rejected(
    root: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    outside = tmp_path / "outside.sh"
    outside.write_text(SUCCESS)
    (root / ".forge/scripts/link.sh").symlink_to(outside)
    assert invoke(root, capsys, "run", "link")[0] == 2
    assert invoke(root, capsys, "run", "../outside")[0] == 2


def test_dry_run_and_literal_arguments(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "echo.sh", 'printf "%s" "$1" > argument.txt\n' + SUCCESS)
    code, result = invoke(root, capsys, "run", "echo", "--dry-run")
    assert code == 0 and result["dry_run"] and not (root / "argument.txt").exists()
    payload = "$(touch HACKED); `touch ALSO_HACKED`"
    assert invoke(root, capsys, "run", "echo", "--", payload)[0] == 0
    assert (root / "argument.txt").read_text() == payload
    assert not (root / "HACKED").exists()


# @forge:test_case
# id: cli_request_identity
# name: test_duplicate_request_and_conflicting_inputs
# description: Proves identical requests execute once and changed inputs conflict.
# symbol: test_duplicate_request_and_conflicting_inputs
# verifies:
# - criterion: criterion:duplicate_run_prevention
#   description: Proves identical requests execute once and changed inputs conflict.
# @forge:end
def test_duplicate_request_and_conflicting_inputs(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    script(root, "counter.sh", "echo x >> count.txt\n" + SUCCESS)
    first = invoke(root, capsys, "run", "counter", "--request-id", "same")[1]
    second = invoke(root, capsys, "run", "counter", "--request-id", "same")[1]
    assert first["id"] == second["id"]
    assert (root / "count.txt").read_text() == "x\n"
    assert invoke(root, capsys, "run", "counter", "--request-id", "same", "--input", "x=2")[0] == 2


def test_timeout_and_failed_script(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "slow.sh", "sleep 10\n" + SUCCESS)
    code, result = invoke(root, capsys, "run", "slow", "--timeout", "0.1s")
    assert code == 124 and result["state"] == "timed-out"
    script(root, "fail.sh", "exit 7\n")
    code, result = invoke(root, capsys, "run", "fail")
    assert code == 1 and result["process_exit"] == 7


# @forge:test_case
# id: cli_evidence_gate
# name: test_missing_and_mismatched_evidence
# description: Rejects missing, mismatched and empty test evidence.
# symbol: test_missing_and_mismatched_evidence
# verifies:
# - criterion: criterion:execution_truth
#   description: Rejects missing, mismatched and empty test evidence.
# - criterion: criterion:flow_execute_project_operation_31_behavior
#   description: The runner rejects missing and mismatched evidence instead of trusting a successful
#     process exit.
# @forge:end
def test_missing_and_mismatched_evidence(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "empty.sh", "true\n")
    assert invoke(root, capsys, "run", "empty")[0] == 0
    script(root, "wrong.sh", SUCCESS.replace("'run_id': run['id']", "'run_id': 'wrong'"))
    assert invoke(root, capsys, "run", "wrong")[0] == 1
    script(root, "test/dev.sh", SUCCESS)
    assert invoke(root, capsys, "test", "--dev")[0] == 1


def test_test_evidence_and_criteria(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    body = SUCCESS.replace(
        "Path(os.environ['FORGE_RESULT'])",
        """result['tests'] = [{'id': 'auth', 'status': 'passed', 'criteria': ['criterion:auth']}]
result['artifacts'] = ['report.xml']
Path(os.environ['FORGE_OUTPUT_DIR'], 'report.xml').write_text('<testsuite/>')
Path(os.environ['FORGE_RESULT'])""",
    )
    script(root, "test/dev.sh", body)
    settings(root, {"test/dev": {"required_criteria": ["criterion:auth"]}})
    assert invoke(root, capsys, "test", "--dev")[0] == 0
    script(root, "test/dev.sh", body.replace("'passed'", "'skipped'"))
    assert invoke(root, capsys, "test", "--dev")[0] == 1


def test_deploy_target_and_observed_identity(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    body = SUCCESS.replace(
        "Path(os.environ['FORGE_RESULT'])",
        "result['deployment'] = {'id': 'deploy-123', 'health': 'healthy'}\n"
        "Path(os.environ['FORGE_RESULT'])",
    )
    script(root, "deploy/staging.sh", body)
    assert invoke(root, capsys, "deploy", "--staging")[0] == 2
    settings(root, {"deploy/staging": {"environment": "staging", "require_healthy": True}})
    code, result = invoke(root, capsys, "deploy", "--staging")
    assert code == 0 and result["environment"] == "staging"
    assert invoke(root, capsys, "deploy", "--staging", "--env", "production")[0] == 2
    settings(root, {"deploy/staging": {"environment": "production"}})
    assert invoke(root, capsys, "deploy", "--staging")[0] == 0


# @forge:test_case
# id: cli_cancel_lock
# name: test_detached_cancel
# description: Checks detached cancellation without restricting unrelated runs.
# symbol: test_detached_cancel
# verifies:
# - criterion: criterion:cancellation_and_uncertainty
#   description: Checks detached cancellation without restricting unrelated runs.
# @forge:end
def test_detached_cancel(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "slow.sh", "sleep 20\n" + SUCCESS)
    code, result = invoke(root, capsys, "run", "slow", "--detach")
    assert code == 0 and result["state"] == "queued"
    run_id = result["id"]
    script(root, "independent.sh", "true\n")
    assert invoke(root, capsys, "run", "independent")[0] == 0
    invoke(root, capsys, "runs", "cancel", run_id)
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        run = Store(root).get(run_id)
        if run["state"] == "cancelled":
            break
        time.sleep(0.05)
    assert run["state"] == "cancelled"


# @forge:test_case
# id: cli_initialize_preservation
# name: test_init_preservation_and_export
# description: Repeats initialization without altering project identity and validates exports.
# symbol: test_init_preservation_and_export
# verifies:
# - criterion: criterion:init_preservation
#   description: Repeats initialization without altering project identity and validates exports.
# @forge:end
def test_init_preservation_and_export(
    root: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli import services

    def unexpected_registration(*args: object, **kwargs: object) -> None:
        raise AssertionError("Local initialization must not register a remote project")

    monkeypatch.setattr(services, "api", unexpected_registration)
    original = (root / ".forge/settings.json").read_text()
    code, result = invoke(root, capsys, "init")
    assert code == 0 and not result["created"]
    assert (root / ".forge/settings.json").read_text() == original
    code, result = invoke(root, capsys, "model", "export")
    assert code == 0 and result["snapshot"]["model"]["project"]["system"] == "system:project"
    code, result = invoke(root, capsys, "doctor")
    assert code == 0 and result["ok"]
    assert invoke(root, capsys, "agent", "context", "--scope", "system:project")[0] == 0


def test_init_defaults_to_local_on_new_repository(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli import services

    def unexpected_registration(*args: object, **kwargs: object) -> None:
        raise AssertionError("Local initialization must not register a remote project")

    monkeypatch.setattr(services, "api", unexpected_registration)
    code, result = invoke(tmp_path, capsys, "init")
    assert code == 0
    assert ".forge/settings.json" in result["created"]
    settings = json.loads((tmp_path / ".forge/settings.json").read_text())
    assert settings.get("localId") and "projectId" not in settings


def test_skill_conflict_and_diagnostics(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    skill = root / ".agents/skills/forge-setup/SKILL.md"
    skill.write_text("local edits")
    code, result = invoke(root, capsys, "update", "skills")
    assert code == 1 and result["conflicts"] and skill.read_text() == "local edits"
    output = root / "support.json"
    assert invoke(root, capsys, "diagnostics", "--output", str(output))[0] == 0
    assert "local edits" not in output.read_text()
    assert oct(output.stat().st_mode & 0o777) == "0o600"


def test_real_entrypoint_and_completion(root: Path) -> None:
    result = subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), "status", "--json"],
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0 and json.loads(result.stdout)["project"]
    result = subprocess.run(
        [sys.executable, "-m", "forge_cli", "completion", "bash"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "complete -F" in result.stdout
    assert "FORGE_AUTOMATION_TOKEN" not in result.stdout


def test_json_output_preserves_syntax_when_redacting(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    script(root, "fail.sh", "echo 'token=do-not-show'\nexit 1\n")
    _, run = invoke(root, capsys, "run", "fail")
    _, output = invoke(root, capsys, "runs", "inspect", run["id"], "--logs")
    assert "do-not-show" not in output["logs_tail"]
    assert "[REDACTED]" in output["logs_tail"]


def test_structured_inputs_and_manifest_validation(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    script(root, "health/dev.sh", SUCCESS)
    settings(
        root, {"health/dev": {"inputs": {"region": {"required": True, "enum": ["east", "west"]}}}}
    )
    assert invoke(root, capsys, "run", "health", "--dev")[0] == 2
    assert invoke(root, capsys, "run", "health", "--dev", "--input", "region=north")[0] == 2
    assert invoke(root, capsys, "run", "health", "--dev", "--input", "region=east")[0] == 0
    settings(root, {"health/dev": {"mutating": "false"}})
    assert invoke(root, capsys, "run", "health", "--dev")[0] == 2


def test_native_reports_override_claimed_success(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    body = SUCCESS.replace(
        "Path(os.environ['FORGE_RESULT'])",
        """result['reports'] = [{'format': 'junit', 'path': 'report.xml'}]
report = '<testsuite><testcase name="broken"><failure/></testcase></testsuite>'
Path(os.environ['FORGE_OUTPUT_DIR'], 'report.xml').write_text(report)
result['tests'] = [{'id': 'fake', 'status': 'passed'}]
Path(os.environ['FORGE_RESULT'])""",
    )
    script(root, "test/dev.sh", body)
    assert invoke(root, capsys, "test", "--dev")[0] == 1


def test_output_export_never_overwrites(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    output = root / "export.json"
    output.write_text("customer file")
    assert invoke(root, capsys, "model", "export", "--output", str(output))[0] == 2
    assert output.read_text() == "customer file"


def test_initializer_dry_run_has_no_writes(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    root = tmp_path / "new"
    assert invoke(root, capsys, "init", "--dry-run")[0] == 0
    assert not root.exists()


def test_wait_returns_terminal_failure(root: Path, capsys: pytest.CaptureFixture[str]) -> None:
    script(root, "fail.sh", "sleep 0.1\nexit 6\n")
    _, run = invoke(root, capsys, "run", "fail", "--detach")
    code, result = invoke(root, capsys, "runs", "inspect", run["id"], "--wait")
    assert code == 1 and result["process_exit"] == 6


def test_timeout_kills_term_resistant_descendant(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    script(root, "tree.sh", "(trap '' TERM; sleep 30) &\necho $! > .forge/local/child.pid\nwait\n")
    # Allow the shell to start on a loaded developer machine; the child still
    # sleeps far longer than the deadline and ignores TERM.
    assert invoke(root, capsys, "run", "tree", "--timeout", "2s")[0] == 124
    pid = (root / ".forge/local/child.pid").read_text().strip()
    state = subprocess.run(
        ["ps", "-p", pid, "-o", "stat="], text=True, capture_output=True, check=False
    ).stdout.strip()
    assert not state or state.startswith("Z")


def test_plain_script_needs_no_result_envelope(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """Generic scripts retain real exit/log output without claiming test evidence."""
    script(root, "plain.sh", "echo ordinary-output\nprintf done > completed.txt\n")
    code, result = invoke(root, capsys, "run", "plain")
    assert code == 0 and result["state"] == "succeeded"
    assert result["process_exit"] == 0
    assert (root / "completed.txt").read_text() == "done"
    assert "ordinary-output" in (Store(root).directory(result["id"]) / "output.log").read_text()
    assert not result.get("tests")
    script(root, "test/plain.sh", "true\n")
    code, result = invoke(root, capsys, "test", "--plain")
    assert code == 0 and result["state"] == "succeeded"
    assert not result.get("result", {}).get("tests")


def test_only_test_runs_fingerprint_working_tree(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """Ordinary operations are cheap; tests distinguish edits within one dirty checkout."""
    subprocess.run(["git", "init", str(root)], check=True, capture_output=True)
    tracked = root / "application.py"
    tracked.write_text("value = 1\n")
    subprocess.run(["git", "-C", str(root), "add", "application.py"], check=True)
    subprocess.run(
        [
            "git",
            "-C",
            str(root),
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.com",
            "commit",
            "-m",
            "fixture",
        ],
        check=True,
        capture_output=True,
    )
    script(root, "plain.sh", "true\n")
    script(root, "test/dev.sh", "true\n")
    _, ordinary = invoke(root, capsys, "run", "plain", "--dry-run")
    _, first = invoke(root, capsys, "test", "--dev", "--dry-run")
    tracked.write_text("value = 2\n")
    _, second = invoke(root, capsys, "test", "--dev", "--dry-run")
    assert ordinary["source"]["working_tree_digest"] is None
    assert first["source"]["actual_sha"] == second["source"]["actual_sha"]
    assert first["source"]["working_tree_digest"]
    assert first["source"]["working_tree_digest"] != second["source"]["working_tree_digest"]


def test_inspect_marks_unowned_running_script_unknown(root: Path) -> None:
    """A crashed supervisor must not leave dashboard execution running forever."""
    from forge_cli.execution import inspect

    store = Store(root)
    store.reserve(
        {"id": "abandoned", "operation": "cleanup", "state": "running"},
        "abandoned",
        "same",
    )
    result = inspect(root, "abandoned")
    assert result["state"] == "unknown"
    assert Store(root).get("abandoned")["state"] == "unknown"


def test_inspect_preserves_owned_running_script(root: Path) -> None:
    """An active supervisor's lock prevents falsely declaring interruption."""
    import fcntl

    from forge_cli.execution import inspect

    store = Store(root)
    store.reserve({"id": "active", "operation": "cleanup", "state": "running"}, "active", "same")
    with (store.directory("active") / "worker.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert inspect(root, "active")["state"] == "running"


def test_detached_launch_failure_is_terminal(
    root: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    """An unavailable worker executable must not leave an unstartable queued run."""
    original_popen = subprocess.Popen

    def unavailable_worker(command: list[str], *args: Any, **kwargs: Any) -> subprocess.Popen:
        if command[:3] == [sys.executable, "-m", "forge_cli.worker"]:
            raise OSError("Worker launch unavailable")
        return original_popen(command, *args, **kwargs)

    script(root, "plain.sh", "touch EXECUTED\n")
    monkeypatch.setattr(subprocess, "Popen", unavailable_worker)
    code, result = invoke(root, capsys, "run", "plain", "--detach")
    assert code == 1 and result["state"] == "failed"
    assert Store(root).get(result["id"])["state"] == "failed"
    assert not (root / "EXECUTED").exists()
