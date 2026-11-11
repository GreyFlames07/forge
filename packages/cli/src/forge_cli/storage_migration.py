"""Read-only compatibility for pre-file-store SQLite data; never create a database."""

import sqlite3
from pathlib import Path
from typing import Any


def _read(path: Path, tables: tuple[str, ...]) -> dict[str, list[dict[str, Any]]]:
    """Snapshot a stopped legacy database and close it even when validation fails."""
    if path.is_symlink():
        raise ValueError("Refusing symlinked legacy database")
    connection = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("BEGIN")
        return {
            table: [dict(row) for row in connection.execute('SELECT * FROM "' + table + '"')]
            for table in tables
        }
    finally:
        connection.close()


# @forge:code
# id: migrate_legacy_work_records
# name: Migrate Legacy Work Records
# description: Read a stopped legacy database without altering its original records.
# component: component:project_work
# @forge:end
def read_work(path: Path) -> dict[str, list[dict[str, Any]]]:
    """Preserve ticket records; require active agents to finish before upgrading."""
    result = _read(path.absolute(), ("tickets", "launches", "evidence", "connectors"))
    if any(row["state"] == "running" for row in result["launches"]):
        raise ValueError("Finish or reconcile running agents with the old version before migration")
    return result


def read_runs(path: Path) -> list[dict[str, Any]]:
    """Read native run envelopes from a prior database."""
    import json

    rows = _read(path.absolute(), ("runs",))["runs"]
    if any(json.loads(row["payload"])["state"] in {"running", "queued"} for row in rows):
        raise ValueError("Finish or reconcile active script runs before migration")
    return rows
