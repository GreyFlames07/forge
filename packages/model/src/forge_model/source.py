"""Read-only repository access and strict YAML, including historical Git trees."""

import hashlib
import subprocess
from collections.abc import Hashable
from pathlib import Path, PurePosixPath
from typing import Any

import yaml
from yaml.events import AliasEvent

MAX_BYTES = 2_000_000


class ModelInputError(ValueError):
    """An input cannot be safely or unambiguously interpreted."""


class StrictLoader(yaml.SafeLoader):
    """Reject aliases, duplicate keys and implicit timestamp conversion."""

    def compose_node(self, parent: Any, index: Any) -> Any:
        if self.check_event(AliasEvent):
            raise ModelInputError("YAML aliases are unsupported")
        return super().compose_node(parent, index)

    def construct_mapping(self, node: Any, deep: bool = False) -> dict[Hashable, Any]:
        result: dict[Hashable, Any] = {}
        for key_node, value_node in node.value:
            key = self.construct_object(key_node, deep=deep)
            if not isinstance(key, str) or key in result:
                raise ModelInputError("YAML keys must be unique strings")
            result[key] = self.construct_object(value_node, deep=deep)
        return result


StrictLoader.yaml_implicit_resolvers = {
    key: [(tag, pattern) for tag, pattern in rules if tag != "tag:yaml.org,2002:timestamp"]
    for key, rules in yaml.SafeLoader.yaml_implicit_resolvers.items()
}


def parse_yaml(text: str) -> Any:
    """Parse bounded YAML data without custom constructors or executable tags."""
    if len(text.encode()) > MAX_BYTES:
        raise ModelInputError("Input exceeds 2 MB limit")
    try:
        value = yaml.load(text, Loader=StrictLoader)
        # Enforce JSON-compatible values, including keys and finite numbers.
        import json

        json.dumps(value, allow_nan=False)
        return value
    except (yaml.YAMLError, RecursionError, TypeError, ValueError) as exc:
        raise ModelInputError(str(exc)) from exc


# @forge:code
# id: read_repository
# name: Read Repository
# description: Read local source without Git subprocesses for filesystem paths, or
#   immutable Git blobs within the same repository boundaries; normalize safe relative
#   directory spellings for local and historical discovery.
# component: component:model_engine
# symbol: Repository
# verification:
#   required: []
#   additional:
#   - type: unit.boundary
#     environment: isolated
# @forge:end


class Repository:
    """Access local files or immutable Git blobs without checking out or executing code."""

    def __init__(self, root: Path, revision: str | None = None) -> None:
        self.root = root.resolve()
        self.revision = revision
        # Only historical blob reads need the checkout's Git prefix. Local path
        # checks are frequent (including report previews) and need no subprocess.
        self.prefix = self.git("rev-parse", "--show-prefix").strip() if revision is not None else ""
        self.modes: dict[str, str] = {}
        self.read_hashes: dict[str, str] = {}
        if revision is not None:
            if not self.git("rev-parse", "--verify", f"{revision}^{{commit}}").strip():
                raise ModelInputError("Historical commit unavailable")
            for entry in self.git("ls-tree", "-rz", revision).split("\0"):
                if entry:
                    metadata, path = entry.split("\t", 1)
                    self.modes[path] = metadata.split()[0]

    def git(self, *args: str) -> str:
        """Run a bounded read-only Git command with literal arguments."""
        try:
            result = subprocess.run(
                ["git", "-C", str(self.root), *args],
                capture_output=True,
                timeout=30,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            return ""
        return result.stdout.decode("utf-8", errors="replace") if result.returncode == 0 else ""

    def safe_path(self, path: str) -> Path:
        """Reject absolute paths, traversal and symlinks, including parent symlinks."""
        pure = PurePosixPath(path)
        if pure.is_absolute() or ".." in pure.parts or "\\" in path or ":" in path:
            raise ModelInputError(f"Unsafe repository path: {path}")
        candidate = self.root
        for part in pure.parts:
            candidate = candidate / part
            if self.revision is None and candidate.is_symlink():
                raise ModelInputError(f"Symlink is not a model input: {path}")
        if self.revision is not None and self.modes.get(path) == "120000":
            raise ModelInputError(f"Historical symlink is not a model input: {path}")
        return candidate

    def exists(self, path: str) -> bool:
        """Check a file's existence while enforcing repository path boundaries."""
        candidate = self.safe_path(path)
        return path in self.modes if self.revision else candidate.is_file()

    def read(self, path: str) -> str:
        """Read bounded UTF-8 text from a file or Git blob."""
        candidate = self.safe_path(path)
        if self.revision:
            if path not in self.modes:
                raise ModelInputError(f"Missing historical file: {path}")
            text = self.git("show", f"{self.revision}:{self.prefix}{path}")
        else:
            try:
                if candidate.stat().st_size > MAX_BYTES:
                    raise ModelInputError(f"Input exceeds 2 MB: {path}")
                text = candidate.read_text(encoding="utf-8")
            except (OSError, UnicodeError) as exc:
                raise ModelInputError(f"Cannot read {path}: {exc}") from exc
        if len(text.encode()) > MAX_BYTES:
            raise ModelInputError(f"Input exceeds 2 MB: {path}")
        self.read_hashes[path] = hashlib.sha256(text.encode()).hexdigest()
        return text

    def paths(self, directory: str) -> list[str]:
        """List regular candidate paths; symlink directories are never followed."""
        candidate = self.safe_path(directory)
        normalized = str(PurePosixPath(directory))
        prefix = "" if normalized == "." else normalized + "/"
        if self.revision:
            return sorted(p for p in self.modes if p.startswith(prefix))
        if not candidate.exists():
            return []
        return sorted(
            p.relative_to(self.root).as_posix()
            for p in candidate.rglob("*")
            if p.is_file() or p.is_symlink()
        )
