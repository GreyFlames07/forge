"""Language-neutral evidence must preserve failure, identity and missing coverage."""

import json
from pathlib import Path

import pytest

from forge_cli.common import CliError
from forge_cli.evidence import validate_result


def evidence(tmp_path: Path) -> tuple[dict, Path]:
    run = {
        "id": "run1",
        "repository_id": "repo",
        "environment": "dev",
        "source": {"actual_sha": "abc", "working_tree_digest": "tree"},
        "operation": "test",
        "settings": {"case_tests": {"Auth::check": "test_case:auth"}},
    }
    (tmp_path / "native.xml").write_text(
        '<testsuite><testcase classname="Auth" name="check" time="0.2">'
        "<error/></testcase></testsuite>"
    )
    result = {
        "schema_version": "1.0.0",
        "run_id": "run1",
        "repository_id": "repo",
        "environment": "dev",
        "actual_sha": "abc",
        "working_tree_digest": "tree",
        "state": "failed",
        "reports": [{"format": "junit", "path": "native.xml"}],
    }
    (tmp_path / "result.json").write_text(json.dumps(result))
    return run, tmp_path


def test_native_error_is_normalized_and_explicitly_mapped(tmp_path: Path) -> None:
    run, directory = evidence(tmp_path)
    result = validate_result(run, directory)
    case = result["tests"][0]
    assert case["status"] == "error"
    assert case["test_case"] == "test_case:auth"
    assert case["duration_ms"] == 200
    assert case["completed_at"]
    run["settings"] = {}
    assert validate_result(run, directory)["tests"][0]["test_case"] is None


def test_duplicate_failed_results_and_success_with_errors_rejected(tmp_path: Path) -> None:
    run, directory = evidence(tmp_path)
    result = json.loads((directory / "result.json").read_text())
    result.pop("reports")
    result["tests"] = [{"id": "a", "status": "failed"}, {"id": "a", "status": "failed"}]
    (directory / "result.json").write_text(json.dumps(result))
    with pytest.raises(CliError, match="Duplicate"):
        validate_result(run, directory)
    result["tests"] = [{"id": "a", "status": "error"}]
    result["state"] = "succeeded"
    result["artifacts"] = ["native.xml"]
    (directory / "result.json").write_text(json.dumps(result))
    with pytest.raises(CliError, match="failures"):
        validate_result(run, directory)


def test_failed_process_keeps_result_and_export_marks_source(root: Path) -> None:
    import subprocess
    import sys

    from forge_cli.store import Store
    from forge_cli.test_evidence import test_evidence

    directory = root / ".forge/scripts/test"
    directory.mkdir(exist_ok=True)
    (directory / "dev.sh").write_text("""#!/usr/bin/env bash
"${FORGE_PYTHON}" - <<'INNER'
import json, os
from pathlib import Path
run=json.loads(Path(os.environ['FORGE_INPUT']).read_text())
Path(os.environ['FORGE_OUTPUT_DIR'],'report.txt').write_text('actual assertion failure')
result={'schema_version':'1.0.0','run_id':run['id'],'repository_id':run['repository_id'],
'environment':run['environment'],'actual_sha':run['source']['actual_sha'],
'working_tree_digest':run['source']['working_tree_digest'],'state':'failed',
'artifacts':['report.txt'],'tests':[{'id':'native','test_case':'test_case:auth','status':'failed'}]}
Path(os.environ['FORGE_RESULT']).write_text(json.dumps(result))
INNER
exit 1
""")
    response = subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), "test", "--dev", "--json"],
        capture_output=True,
        text=True,
    )
    assert response.returncode != 0
    run = Store(root).list()[0]
    assert run["result"]["tests"][0]["status"] == "failed"
    # Frequent observer runs must not evict the latest test results.
    store = Store(root)
    for index in range(205):
        store.reserve(
            {"id": f"observe-{index}", "operation": "observe", "result": None},
            f"observe-{index}",
            "digest",
        )
    store.close()
    exported = test_evidence(root, {"test_case:auth"}, run["repository_id"])
    assert exported["records"][0]["status"] == "failed"
    assert not test_evidence(root, set(), run["repository_id"])["records"]
    assert test_evidence(root, {"test_case:auth"}, "different")["rejected"] == 1


# @forge:test_case
# id: uniform_test_execution_evidence
# name: Uniform test execution evidence
# description: Normalize native errors, reject duplicate or contradictory results, retain failed
#   process evidence and export only explicitly mapped cases from the same repository.
# component: component:cli_runner
# verifies: []
# @forge:end


def test_diagnostics_and_artifacts_are_confined_to_run(tmp_path: Path) -> None:
    """Keep readable failure detail while refusing escaped report attachments."""
    from forge_cli.test_reports import diagnostics

    directory = tmp_path / "run"
    directory.mkdir()
    (directory / "failure.png").write_bytes(b"image")
    outside = tmp_path / "secret.txt"
    outside.write_text("secret")
    (directory / "browser.json").write_text(
        json.dumps(
            {
                "suites": [
                    {
                        "specs": [
                            {
                                "file": "example.spec.ts",
                                "title": "failure",
                                "tests": [
                                    {
                                        "projectName": "desktop",
                                        "results": [
                                            {
                                                "errors": [{"message": "Expected true"}],
                                                "attachments": [
                                                    {"path": str(directory / "failure.png")},
                                                    {"path": str(outside)},
                                                ],
                                            }
                                        ],
                                    }
                                ],
                            }
                        ]
                    }
                ]
            }
        )
    )
    result = diagnostics(directory)["apps/dashboard/e2e/example.spec.ts::failure::desktop"]
    assert result["message"] == "Expected true"
    assert result["attachments"] == ["failure.png"]
