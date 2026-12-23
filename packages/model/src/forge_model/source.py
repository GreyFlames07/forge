"""Read-only repository access and strict YAML, including historical Git trees."""

import fnmatch
import hashlib
import io
import os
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
#   batch bounded immutable Git blobs within the same repository boundaries;
#   normalize safe relative directory spellings for local and historical discovery.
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

    def __init__(
        self,
        root: Path,
        revision: str | None = None,
        blob_cache: dict[str, str] | None = None,
    ) -> None:
        self.root = root.resolve()
        self.revision = revision
        # Only historical blob reads need the checkout's Git prefix. Local path
        # checks are frequent (including report previews) and need no subprocess.
        self.prefix = self.git("rev-parse", "--show-prefix").strip() if revision is not None else ""
        self.modes: dict[str, str] = {}
        self.blobs: dict[str, str] = {}
        self.blob_sizes: dict[str, int] = {}
        self.blob_cache = blob_cache if blob_cache is not None else {}
        self.read_hashes: dict[str, str] = {}
        if revision is not None:
            if not self.git("rev-parse", "--verify", f"{revision}^{{commit}}").strip():
                raise ModelInputError("Historical commit unavailable")
            for entry in self.git("ls-tree", "-rlz", revision).split("\0"):
                if entry:
                    metadata, path = entry.split("\t", 1)
                    self.modes[path] = metadata.split()[0]
                    self.blobs[path] = metadata.split()[2]
                    if metadata.split()[1] == "blob":
                        self.blob_sizes[path] = int(metadata.split()[3])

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

    def prefetch(self, paths: list[str]) -> None:
        """Read bounded historical blobs together without executing repository code."""
        if self.revision is None:
            return
        selected: dict[str, int] = {}
        budget = 16 * MAX_BYTES - sum(len(value.encode()) for value in self.blob_cache.values())
        for path in paths:
            if self.modes.get(path) == "120000":
                continue
            self.safe_path(path)
            blob = self.blobs.get(path)
            size = self.blob_sizes.get(path, MAX_BYTES + 1)
            if blob and blob not in self.blob_cache and blob not in selected:
                if size <= min(MAX_BYTES, budget):
                    selected[blob] = size
                    budget -= size
        if not selected:
            return
        try:
            result = subprocess.run(
                ["git", "-C", str(self.root), "cat-file", "--batch"],
                input="".join(f"{blob}\n" for blob in selected).encode(),
                capture_output=True,
                timeout=30,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired):
            return
        if result.returncode:
            return
        stream = io.BytesIO(result.stdout)
        for blob, size in selected.items():
            if stream.readline().strip().split() != [blob.encode(), b"blob", str(size).encode()]:
                return
            content = stream.read(size)
            if len(content) != size or stream.read(1) != b"\n":
                return
            self.blob_cache[blob] = content.decode("utf-8", errors="replace")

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
            blob = self.blobs[path]
            if self.blob_cache is not None and blob in self.blob_cache:
                text = self.blob_cache[blob]
            else:
                text = self.git("show", f"{self.revision}:{self.prefix}{path}")
                if self.blob_cache is not None and len(text.encode()) <= MAX_BYTES:
                    # Bound the per-crawl cache; only immutable Git content is shared.
                    cached_bytes = sum(len(value.encode()) for value in self.blob_cache.values())
                    if cached_bytes + len(text.encode()) <= 16 * MAX_BYTES:
                        self.blob_cache[blob] = text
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

    def paths(self, directory: str, ignore_patterns: list[str] | None = None) -> list[str]:
        """List inputs, representing wholly excluded subtrees by one trailing-slash path."""
        candidate = self.safe_path(directory)
        normalized = str(PurePosixPath(directory))
        prefix = "" if normalized == "." else normalized + "/"
        if self.revision:
            return sorted(p for p in self.modes if p.startswith(prefix))
        if not candidate.exists():
            return []
        if ignore_patterns:
            found = []
            for current, directories, filenames in os.walk(candidate, followlinks=False):
                parent = Path(current)
                for name in directories.copy():
                    path = parent / name
                    relative = path.relative_to(self.root).as_posix()
                    if path.is_symlink():
                        found.append(relative)
                        directories.remove(name)
                    elif any(
                        pattern.endswith("/**") and fnmatch.fnmatch(relative + "/", pattern)
                        for pattern in ignore_patterns
                    ):
                        found.append(relative + "/")
                        directories.remove(name)
                for name in filenames:
                    path = parent / name
                    if path.is_file() or path.is_symlink():
                        found.append(path.relative_to(self.root).as_posix())
            return sorted(found)
        return sorted(
            p.relative_to(self.root).as_posix()
            for p in candidate.rglob("*")
            if p.is_file() or p.is_symlink()
        )
