"""Public executable smoke journeys with real Bash scripts and native artifacts."""

import json
import subprocess
import sys
from pathlib import Path

import pytest
import yaml
from conftest import script, settings

SMOKE = Path(__file__).parent / "smoke/operation.sh"


def cli(root: Path, *args: str, expected: int = 0) -> subprocess.CompletedProcess[str]:
    """Run the real executable with a finite deadline and actionable failure output."""
    result = subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), *args],
        text=True,
        capture_output=True,
        timeout=15,
    )
    assert result.returncode == expected, (args, result.stdout, result.stderr)
    assert "Traceback" not in result.stdout + result.stderr
    return result


@pytest.mark.parametrize(
    "command,name,selector",
    [
        ("run", "health", "dev"),
        ("run", "health", "staging"),
        ("run", "cleanup", None),
        ("test", "test", "dev"),
        ("test", "test", "integration"),
        ("deploy", "deploy", "dev"),
        ("deploy", "deploy", "staging"),
    ],
)
# @forge:test_case
# id: cli_script_smoke
# name: cli_script_smoke
# description: Execute real scripts and inspect their collected evidence.
# symbol: test_real_smoke_script_journey
# verifies:
# - criterion: criterion:real_script_smoke
#   description: Execute real scripts and inspect their collected evidence.
# @forge:end
def test_real_smoke_script_journey(
    root: Path, command: str, name: str, selector: str | None
) -> None:
    relative = f"{name}/{selector}.sh" if selector else f"{name}.sh"
    script(root, relative, SMOKE.read_text())
    key = relative.removesuffix(".sh")
    settings(root, {key: {"environment": "dev", "require_healthy": command == "deploy"}})
    arguments = [command, name] if command == "run" else [command]
    if selector:
        arguments.append("--" + selector)
    args = ["spaces stay together", "$(touch SHOULD_NOT_EXIST)", "--literal"]
    run = json.loads(cli(root, *arguments, "--input", "region=east", "--json", "--", *args).stdout)
    assert run["state"] == "succeeded"
    assert not (root / "SHOULD_NOT_EXIST").exists()
    output = root / ".forge/local/runs" / run["id"]
    assert json.loads((output / "observed.json").read_text()) == {
        "arguments": args,
        "inputs": {"region": "east"},
    }
    assert run["result"]["artifact_sha256"]["observed.json"]
    if command == "test":
        assert run["result"]["tests"][0]["id"] == "smoke::invocation_contract"
    if command == "deploy":
        assert run["result"]["deployment"]["health"] == "healthy"
    assert (
        json.loads(cli(root, "runs", "inspect", run["id"], "--wait", "--json").stdout)["state"]
        == "succeeded"
    )
    assert len(json.loads(cli(root, "runs", "list", "--env", "dev", "--json").stdout)) == 1
    for retired in ("collect", "reconcile"):
        cli(root, "runs", retired, run["id"], "--json", expected=2)
    for action in ("cancel",):
        assert (
            json.loads(cli(root, "runs", action, run["id"], "--json").stdout)["state"]
            == "succeeded"
        )


@pytest.mark.parametrize("format_name", ["json", "yaml", "html"])
def test_export_smoke_format_and_no_overwrite(root: Path, format_name: str) -> None:
    target = root / ("snapshot." + format_name)
    cli(root, "model", "export", "--format", format_name, "--output", str(target))
    content = target.read_text()
    if format_name == "json":
        assert json.loads(content)["snapshot"]["model"]["project"]
    elif format_name == "yaml":
        assert yaml.safe_load(content)["snapshot"]["model"]["project"]
    else:
        assert "<!doctype html>" in content
    cli(root, "model", "export", "--output", str(target), expected=2)
    assert target.read_text() == content


@pytest.mark.parametrize("mode", ["plan", "build", "review"])
@pytest.mark.parametrize("format_name", ["json", "yaml", "markdown"])
def test_agent_context_modes_and_formats(root: Path, mode: str, format_name: str) -> None:
    result = cli(
        root,
        "agent",
        "context",
        "--scope",
        "system:project",
        "--mode",
        mode,
        "--task",
        "Inspect authentication",
        "--format",
        format_name,
    )
    if format_name == "markdown":
        assert result.stdout.startswith("# Forge agent context")
    else:
        payload = (
            json.loads(result.stdout) if format_name == "json" else yaml.safe_load(result.stdout)
        )
        assert payload["mode"] == mode and "system:project" in payload["records"]


def test_bash_completion_discovers_actual_names(root: Path) -> None:
    script(root, "test/dev.sh", "true")
    script(root, "test/staging.sh", "true")
    completion = root / "completion.bash"
    completion.write_text(cli(root, "completion", "bash").stdout)
    result = subprocess.run(
        [
            "bash",
            "--noprofile",
            "--norc",
            "-c",
            'source "$1"; COMP_WORDS=(forge test --d); COMP_CWORD=2; '
            '_forge_complete; printf "%s\\n" "${COMPREPLY[@]}"',
            "completion-test",
            str(completion),
        ],
        cwd=root,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
    )
    assert "--dev" in result.stdout.splitlines()
    assert "--staging" not in result.stdout.splitlines()
