"""Retain bounded, read-only proposal source and evidence for dashboard review."""

import hashlib
import os
import re
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from .common import CliError, digest, now, safe, validate_contract
from .file_records import Records, identity
from .test_reports import artifact as run_artifact


def git(root: Path, *arguments: str, limit: int = 1_000_000) -> tuple[str, bool]:
    """Read bounded Git output without external diff drivers or executing source."""
    with tempfile.TemporaryFile() as output:
        result = subprocess.run(
            ["git", "--literal-pathspecs", "-C", str(root), *arguments],
            stdout=output,
            stderr=subprocess.DEVNULL,
            timeout=30,
            check=False,
        )
        if result.returncode:
            raise CliError("Proposal Git revisions are unavailable")
        output.seek(0)
        data = output.read(limit + 1)
    return data[:limit].decode("utf-8", errors="replace"), len(data) > limit


def retain(path: Path, data: bytes) -> None:
    """Publish private artifact bytes atomically before their review metadata."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
            temporary.replace(path)
            descriptor = os.open(path.parent, os.O_RDONLY)
            try:
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
        finally:
            temporary.unlink(missing_ok=True)


def records(root: Path) -> Records:
    """Locate private retained review documents beneath this project."""
    return Records(safe(root, ".forge/local/maintenance/reviews"))


# @forge:code
# id: retain_maintenance_review
# name: Retain maintenance review
# description: Capture immutable Git changes, bounded source and hash-checked native evidence
#   for read-only dashboard review independently of temporary deployment/worktree lifetime.
# component: component:project_work
# symbol: archive
# @forge:end
def archive(
    root: Path, source: Path, packet: dict[str, Any], label: str = "Maintenance proposal"
) -> dict[str, Any]:
    """Retain one proposal; importing evidence never changes approval or deployment state."""
    baseline, candidate = packet["baseline"], packet["candidate"]
    if any(
        not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", value) for value in (baseline, candidate)
    ):
        raise CliError("Review requires exact baseline and candidate commits")
    imported = root.resolve() != source.resolve()
    key = (
        "IMP-" + digest({"source": str(source.resolve()), "candidate": candidate})[:20]
        if imported
        else identity(packet["incident"])
    )
    previous = records(root).get(key)
    if previous and previous["packet"]["candidate"] != candidate:
        raise CliError("Review identity belongs to another candidate")
    patch, truncated = git(
        source, "diff", "--no-ext-diff", "--no-textconv", "--no-renames", baseline, candidate, "--"
    )
    names, paths_truncated = git(
        source,
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--name-only",
        "-z",
        baseline,
        candidate,
        "--",
    )
    paths = names.split("\0")[:-1]
    files = []
    budget = 2_000_000
    for name in paths[:100]:
        size, _ = (
            git(source, "cat-file", "-s", f"{candidate}:{name}", limit=100)
            if git(source, "ls-tree", candidate, "--", name, limit=1000)[0]
            else ("0", False)
        )
        content, omitted = "", ""
        if int(size.strip() or 0) > min(128_000, budget):
            omitted = "File exceeds review preview limit; inspect the candidate in Git."
        elif not size.strip() or size.strip() == "0":
            omitted = "Empty or deleted file."
        else:
            content, clipped = git(source, "show", f"{candidate}:{name}", limit=128_000)
            budget -= len(content.encode())
            if "\0" in content or clipped:
                content, omitted = "", "Binary or oversized source; inspect the candidate in Git."
        files.append({"path": name, "content": content, "omitted": omitted})
    artifact_hashes = {}
    warnings = []
    remaining = 25_000_000
    job = safe(source, ".forge/local/maintenance/candidates/" + identity(packet["incident"]))
    for row in packet.get("runs", []):
        stage = identity(row["stage"])
        tree = row.get("tree")
        if tree not in {"baseline", "candidate"}:
            raise CliError("Invalid proposal evidence tree")
        for name in row.get("artifacts", []):
            relative = stage + "/" + name
            destination = safe(
                root, ".forge/local/maintenance/review-artifacts/" + key + "/" + relative
            )
            try:
                original = run_artifact(safe(job, tree), row["id"], name)
                if original.stat().st_size > remaining:
                    warnings.append(relative + ": exceeds retained evidence limit")
                    continue
                data = original.read_bytes()
                remaining -= len(data)
                retain(destination, data)
                artifact_hashes[relative] = hashlib.sha256(data).hexdigest()
            except (ValueError, OSError) as error:
                warnings.append(relative + ": " + str(error))
    value = {
        "schema_version": "1.0.0",
        "id": key,
        "label": label[:120],
        "imported": imported,
        "captured_at": now(),
        "packet": packet,
        "diff": patch,
        "diff_truncated": truncated,
        "files": files,
        "files_truncated": paths_truncated or len(paths) > 100,
        "artifact_sha256": artifact_hashes,
        "warnings": warnings,
    }
    validate_contract(value, "maintenance-review")
    records(root).put(key, value)
    return summary(value)


def summary(value: dict[str, Any]) -> dict[str, Any]:
    """Return source-labelled metadata without eagerly loading all code into the UI."""
    return {key: value[key] for key in ("id", "label", "imported", "captured_at")} | {
        "candidate": value["packet"]["candidate"],
        "state": value["packet"]["state"],
    }


def listing(root: Path) -> list[dict[str, Any]]:
    """List bounded retained proposals, including explicit imported demonstrations."""
    collection = records(root)
    paths = sorted(
        collection.directory.glob("*.json"), key=lambda path: path.stat().st_mtime, reverse=True
    )[:100]
    return [summary(collection.get(path.stem)) for path in paths]


def detail(root: Path, key: str) -> dict[str, Any]:
    """Read only a registered local review, never caller-supplied filesystem paths."""
    value = records(root).get(identity(key))
    if value is None:
        raise CliError("Review is unavailable; capture the proposal before removing its source")
    validate_contract(value, "maintenance-review")
    if value["id"] != key:
        raise CliError("Review identity does not match its record")
    return value


def artifact(root: Path, key: str, stage: str, name: str) -> Path:
    """Resolve retained evidence and reject tampering, traversal and missing files."""
    value = detail(root, key)
    relative = identity(stage) + "/" + name
    expected = value["artifact_sha256"].get(relative)
    if not expected:
        raise CliError("Unknown retained review artifact")
    path = safe(root, ".forge/local/maintenance/review-artifacts/" + identity(key) + "/" + relative)
    if (
        path.stat().st_size > 25_000_000
        or hashlib.sha256(path.read_bytes()).hexdigest() != expected
    ):
        raise CliError("Review artifact changed after capture")
    return path
