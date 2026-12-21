"""Portable per-run records and durable request reservations."""

import hashlib
import json
from pathlib import Path
from typing import Any

from .common import CliError, now, safe
from .file_records import Records, locked, write

TERMINAL = {"succeeded", "failed", "cancelled", "timed-out"}


# @forge:component
# id: cli_run_store
# name: CLI Run Store
# description: Persist portable run records and reserve request identifiers under filesystem locks.
# container: container:workbench_cli
# responsibilities:
# - Atomically reserve request identifiers.
# @forge:end
class Store:
    """Use one metadata document beside each run's reports and artifacts."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.control = safe(root, ".forge/local/run-store")
        self.records = Records(safe(root, ".forge/local/runs"), "run")
        self.requests = Records(safe(root, ".forge/local/run-requests"))
        with locked(self.control):
            legacy = safe(root, ".forge/local/runs.sqlite3")
            marker = safe(self.control, "migration.json")
            if legacy.exists() and not marker.exists():
                from .storage_migration import read_runs

                for row in read_runs(legacy):
                    record = {
                        "run": json.loads(row["payload"]),
                        "request": row["request"],
                        "fingerprint": row["fingerprint"],
                    }
                    self.records.preserve(row["id"], record)
                    if row["request"] is not None:
                        self.requests.preserve(
                            self._key(row["request"]),
                            {"id": row["id"], "fingerprint": row["fingerprint"]},
                        )
                write(marker, {"version": 1, "source": str(legacy), "completed_at": now()})

    @staticmethod
    def _key(request: str) -> str:
        return hashlib.sha256(request.encode()).hexdigest()

    def reserve(self, run: dict[str, Any], request: str, fingerprint: str) -> dict[str, Any]:
        """Reserve once; retained tombstones prevent replay after run archival."""
        with locked(self.control):
            key = self._key(request)
            prior = self.requests.get(key)
            if not prior:
                # Recover interruption between the run record and reservation writes.
                prior = next(
                    (
                        {"id": row["run"]["id"], "fingerprint": row["fingerprint"]}
                        for row in self.records.all()
                        if row["request"] == request
                    ),
                    None,
                )
            if prior:
                if prior["fingerprint"] != fingerprint:
                    raise CliError("Request ID was already used with different execution inputs")
                self.requests.put(key, prior)
                return self.get(prior["id"])
            if self.records.get(run["id"]) is not None:
                raise CliError("Run identity already exists")
            self.records.put(
                run["id"], {"run": run, "request": request, "fingerprint": fingerprint}
            )
            self.requests.put(key, {"id": run["id"], "fingerprint": fingerprint})
            return run

    def get(self, run_id: str) -> dict[str, Any]:
        """Read a known run, reporting archived records instead of replaying them."""
        row = self.records.get(run_id)
        if row is None:
            raise CliError("Run not found (it may have been archived)")
        return dict(row["run"])

    def update(self, run_id: str, **changes: Any) -> dict[str, Any]:
        """Atomically replace metadata while retaining request identity."""
        with locked(self.control):
            row = self.records.get(run_id)
            if row is None:
                raise CliError("Run not found")
            run = {**row["run"], **changes, "updated_at": now()}
            self.records.put(run_id, {**row, "run": run})
            return run

    def list(self) -> list[dict[str, Any]]:
        """Read portable run records, newest first."""
        with locked(self.control):
            return sorted(
                (row["run"] for row in self.records.all()),
                key=lambda row: row.get("created_at", row.get("id", "")),
                reverse=True,
            )

    def directory(self, run_id: str) -> Path:
        """Return the run directory containing metadata and native artifacts."""
        directory = self.records.path(run_id).parent
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        return directory

    def close(self) -> None:
        """Retain a uniform lifecycle API; files are closed after each operation."""


# @forge:code
# id: persist_cli_runs
# name: Persist Cli Runs
# description: Reserve idempotent requests transactionally and persist local process results.
# component: component:cli_run_store
# @forge:end

# @forge:storage
# id: execution_run_store
# name: Execution Run Store
# description: Observed persistence used by execution run.
# entity: entity:execution_run
# owner: component:cli_run_store
# store: container:workbench_cli
# kind: filesystem
# location:
#   path: .forge/local/runs/*/run.json
# access_patterns:
# - Reserve request with a filesystem lock and retained request record.
# - Preserve run history without controlling deployment locks.
# @forge:end
