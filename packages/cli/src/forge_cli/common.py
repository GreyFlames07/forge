"""Bounded model/project I/O; no execution configuration or provider state."""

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


# @forge:code
# id: cli_model_utilities
# name: Model CLI utilities
# description: Read and preserve local model files and sanitize diagnostic output.
# component: component:cli_project
# verification:
#   required: []
# @forge:end
