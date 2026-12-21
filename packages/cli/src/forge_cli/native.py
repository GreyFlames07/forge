"""Transparent native-script handoff: no jobs, runner protocol, results or scheduling."""

import os
import re
import subprocess
from pathlib import Path
from typing import Any, NoReturn

from .common import CliError, safe


# @forge:code
# id: preflight_native_environment
# name: Guard native live-test environment
# description: Resolve live bindings from tests or canonical script metadata and require
#   a successful native preflight before handoff.
# component: component:cli_interface
# symbol: preflight
# verification:
#   required: []
#   additional:
#   - type: system.happy
#     environment: live
# @forge:end
def preflight(root: Path, target: str | None, environment: str | None) -> int:
    """Run a project-owned environment check before an explicitly requested native test.

    Modeled live tests require explicit environment selection. Static reads never call this.
    The project script must check its actual services and fail when they are unavailable.
    """
    from forge_model.extract import extract
    from forge_model.schema import schema_errors
    from forge_model.source import Repository, parse_yaml
    from forge_model.verification import target_environments

    script_path(root, "test", target)
    repository = Repository(root)
    system = parse_yaml(repository.read(".forge/system.yaml"))
    if not isinstance(system, dict) or not isinstance(system.get("system"), dict):
        raise CliError("Invalid .forge/system.yaml; expected a system record")
    policy = system.get("system", {}).get("verification_policy")
    if policy is None:
        if environment:
            raise CliError("An environment requires system.verification_policy")
        return 0
    errors = schema_errors(policy, "verification_policy")
    if errors:
        raise CliError("Invalid verification policy: " + "; ".join(errors))
    extracted = extract(repository)
    if any(f.severity == "error" for f in extracted.findings):
        raise CliError("Cannot resolve test environments from an invalid model; run forge check")
    profiles = target_environments(extracted.model, target or "")
    if len(profiles) > 1:
        raise CliError(
            "A canonical live test target must bind to one environment; split the targets"
        )
    if profiles and environment not in profiles:
        raise CliError(
            "Live test target requires --environment before TARGET; choose: "
            + ", ".join(sorted(profiles))
        )
    if environment is None:
        return 0
    profile = policy["environments"].get(environment)
    if profile is None:
        raise CliError(f"Unknown verification environment: {environment}")
    check_target = profile.get("preflight")
    if not check_target:
        return 0
    if check_target == target:
        raise CliError("Environment preflight must be a separate canonical test target")
    path = safe(root, f".forge/scripts/test/{check_target}.sh")
    if not path.is_file():
        raise CliError(f"Environment preflight does not exist: {check_target}")
    completed = subprocess.run(["bash", str(path)], cwd=root, check=False)
    return completed.returncode if completed.returncode >= 0 else 128 - completed.returncode


def directory(root: Path, operation: str) -> Path:
    """Resolve the supported native script directory without following symlinks."""
    if operation not in {"test", "deploy"}:
        raise CliError("Choose test or deploy")
    return safe(root, f".forge/scripts/{operation}")


def script_path(root: Path, operation: str, target: str | None) -> Path:
    """Resolve a real canonical target before any preflight side effects."""
    directory(root, operation)
    if not target or not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", target):
        raise CliError(f"Choose an explicit target: forge {operation} TARGET; use --list")
    relative = f".forge/scripts/{operation}/{target}.sh"
    path = safe(root, relative)
    if not path.is_file():
        raise CliError(f"Canonical script not found: {relative}; use forge {operation} --list")
    return path


def targets(root: Path, operation: str) -> dict[str, Any]:
    """List existing canonical target files without importing or executing project code."""
    folder = directory(root, operation)
    rows: list[dict[str, Any]] = []
    if folder.is_dir():
        for path in sorted(folder.glob("*.sh")):
            if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", path.stem):
                continue
            relative = path.relative_to(root).as_posix()
            if safe(root, relative).is_file():
                rows.append(
                    {
                        "target": path.stem,
                        "path": relative,
                        "command": ["forge", operation, path.stem],
                        "native_command": ["bash", relative],
                        "working_directory": ".",
                        "path_base": "project_root",
                    }
                )
    if operation == "test" and rows:
        from forge_model.extract import extract
        from forge_model.source import Repository
        from forge_model.verification import target_environments

        model = extract(Repository(root)).model
        for row in rows:
            profiles = sorted(target_environments(model, row["target"]))
            if profiles:
                row["environment_profiles"] = profiles
            if len(profiles) == 1:
                row["command"] = ["forge", "test", "--environment", profiles[0], row["target"]]
    return {"operation": operation, "targets": rows}


# @forge:code
# id: forward_native_script
# name: Forward native test and deployment commands
# description: Replace the CLI process with Bash for one explicit canonical project
#   script, preserving its streams, signal handling and exit status without creating
#   factory state.
# component: component:cli_interface
# symbol: execute
# verification:
#   required: []
# @forge:end
def execute(root: Path, operation: str, target: str | None, arguments: list[str]) -> NoReturn:
    """Execute a literal target with native arguments from the selected repository root."""
    path = script_path(root, operation, target)
    os.chdir(root)
    os.execvp("bash", ["bash", str(path), *arguments])
