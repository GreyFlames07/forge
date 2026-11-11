"""Malformed configuration is rejected before dispatch and leaves authored data intact."""

import json
from pathlib import Path

import pytest
from conftest import SUCCESS, script

from forge_cli.main import main


@pytest.mark.parametrize(
    "content",
    [
        "",
        "[]",
        "null",
        "{broken",
        "schema_version: 9",
        "schema_version: 1.0.0\noperations: []",
        "schema_version: 1.0.0\nexecutors: []",
        "schema_version: 1.0.0\nexecutors: {}",
        "schema_version: 1.0.0\noperations:\n  smoke:\n    executor: local",
        "schema_version: 1.0.0\noperations:\n  smoke:\n    approval_required: true",
        "schema_version: 1.0.0\noperations:\n  smoke:\n    mutating: true",
        "schema_version: 1.0.0\ndashboard: true",
        "schema_version: 1.0.0\nunknown: value",
        'schema_version: 1.0.0\noperations:\n  smoke:\n    mutating: "false"',
        "schema_version: 1.0.0\noperations:\n  smoke:\n    inputs: []",
        "schema_version: 1.0.0\noperations:\n  smoke:\n    timeout: -1",
        "schema_version: 1.0.0\noperations:\n  smoke:\n    requires: [null]",
        "schema_version: 1.0.0\nexecutors:\n  remote: {}",
        "schema_version: 1.0.0\noperations: {}\noperations: {}",
        "schema_version: 1.0.0\noperations: &x {}\nexecutors: *x",
        '!!python/object/apply:os.system ["touch PWNED"]',
    ],
)
def test_invalid_manifest_never_dispatches(
    root: Path, capsys: pytest.CaptureFixture[str], content: str
) -> None:
    script(root, "smoke.sh", "touch EXECUTED\n" + SUCCESS)
    path = root / ".forge/operations.yaml"
    path.write_text(content)
    assert main(["--project", str(root), "run", "smoke"]) == 2
    assert json.loads(capsys.readouterr().out)["error"]
    assert path.read_text() == content
    assert not (root / "EXECUTED").exists() and not (root / "PWNED").exists()


@pytest.mark.parametrize("command", ["run", "test", "deploy"])
def test_duplicate_file_and_folder_is_always_rejected(
    root: Path, capsys: pytest.CaptureFixture[str], command: str
) -> None:
    name = "smoke" if command == "run" else command
    script(root, name + ".sh", SUCCESS)
    script(root, name + "/dev.sh", SUCCESS)
    args = ["run", name, "--dev"] if command == "run" else [command, "--dev"]
    assert main(["--project", str(root), *args, "--env", "dev"]) == 2
    assert "Ambiguous" in capsys.readouterr().out


@pytest.mark.parametrize(
    "command,expected",
    [
        (["login", "--no-browser"], 2),
        (["logout"], 2),
        (["activate", "--headless"], 2),
        (["deactivate", "--headless"], 2),
        (["license", "refresh", "--headless"], 2),
        (["license", "status"], 1),
    ],
)
def test_unconfigured_account_commands_are_actionable(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    command: list[str],
    expected: int,
) -> None:
    monkeypatch.setenv("FORGE_HOME", str(tmp_path / "identity"))
    assert main([*command, "--json"]) == expected
    assert isinstance(json.loads(capsys.readouterr().out), dict)


def test_single_file_with_same_name_as_operation_directory_is_not_a_traceback(
    root: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (root / ".forge/scripts/smoke").write_text("not a folder")
    script(root, "smoke.sh", SUCCESS)
    assert main(["--project", str(root), "run", "smoke"]) == 2
    assert json.loads(capsys.readouterr().out)["error"]


@pytest.mark.parametrize("agents", [["codex"], ["claude"], ["codex", "claude"]])
def test_each_agent_installation_preserves_existing_edits(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], agents: list[str]
) -> None:
    arguments = ["--project", str(tmp_path), "init", "--offline"]
    for agent in agents:
        arguments.extend(["--agent", agent])
    assert main(arguments) == 0
    capsys.readouterr()
    locations = {"codex": ".agents/skills", "claude": ".claude/skills"}
    for agent in agents:
        path = tmp_path / locations[agent] / "forge-setup/SKILL.md"
        assert path.is_file()
        path.write_text("operator-owned edit")
    assert main(["--project", str(tmp_path), "update", "skills", "--dry-run"]) == 1
    result = json.loads(capsys.readouterr().out)
    assert len(result["conflicts"]) == len(agents)
    for agent in agents:
        assert (
            tmp_path / locations[agent] / "forge-setup/SKILL.md"
        ).read_text() == "operator-owned edit"


def test_legacy_project_is_not_silently_initialized(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "forge").mkdir()
    (tmp_path / "forge/system.yaml").write_text("legacy data")
    assert main(["--project", str(tmp_path), "init"]) == 2
    assert "Legacy" in capsys.readouterr().out
    assert not (tmp_path / ".forge").exists()


# @forge:test_case
# id: suite_packages_cli_tests_test_configuration_boundaries_py
# name: test_configuration_boundaries verification
# description: 'Use isolated checkout and service fixtures to exercise CLI boundaries
#   and assert returned identity, state, errors or file effects; provider substitutes
#   do not prove live infrastructure. Authored cases: invalid manifest never dispatches;
#   duplicate file and folder is always rejected; unconfigured account commands are
#   actionable; single file with same name as operation directory is not a traceback;
#   each agent installation preserves existing edits; legacy project is not silently
#   initialized.'
# component: component:cli_interface
# verifies: []
# @forge:end
