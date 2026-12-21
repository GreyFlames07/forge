"""Bounded configuration, private output, and project discovery."""

import hashlib
import json
import os
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from forge_model.source import Repository, parse_yaml


class CliError(ValueError):
    """A user-actionable configuration or execution error."""


def now() -> str:
    """Return an explicit UTC observation timestamp."""
    return datetime.now(timezone.utc).isoformat()


def digest(value: Any) -> str:
    """Hash a canonical JSON value."""
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def safe(root: Path, relative: str) -> Path:
    """Resolve a repository path without traversing symlinks or escaping its root."""
    return Repository(root).safe_path(relative)


def read_object(path: Path) -> dict[str, Any]:
    """Read a bounded JSON or strict YAML object."""
    if path.stat().st_size > 2_000_000:
        raise CliError(f"Input exceeds 2 MB: {path.name}")
    value = parse_yaml(path.read_text())
    if not isinstance(value, dict):
        raise CliError(f"Expected an object: {path.name}")
    return value


def write_private(path: Path, value: Any) -> None:
    """Atomically replace a private JSON file without following a final symlink."""
    if path.is_symlink():
        raise CliError("Refusing symlinked output")
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        json.dump(value, stream, indent=2, sort_keys=True)
        stream.write("\n")
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def project(path: Path | None = None) -> Path:
    """Find the nearest initialized project, rejecting ambiguous legacy roots."""
    start = (path or Path.cwd()).resolve()
    for root in [start, *start.parents]:
        if (root / ".forge/settings.json").exists() or (root / ".forge/project.yaml").exists():
            safe(root, ".forge/settings.json")
            safe(root, ".forge/project.yaml")
            if (root / "forge/system.yaml").exists():
                raise CliError("Both forge/ and .forge/ exist; resolve migration before proceeding")
            return root
        if path is not None:
            break
    raise CliError("No Forge project settings found; run forge init or set --project")


def config(root: Path) -> dict[str, Any]:
    """Read versioned operation configuration; discovery works without a manifest."""
    path = safe(root, ".forge/operations.yaml")
    value = read_object(path) if path.exists() else {"schema_version": "1.0.0"}
    if value.get("schema_version") != "1.0.0":
        raise CliError("Unsupported operations schema_version")
    validate_contract(value, "operations")
    for field in ("operations", "dashboard"):
        if not isinstance(value.get(field, {}), dict):
            raise CliError(f"operations.yaml {field} must be an object")
    return value


def identifier(value: str) -> str:
    """Validate a portable script, run or input identifier."""
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}", value):
        raise CliError(f"Invalid identifier: {value!r}")
    return value


def home() -> Path:
    """Return the private CLI state directory outside customer repositories."""
    path = Path(os.environ.get("FORGE_HOME", str(Path.home() / ".config/forge"))).absolute()
    for parent in [path, *path.parents]:
        if parent.is_symlink():
            raise CliError("FORGE_HOME must not traverse a symlink")
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    path.chmod(0o700)
    return path


def redact(value: str) -> str:
    """Redact common credential assignments and known environment-held secrets."""
    value = re.sub(
        r"(?i)(authorization\s*[:=]\s*(?:bearer\s+)?|(?:token|password|secret|api_key)\s*[:=]\s*)[^\s,]+",
        r"\1[REDACTED]",
        value,
    )
    for key, secret in os.environ.items():
        if len(secret) >= 6 and re.search(r"TOKEN|SECRET|PASSWORD|API_KEY", key):
            value = value.replace(secret, "[REDACTED]")
    return value


def validate_contract(value: Any, name: str) -> None:
    """Validate against canonical bundled execution contracts without network access."""
    import jsonschema

    checkout = Path(__file__).resolve().parents[4] / "contracts/execution"
    directory = (
        checkout if checkout.is_dir() else Path(__file__).parent / "resources/contracts/execution"
    )
    schema = json.loads((directory / f"{name}.schema.json").read_text())
    errors = sorted(jsonschema.Draft202012Validator(schema).iter_errors(value), key=str)
    if errors:
        raise CliError(f"Invalid {name} contract: {errors[0].json_path}: {errors[0].message}")


# @forge:code
# id: cli_boundary_utilities
# name: Cli Boundary Utilities
# description: Read bounded configuration, contain repository paths, write private files atomically,
#   redact secrets and validate bundled contracts.
# component: component:cli_interface
# @forge:end
