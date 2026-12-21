"""Discover named scripts and resolve explicit script configuration."""

import argparse
import re
import shutil
from pathlib import Path
from typing import Any

from .common import CliError, config, identifier, safe

# @forge:component
# id: cli_discovery
# name: CLI Script Discovery
# description: Resolve user-selected project scripts and validated operation settings.
# container: container:workbench_cli
# responsibilities:
# - Discover scripts within .forge/scripts and reject ambiguous or reserved names.
# @forge:end

RESERVED = {
    "help",
    "list",
    "env",
    "executor",
    "timeout",
    "detach",
    "dry-run",
    "project",
    "json",
    "verbose",
    "ref",
    "input",
    "request-id",
    "approval",
    "deployment",
    "version",
}


def discover(root: Path, operation: str | None = None) -> dict[str, str]:
    """List direct scripts and grouped selectors without following symlinks."""
    base = safe(root, ".forge/scripts")
    if operation:
        base = safe(root, f".forge/scripts/{identifier(operation)}")
    found: dict[str, str] = {}
    if not base.exists():
        return found
    for child in sorted(base.iterdir()):
        if child.is_symlink():
            raise CliError(f"Script discovery rejects symlink: {child.name}")
        if child.is_file() and child.suffix == ".sh":
            name = identifier(child.stem)
            if name in RESERVED:
                raise CliError(f"Script name is reserved: {name}")
            found[name] = str(child.relative_to(root))
        elif child.is_dir() and operation is None:
            name = identifier(child.name)
            if name in RESERVED:
                raise CliError(f"Operation name is reserved: {name}")
            if name in found or (base / f"{name}.sh").exists():
                raise CliError(f"Ambiguous script and directory: {name}")
            found[name] = str(child.relative_to(root)) + "/"
    return found


def duration(value: str) -> float:
    """Parse a positive duration in seconds, minutes or hours."""
    match = re.fullmatch(r"(\d+(?:\.\d+)?)(s|m|h)?", value)
    if not match:
        raise argparse.ArgumentTypeError("Use a positive duration such as 30s, 5m or 1h")
    result = float(match[1]) * {None: 1, "s": 1, "m": 60, "h": 3600}[match[2]]
    if not 0 < result <= 604800:
        raise argparse.ArgumentTypeError("Duration must be positive and no longer than 7 days")
    return result


# @forge:code
# id: resolve_cli_operation
# name: Resolve CLI Operation
# description: Map operation and selector to one contained Bash script and explicit runtime inputs.
# component: component:cli_discovery
# symbol: resolve
# @forge:end
def resolve(root: Path, args: argparse.Namespace) -> dict[str, Any]:
    """Resolve one invocation, validating all target and input settings before execution."""
    operation = args.operation if args.command == "run" else args.command
    operation = identifier(operation.removesuffix(".sh"))
    selectors = args.selectors
    if len(selectors) > 1:
        raise CliError("Select exactly one named script")
    direct = safe(root, f".forge/scripts/{operation}.sh")
    grouped = safe(root, f".forge/scripts/{operation}")
    if direct.exists() and grouped.is_dir():
        raise CliError(f"Ambiguous script and directory: {operation}")
    variants = discover(root, operation)
    selector = selectors[0] if selectors else None
    if selector:
        if selector not in variants:
            raise CliError(f"Unknown selector --{selector}; use --list")
        script = variants[selector]
        key = f"{operation}/{selector}"
    else:
        if variants or operation in {"test", "deploy"}:
            raise CliError("Select a script with --<name>; use --list")
        script = discover(root).get(operation, "")
        key = operation
        if not script or script.endswith("/"):
            raise CliError(f"No .forge/scripts/{operation}.sh found")
    manifest = config(root)
    settings = manifest.get("operations", {}).get(key, {})
    if not isinstance(settings, dict):
        raise CliError(f"Operation settings must be an object: {key}")
    environment = args.env or settings.get("environment")
    allowed = settings.get("allowed_environments", [settings.get("environment")])
    if args.env and settings.get("environment") and args.env not in allowed:
        raise CliError("Environment override is not allowed for this script")
    if operation == "deploy" and not environment:
        raise CliError("Deployment requires a declared environment or --env")
    inputs = {}
    for value in args.input:
        key_name, sep, item = value.partition("=")
        if not sep or key_name in inputs:
            raise CliError("Inputs must be unique key=value pairs")
        inputs[identifier(key_name)] = item
    definitions = settings.get("inputs", {})
    for name, definition in definitions.items():
        if name not in inputs and "default" in definition:
            inputs[name] = definition["default"]
        if definition.get("required") and name not in inputs:
            raise CliError(f"Missing required input: {name}")
        if name in inputs and definition.get("enum") and inputs[name] not in definition["enum"]:
            raise CliError(f"Invalid value for input: {name}")
    if definitions and set(inputs) - set(definitions):
        raise CliError("Unknown structured input")
    for binary in ["bash", *settings.get("requires", [])]:
        if not shutil.which(binary):
            raise CliError(f"Required binary unavailable: {binary}")
    timeout = args.timeout or duration(str(settings.get("timeout", "30m")))
    return {
        "operation": operation,
        "selector": selector,
        "script": script,
        "environment": environment,
        "inputs": inputs,
        "arguments": args.script_args,
        "timeout": timeout,
        "requested_ref": args.ref,
        "target_deployment": args.deployment,
        "settings": settings,
    }


# @forge:data_structure
# id: execution_configuration
# name: Execution Configuration
# description: Named operation settings, inputs and optional evidence mappings.
# component: component:cli_discovery
# kind: state
# definition:
#   document: contracts/execution/operations.schema.json
# @forge:end
