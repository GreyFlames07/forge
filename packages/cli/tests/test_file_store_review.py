"""Independent raw-record migration, conflict and replay regressions."""

import json
import sqlite3
from pathlib import Path

import pytest
from test_work import ticket

from forge_cli.file_records import Records
from forge_cli.work import WorkStore


# @forge:test_case
# id: independent_raw_record_migration
# symbol: test_session_retry_repairs_tombstone_before_archive
# name: Independent Raw Record Migration
# description: Interrupt migration and request reservations, retain legacy bytes, and verify
#   direct-edit conflicts, replay protection and symlink rejection against real files.
# verifies:
# - criterion: criterion:portable_work_records
#   description: Preserve records and duplicate protection through migration and archival.
# - criterion: criterion:maintenance_json_authority
#   description: Repair an interrupted JSON request reservation and retain replay protection
#     after its session record is archived.
# @forge:end
def test_session_retry_repairs_tombstone_before_archive(tmp_path: Path) -> None:
    """A crash after session write must not permit replay following later archival."""
    store = WorkStore(tmp_path / "work")
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "request", "local", "local")
    store.requests.path("request").unlink()  # interrupted reservation write
    store.launch("WORK-1", "codex", "request", "local", "local")
    store.launches.path("request").unlink()  # subsequently archived session
    store.launch("WORK-1", "codex", "request", "local", "local")
    assert store.claim("local", "local") is None


def test_direct_edit_invalidates_previously_loaded_revision(tmp_path: Path) -> None:
    """An editor modification survives a stale dashboard save attempt."""
    store = WorkStore(tmp_path / "work")
    original = ticket()
    saved = store.save(original, 0)
    edited = {**original, "title": "Edited outside dashboard"}
    store.tickets.path("WORK-1").write_text(json.dumps(edited))
    with pytest.raises(ValueError, match="changed"):
        store.save({**original, "title": "Stale dashboard edit"}, saved["revision"])
    assert store.listing()["tickets"][0]["ticket"] == edited


def test_symlink_record_directory_cannot_read_or_write_outside(tmp_path: Path) -> None:
    """A redirected session folder cannot leak or replace an external record."""
    outside = tmp_path / "outside"
    outside.mkdir()
    secret = outside / "session.json"
    secret.write_text('{"private": true}')
    directory = tmp_path / "sessions"
    directory.mkdir()
    (directory / "run").symlink_to(outside, target_is_directory=True)
    records = Records(directory, "session")
    with pytest.raises(ValueError):
        records.get("run")
    with pytest.raises(ValueError):
        records.put("run", {"private": False})
    assert json.loads(secret.read_text()) == {"private": True}


# @forge:test_case
# id: interrupted_json_migration_preservation
# symbol: test_interrupted_migration_resumes_without_changing_original
# name: Interrupted JSON migration preservation
# description: Interrupt the completion-marker write while migrating a populated SQLite
#   store, then resume into JSON and verify the original bytes and ticket are preserved.
# verifies:
# - criterion: criterion:maintenance_json_authority
#   description: An interrupted migration retains its original data and resumes safely.
# @forge:end
def test_interrupted_migration_resumes_without_changing_original(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Failure before completion marker cannot expose an active partial store."""
    import forge_cli.work as module

    legacy = tmp_path / "work.sqlite"
    with sqlite3.connect(legacy) as db:
        db.executescript("""
            CREATE TABLE tickets (id TEXT, version INTEGER, body TEXT);
            CREATE TABLE launches (id TEXT, state TEXT);
            CREATE TABLE evidence (id TEXT, body TEXT);
            CREATE TABLE connectors (id TEXT, actor TEXT, seen REAL);
        """)
        db.execute("INSERT INTO tickets VALUES (?,?,?)", ("WORK-1", 1, json.dumps(ticket())))
    original = legacy.read_bytes()
    write = module.write

    def interrupted(path: Path, value: object) -> None:
        raise OSError("Simulated interruption before completion marker")

    monkeypatch.setattr(module, "write", interrupted)
    with pytest.raises(OSError, match="interruption"):
        WorkStore(legacy)
    assert not (tmp_path / "work/migration.json").exists()
    assert legacy.read_bytes() == original
    monkeypatch.setattr(module, "write", write)
    store = WorkStore(legacy)
    assert store.listing()["tickets"][0]["ticket"] == ticket()
    assert (tmp_path / "work/migration.json").is_file()
    assert legacy.read_bytes() == original


def test_concurrent_ticket_launch_and_claim_has_one_effect(tmp_path: Path) -> None:
    """Independent store handles reserve and claim exactly one shared session."""
    from concurrent.futures import ThreadPoolExecutor

    directory = tmp_path / "work"
    WorkStore(directory).save(ticket(), 0)

    def launch(_: int) -> str:
        return WorkStore(directory).launch("WORK-1", "codex", "request", "local", "local")

    def claim(_: int) -> object:
        return WorkStore(directory).claim("local", "local")

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert list(pool.map(launch, range(8))) == ["request"] * 8
        claimed = list(pool.map(claim, range(8)))
    assert sum(row is not None for row in claimed) == 1
    assert len(WorkStore(directory).listing()["launches"]) == 1


def test_archived_script_run_does_not_replay_request(tmp_path: Path) -> None:
    """Removing completed report folders preserves execution request deduplication."""
    from forge_cli.common import CliError
    from forge_cli.store import Store

    store = Store(tmp_path)
    run = {"id": "first", "state": "succeeded"}
    store.reserve(run, "original-request", "fingerprint")
    store.records.path("first").unlink()
    with pytest.raises(CliError, match="archived"):
        store.reserve({"id": "second", "state": "queued"}, "original-request", "fingerprint")
    assert store.records.get("second") is None


@pytest.mark.parametrize("artifact", ["run.json", "./run.json"])
def test_import_cannot_replace_portable_run_metadata(
    root: Path, tmp_path: Path, artifact: str
) -> None:
    """Native artifacts cannot overwrite the file-store envelope under either spelling."""
    from test_evidence_import import external_report

    from forge_cli.common import CliError
    from forge_cli.evidence import import_evidence
    from forge_cli.store import Store

    directory = tmp_path / "external"
    result = external_report(root, directory)
    result["artifacts"] = [artifact]
    (directory / "run.json").write_text('{"payload": "native artifact, not store metadata"}')
    (directory / "result.json").write_text(json.dumps(result))
    with pytest.raises(CliError, match="reserved"):
        import_evidence(root, directory)
    assert Store(root).list() == []
