"""Repository-wide fingerprints, independent of authored architecture roots."""

import hashlib
import os
import subprocess
from pathlib import Path
from typing import Any

from .source import ModelInputError, Repository


# @forge:code
# id: inventory_repository_changes
# name: Inventory repository changes
# description: Fingerprint Git-owned and nonignored untracked paths without following
#   symlinks or interpreting build files as runtime architecture.
# component: component:model_engine
# symbol: fingerprints
# verification:
#   required: []
# @forge:end
def fingerprints(repository: Repository) -> dict[str, str]:
    """Hash all repository paths; non-Git inputs retain inspected-file coverage.

    Git blobs are streamed rather than checked out or executed. Local symlinks
    are hashed as links; submodule identity is a boundary, not recursive coverage.
    """
    if repository.revision:
        entries = repository.git("ls-tree", "-rz", repository.revision).split("\0")
        output: dict[str, str] = {}
        with subprocess.Popen(
            ["git", "-C", str(repository.root), "cat-file", "--batch"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        ) as process:
            assert process.stdin is not None and process.stdout is not None
            for entry in entries:
                if not entry:
                    continue
                meta, path = entry.split("\t", 1)
                mode, kind, oid = meta.split()
                if path.startswith(".forge/local/"):
                    continue
                if kind == "commit":
                    output[path] = hashlib.sha256((mode + ":" + oid).encode()).hexdigest()
                    continue
                process.stdin.write((oid + "\n").encode())
                process.stdin.flush()
                header = process.stdout.readline().split()
                if len(header) != 3 or header[1] != b"blob":
                    raise ModelInputError("Cannot fingerprint historical repository blob")
                remaining = int(header[2])
                value = hashlib.sha256(mode.encode() + b"\0")
                while remaining:
                    block = process.stdout.read(min(remaining, 1024 * 1024))
                    if not block:
                        raise ModelInputError("Truncated historical repository blob")
                    value.update(block)
                    remaining -= len(block)
                process.stdout.read(1)
                output[path] = value.hexdigest()
            process.stdin.close()
        return output
    if not repository.git("rev-parse", "--is-inside-work-tree").strip():
        return dict(repository.read_hashes)
    paths = repository.git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    output = {}
    for name in sorted(set(paths.split("\0")) - {""}):
        if name.startswith(".forge/local/"):
            continue
        local_path = repository.root / name
        # Validate parents without dereferencing a final symbolic link.
        repository.safe_path(Path(name).parent.as_posix())
        if local_path.is_symlink():
            value = hashlib.sha256(b"120000\0" + os.fsencode(os.readlink(local_path)))
        elif local_path.is_file():
            local_mode = b"100755" if local_path.stat().st_mode & 0o111 else b"100644"
            value = hashlib.sha256(local_mode + b"\0")
            with local_path.open("rb") as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    value.update(block)
        elif local_path.is_dir():
            oid = Repository(local_path).git("rev-parse", "HEAD").strip()
            value = hashlib.sha256(("160000:" + oid).encode())
        else:
            continue  # A deleted tracked file is absent in the candidate inventory.
        output[name] = value.hexdigest()
    return output


def classify(path: str, locations: dict[str, Any]) -> str:
    """Classify relevance without requiring any particular build system."""
    if path in {location["file"] for location in locations.values()}:
        return "modeled"
    if path.startswith(("legacy/", "future-updates/")):
        return "archived"
    if path.startswith((".github/", ".gitlab/", "skills/", ".agents/", ".claude/")):
        return "policy"
    if path.startswith(("contracts/", ".forge/")):
        return "contract"
    if path.endswith((".test.ts", ".test.tsx", ".spec.ts")) or "/tests/" in "/" + path:
        return "test"
    if Path(path).name in {"Makefile", "package.json", "pyproject.toml", "AGENTS.md", "CLAUDE.md"}:
        return "tooling"
    return "unmapped"
