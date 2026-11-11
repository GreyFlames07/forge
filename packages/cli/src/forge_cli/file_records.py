"""Atomic JSON records and cross-process locks for local filesystem state."""

import fcntl
import hashlib
import json
import os
import re
import tempfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any


def contained(directory: Path, relative: str) -> Path:
    """Resolve a record path without Git calls or symlink traversal."""
    if directory.is_symlink():
        raise ValueError("Refusing symlinked record directory")
    path = directory
    for part in Path(relative).parts:
        if part in {"..", "/"}:
            raise ValueError("Invalid record path")
        path = path / part
        if path.is_symlink():
            raise ValueError("Refusing symlinked record path")
    return path


def identity(value: str) -> str:
    """Reject paths where a record identifier is expected."""
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,160}", value):
        raise ValueError("Invalid record identity")
    return value


def revision(value: Any) -> int:
    """Return a JavaScript-safe content revision, including direct file edits."""
    return int(hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()[:13], 16) or 1


def read(path: Path) -> Any:
    """Read a bounded record, refusing symlinks."""
    if path.is_symlink() or path.stat().st_size > 16 * 1024 * 1024:
        raise ValueError("Invalid or oversized record")
    return json.loads(path.read_text())


def write(path: Path, value: Any) -> None:
    """Durably replace one record without exposing a partial document."""
    if path.is_symlink():
        raise ValueError("Refusing symlinked record")
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            json.dump(value, stream, indent=2, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    try:
        temporary.replace(path)
        descriptor = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
    finally:
        temporary.unlink(missing_ok=True)


@contextmanager
def locked(directory: Path) -> Iterator[None]:
    """Serialize writers/readers sharing this local filesystem; never delete lock files."""
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    path = contained(directory, ".lock")
    with path.open("a") as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(stream, fcntl.LOCK_UN)


# @forge:code
# id: file_record_collection
# name: File Record Collection
# description: Read and atomically persist independently portable JSON records.
# component: component:project_work
# @forge:end
class Records:
    """A collection of independently portable JSON documents."""

    def __init__(self, directory: Path, nested: str = "") -> None:
        self.directory = directory
        self.nested = nested

    def path(self, key: str) -> Path:
        """Resolve a record without traversing links."""
        name = identity(key)
        return contained(
            self.directory, f"{name}/{self.nested}.json" if self.nested else name + ".json"
        )

    def get(self, key: str) -> Any:
        """Return a record or None when absent."""
        path = self.path(key)
        return read(path) if path.exists() else None

    def put(self, key: str, value: Any) -> None:
        """Atomically write a record."""
        write(self.path(key), value)

    def all(self) -> list[Any]:
        """List records deterministically, rejecting malformed records rather than hiding them."""
        pattern = f"*/{self.nested}.json" if self.nested else "*.json"
        result = []
        for path in sorted(self.directory.glob(pattern)):
            key = path.parent.name if self.nested else path.stem
            result.append(read(self.path(key)))
        return result

    def preserve(self, key: str, value: Any) -> None:
        """Restart a migration without overwriting differing destination data."""
        old = self.get(key)
        if old is not None and old != value:
            raise ValueError("Migration conflicts with existing file: " + str(self.path(key)))
        if old is None:
            self.put(key, value)
