"""Reject stale scripts and changing source using real project processes."""

import subprocess
from pathlib import Path
from unittest.mock import patch

import pytest
from conftest import script

from forge_cli import execution
from forge_cli.discovery import resolve
from forge_cli.main import main, parser
from forge_cli.store import Store


def commit(root: Path) -> None:
    """Create an immutable generic baseline without global Git configuration."""
    for arguments in (
        ["init", "-q"],
        ["add", "."],
        [
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.invalid",
            "commit",
            "-qm",
            "baseline",
        ],
    ):
        subprocess.run(["git", "-C", str(root), *arguments], check=True, capture_output=True)


def queue(root: Path, command: list[str]) -> dict:
    """Reserve normally, holding dispatch until the test changes the checkout."""
    args = parser().parse_args(command)
    args.selectors = ["dev"] if args.command == "test" else []
    args.script_args = []
    with patch.object(execution, "execute", lambda root, key: Store(root).get(key)):
        return execution.submit(root, resolve(root, args), args)


# @forge:test_case
# id: execution_candidate_integrity
# name: Execution candidate integrity
# description: Reserve real operations, replace queued scripts or mutate committed source
#   during Bash execution, and reject acceptance while retaining native files and logs.
# verifies:
# - criterion: criterion:maintenance_script_replacement_rejected
#   description: A queued replacement cannot execute under the old script identity.
# - criterion: criterion:maintenance_source_change_invalidates
#   description: A changed source tree cannot finish as a successful verification run.
# @forge:end
def test_queued_script_replacement_cannot_execute(root: Path) -> None:
    path = script(root, "probe.sh", "printf original > effect.txt\n")
    run = queue(root, ["run", "probe"])
    path.write_text("printf replacement > effect.txt\n")
    result = execution.execute(root, run["id"])
    assert result["state"] == "failed"
    assert "script" in result["error"].lower()
    assert not (root / "effect.txt").exists()


@pytest.mark.parametrize("exit_code", [0, 7])
def test_source_mutation_preserves_reports_but_cannot_pass(root: Path, exit_code: int) -> None:
    (root / "source.py").write_text("VALUE = 1\n")
    script(
        root,
        "test/dev.sh",
        "printf 'VALUE = 2\\n' > source.py\n"
        'printf native-evidence > "$FORGE_OUTPUT_DIR/report.txt"\n'
        f"exit {exit_code}\n",
    )
    commit(root)
    run = queue(root, ["test"])
    result = execution.execute(root, run["id"])
    assert result["state"] == "failed"
    assert "source" in result["error"].lower()
    assert (Store(root).directory(run["id"]) / "report.txt").read_text() == "native-evidence"


def test_script_mutating_itself_cannot_claim_original_identity(root: Path) -> None:
    script(root, "probe.sh", 'printf "true\\n" > "$0"\n')
    run = queue(root, ["run", "probe"])
    result = execution.execute(root, run["id"])
    assert result["state"] == "failed"
    assert "script" in result["error"].lower()


def test_regular_scripts_keep_native_source_path_and_arguments(root: Path) -> None:
    script(root, "probe.sh", 'printf "%s:%s" "${BASH_SOURCE[0]}" "$1" > effect.txt\n')
    assert main(["--project", str(root), "run", "probe", "--", "literal argument"]) == 0
    assert (root / "effect.txt").read_text() == f"{root}/.forge/scripts/probe.sh:literal argument"
