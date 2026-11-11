"""Verify legacy run export preserves data and refuses unsafe cutover."""

import json
import sqlite3
from pathlib import Path

import pytest

from forge_cli.file_records import Records
from forge_cli.store import Store


def legacy(root: Path, run: dict) -> Path:
    """Create a prior-version database with one real run record."""
    path = root / ".forge/local/runs.sqlite3"
    path.parent.mkdir(parents=True)
    with sqlite3.connect(path) as db:
        db.execute(
            "CREATE TABLE runs (id TEXT PRIMARY KEY, request TEXT, fingerprint TEXT, payload TEXT)"
        )
        db.execute(
            "INSERT INTO runs VALUES (?,?,?,?)",
            (run["id"], "request", "fingerprint", json.dumps(run)),
        )
    return path


# @forge:test_case
# id: portable_file_migration
# name: Portable File Migration
# description: Preserve native artifacts and database bytes while rejecting active or conflicting
#   migrations and retaining archival deduplication.
# verifies:
# - criterion: criterion:portable_work_records
#   description: Preserve prior records without overwriting original data or active work.
# @forge:end
def test_run_migration_preserves_original_and_artifacts(tmp_path: Path) -> None:
    run = {"id": "run-one", "state": "succeeded", "result": {"artifacts": ["report.txt"]}}
    path = legacy(tmp_path, run)
    original = path.read_bytes()
    artifact = tmp_path / ".forge/local/runs/run-one/report.txt"
    artifact.parent.mkdir(parents=True)
    artifact.write_text("native evidence")
    store = Store(tmp_path)
    assert store.get("run-one") == run
    assert path.read_bytes() == original
    assert artifact.read_text() == "native evidence"
    assert Store(tmp_path).list() == [run]
    store.records.path("run-one").unlink()
    assert Store(tmp_path).list() == []  # marker prevents resurrection from legacy database


def test_active_legacy_run_requires_quiescence(tmp_path: Path) -> None:
    path = legacy(tmp_path, {"id": "active", "state": "running"})
    with pytest.raises(ValueError, match="active"):
        Store(tmp_path)
    assert path.exists()
    assert not (tmp_path / ".forge/local/run-store/migration.json").exists()


def test_destination_conflict_never_overwrites_file(tmp_path: Path) -> None:
    legacy(tmp_path, {"id": "same", "state": "succeeded"})
    records = Records(tmp_path / ".forge/local/runs", "run")
    record = {
        "run": {"id": "same", "state": "failed"},
        "request": "request",
        "fingerprint": "fingerprint",
    }
    records.put("same", record)
    with pytest.raises(ValueError, match="conflicts"):
        Store(tmp_path)
    assert records.get("same") == record
    assert not (tmp_path / ".forge/local/run-store/migration.json").exists()
