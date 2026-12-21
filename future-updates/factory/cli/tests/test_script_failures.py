"""Real scripts exercising malformed results, evidence and recovery behavior."""

import json
from pathlib import Path

import pytest
from conftest import SUCCESS, script

from forge_cli.main import main
from forge_cli.store import Store


@pytest.mark.parametrize(
    "mutation",
    [
        "result.clear()",
        "result['schema_version'] = '99'",
        "result['run_id'] = 'other'",
        "result['repository_id'] = 'other'",
        "result['environment'] = 'wrong'",
        "result['actual_sha'] = 'wrong'",
        "result['working_tree_digest'] = 'wrong'",
        "result['state'] = 'unknown'",
        "result['state'] = True",
        "result['artifacts'] = 'report.xml'",
        "result['artifacts'] = ['missing.xml']",
        "result['artifacts'] = ['../input.json']",
        "result['artifacts'] = ['/etc/passwd']",
        "result['tests'] = None",
        "result['tests'] = [{}]",
        "result['tests'] = [{'id': 'x', 'status': 'maybe'}]",
        "result['reports'] = [{'format': 'unsupported', 'path': 'report'}]",
        "result['reports'] = [{'format': 'junit'}]",
        "result['deployment'] = {'id': ''}",
    ],
)
def test_invalid_optional_result_records_failure(
    root: Path, capsys: pytest.CaptureFixture[str], mutation: str
) -> None:
    script(
        root,
        "bad.sh",
        SUCCESS.replace(
            "Path(os.environ['FORGE_RESULT'])", mutation + "\nPath(os.environ['FORGE_RESULT'])"
        ),
    )
    assert main(["--project", str(root), "run", "bad"]) == 1
    result = json.loads(capsys.readouterr().out)
    assert result["state"] == "failed" and result["error"]
    script(root, "good.sh", SUCCESS)
    assert main(["--project", str(root), "run", "good"]) == 0
    capsys.readouterr()
    assert len(Store(root).list()) == 2


@pytest.mark.parametrize(
    "format_name,content",
    [
        ("junit", "<broken"),
        ("junit", "<testcase/>"),
        ("pytest-json", "[]"),
        ("pytest-json", '{"tests":null}'),
        ("pytest-json", '{"tests":[null]}'),
        ("pytest-json", '{"tests":[{}]}'),
        ("playwright", "[]"),
        ("playwright", '{"suites":[null]}'),
        ("playwright", '{"suites":[{"specs":[null]}]}'),
        ("go-json", "null"),
        ("go-json", '{"Test":"t","Action":"pass"}'),
        ("go-json", "not JSON"),
    ],
)
# @forge:test_case
# id: cli_malformed_reports
# name: cli_malformed_reports
# description: Record malformed native evidence as a terminal failure.
# symbol: test_malformed_native_report_finishes_run
# verifies:
# - criterion: criterion:malformed_report_failure
#   description: Record malformed native evidence as a terminal failure.
# @forge:end
def test_malformed_native_report_finishes_run(
    root: Path, capsys: pytest.CaptureFixture[str], format_name: str, content: str
) -> None:
    mutation = (
        f"result['reports'] = [{{'format': {format_name!r}, 'path': 'report'}}]\n"
        f"Path(os.environ['FORGE_OUTPUT_DIR'], 'report').write_text({content!r})\n"
    )
    script(
        root,
        "test/dev.sh",
        SUCCESS.replace(
            "Path(os.environ['FORGE_RESULT'])", mutation + "Path(os.environ['FORGE_RESULT'])"
        ),
    )
    code = main(["--project", str(root), "test", "--dev"])
    output = capsys.readouterr().out
    assert code == 1, output
    assert Store(root).list()[0]["state"] == "failed"


@pytest.mark.parametrize(
    "body",
    [
        "exit 17",
        "this is not bash syntax (",
        'printf "{broken" > "$FORGE_RESULT"',
        'printf "[]" > "$FORGE_RESULT"',
        'mkdir "$FORGE_RESULT"',
        'ln -s "$FORGE_INPUT" "$FORGE_RESULT"',
    ],
)
def test_broken_shell_scripts_fail_cleanly(
    root: Path, capsys: pytest.CaptureFixture[str], body: str
) -> None:
    script(root, "broken.sh", body)
    assert main(["--project", str(root), "run", "broken"]) == 1
    assert json.loads(capsys.readouterr().out)["state"] == "failed"
