"""Black-box parser rejection: invalid commands must not execute project code."""

import subprocess
import sys
from pathlib import Path

import pytest
from conftest import script

INVALID = [
    [],
    ["nonsense"],
    ["publish"],
    ["publish", "unknown"],
    ["publish", "setup", "--remote-name"],
    ["publish", "setup", "--unknown"],
    ["publish", "status", "--dry-run"],
    ["init", "--github", "--local-only"],
    ["audit"],
    ["crawl"],
    ["knowledge"],
    ["migrate"],
    ["outcome"],
    ["license"],
    ["license", "nonsense"],
    ["update"],
    ["update", "nonsense"],
    ["agent"],
    ["agent", "context", "--mode", "execute"],
    ["model"],
    ["model", "export", "--format", "exe"],
    ["runs"],
    ["runs", "inspect"],
    ["runs", "cancel"],
    ["runs", "collect"],
    ["runs", "reconcile"],
    ["runs", "list", "--state", "banana"],
    ["runs", "list", "--limit", "zero"],
    ["runs", "list", "--limit", "0"],
    ["runs", "list", "--limit", "-1"],
    ["init", "--agent", "unknown"],
    ["launch", "--remote", "https://example.invalid"],
    ["init", "--dashboard", "https://example.invalid"],
    ["doctor", "--remote"],
    ["agent", "connect"],
    ["launch", "--port", "0"],
    ["launch", "--port", "65536"],
    ["launch", "--port", "abc"],
    ["status", "--unknown"],
    ["doctor", "--unknown"],
    ["completion", "fish"],
    ["run"],
    ["run", "../escape"],
    ["run", "/tmp/escape"],
    ["run", "x;touch-pwned"],
    ["run", "smoke", "--dev", "--dev"],
    ["run", "smoke", "--dev", "--staging"],
    ["run", "smoke", "--dev", "--unknown"],
    ["run", "smoke", "--dev=value"],
    ["run", "smoke", "--dev", "unexpected"],
    ["run", "smoke", "--dev", "--env"],
    ["run", "smoke", "--dev", "--input", "missing-equals"],
    ["run", "smoke", "--dev", "--input", "=value"],
    ["run", "smoke", "--dev", "--input", "../key=value"],
    ["run", "smoke", "--dev", "--input", "key=1", "--input", "key=2"],
    ["run", "smoke", "--dev", "--executor", "missing"],
    ["run", "smoke", "--dev", "--ref", "missing-ref"],
    ["test", "--dev", "--staging"],
    ["deploy", "--staging", "--dev"],
    ["test", "--list", "--dev"],
    ["deploy", "--list", "--", "argument"],
    ["runs", "inspect", "missing", "--watch", "--wait"],
    ["model", "export", "--", "unexpected"],
] + [
    ["run", "smoke", "--dev", "--timeout", value]
    for value in ["0", "-1", "NaN", "inf", "1d", "0s", "999999999h", "1.2.3", ""]
]


@pytest.mark.parametrize("arguments", INVALID)
# @forge:test_case
# id: cli_malformed_commands
# name: cli_malformed_commands
# description: Reject invalid public commands before script execution.
# symbol: test_invalid_command_has_no_side_effect
# verifies:
# - criterion: criterion:malformed_command_rejection
#   description: Reject invalid public commands before script execution.
# @forge:end
def test_invalid_command_has_no_side_effect(root: Path, arguments: list[str]) -> None:
    script(root, "smoke/dev.sh", "touch EXECUTED\n")
    result = subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), *arguments],
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert result.returncode == 2, (arguments, result.stdout, result.stderr)
    assert "Traceback" not in result.stdout + result.stderr
    assert not (root / "EXECUTED").exists()


HELP = [
    "login",
    "logout",
    "activate",
    "deactivate",
    "license",
    "license status",
    "license refresh",
    "init",
    "launch",
    "doctor",
    "status",
    "update skills",
    "run",
    "test",
    "deploy",
    "runs list",
    "runs inspect",
    "runs cancel",
    "evidence import",
    "agent context",
    "model export",
    "diagnostics",
    "completion",
]


@pytest.mark.parametrize("command", HELP)
def test_help_is_available_without_project(tmp_path: Path, command: str) -> None:
    result = subprocess.run(
        [sys.executable, "-m", "forge_cli", *command.split(), "--help"],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        timeout=10,
    )
    assert result.returncode == 0 and "usage:" in result.stdout
    assert not list(tmp_path.iterdir())
