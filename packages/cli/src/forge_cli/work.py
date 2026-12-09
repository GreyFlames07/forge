"""Durable ticket management and explicit, deduplicated coding-agent handoffs."""

import hashlib
import json
import os
import re
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from .common import safe
from .file_records import Records, locked, write
from .file_records import revision as content_revision
from .project import resources


def ticket_digest(ticket: dict[str, Any]) -> str:
    """Fingerprint verification intent, excluding status and delivery bookkeeping."""
    intent = {
        key: ticket[key]
        for key in ("title", "type", "description", "model_refs", "acceptance", "verification")
    }
    intent["base_branch"] = ticket["delivery"]["base_branch"]
    return hashlib.sha256(json.dumps(intent, sort_keys=True).encode()).hexdigest()


def validate_ticket(ticket: dict[str, Any]) -> None:
    """Validate dashboard and directly edited ticket files against the same contract."""
    schema_path = Path(__file__).resolve().parents[4] / "contracts/work/ticket.schema.json"
    if not schema_path.exists():
        schema_path = resources() / "contracts/work/ticket.schema.json"
    errors = sorted(
        Draft202012Validator(json.loads(schema_path.read_text())).iter_errors(ticket),
        key=lambda e: str(e.path),
    )
    if errors:
        raise ValueError(errors[0].message)
    criteria = [item["id"] for item in ticket["acceptance"]]
    if len(criteria) != len(set(criteria)):
        raise ValueError("Acceptance criterion IDs must be unique")
    if ticket["status"] == "ready" and not criteria:
        raise ValueError("Ready tickets need acceptance criteria")


# @forge:component
# id: project_work
# name: Project Work
# description: Store versioned tickets and launch requests around existing coding agents.
# container: container:workbench_cli
# responsibilities:
# - Keep tickets separate from model records and execution evidence.
# - Reject conflicting edits and duplicate agent launches.
# @forge:end
class WorkStore:
    """Keep tickets and runtime records in independently portable JSON files."""

    def __init__(
        self,
        path: Path,
        tickets: Path | None = None,
        sessions: Path | None = None,
        legacy: Path | None = None,
    ) -> None:
        if path.suffix in {".sqlite", ".sqlite3"}:
            legacy, path = path, path.with_suffix("")
        self.path = path
        self.tickets = Records(tickets or path / "tickets")
        self.launches = Records(sessions or path / "sessions", "session")
        self.proofs = Records(path / "evidence")
        self.connectors = Records(path / "connectors")
        self.requests = Records(path / "requests")
        with locked(path):
            self._migrate(legacy)

    def _migrate(self, legacy: Path | None) -> None:
        """Read a stopped legacy database once; retain it intact for recovery."""
        marker = safe(self.path, "migration.json")
        if marker.exists() or legacy is None or not legacy.exists():
            return
        from .storage_migration import read_work

        data = read_work(legacy)
        for row in data["tickets"]:
            self.tickets.preserve(row["id"], json.loads(row["body"]))
        for row in data["launches"]:
            self.launches.preserve(row["id"], row)
            self.requests.preserve(
                row["id"],
                {key: row[key] for key in ("id", "ticket", "agent", "actor", "connector")},
            )
        for row in data["evidence"]:
            self.proofs.preserve(row["id"], json.loads(row["body"]))
        for row in data["connectors"]:
            self.connectors.preserve(hashlib.sha256(row["id"].encode()).hexdigest(), row)
        write(marker, {"version": 1, "source": str(legacy), "completed_at": time.time()})

    def _ticket(self, key: str) -> dict[str, Any] | None:
        value = self.tickets.get(key)
        if value is not None:
            validate_ticket(value)
            if value["id"] != key:
                raise ValueError("Ticket filename must match its id")
        return value

    def listing(self, actor: str = "local") -> dict[str, Any]:
        """Return file-backed tickets and caller-owned session metadata."""
        with locked(self.path):
            values = (
                [self._ticket(item["id"]) for item in self.tickets.all()]
                if isinstance(self.tickets, Records)
                else self.tickets.all()
            )
            tickets = [
                {"ticket": item, "revision": content_revision(item), "digest": ticket_digest(item)}
                for item in values
                if item is not None
            ]
            launches = sorted(
                (item for item in self.launches.all() if item["actor"] == actor),
                key=lambda item: item["created"],
                reverse=True,
            )[:100]
            launches = [
                {
                    key: item[key]
                    for key in ("id", "ticket", "agent", "state", "created", "updated", "detail")
                }
                for item in launches
            ]
            connectors = [
                {"id": item["id"], "seen": item["seen"]}
                for item in self.connectors.all()
                if item["actor"] == actor
            ]
            evidence = sorted(
                self.proofs.all(), key=lambda item: item["collected_at"], reverse=True
            )[:200]
        for run in launches:
            if run["state"] == "running" and run["updated"] < time.time() - 90:
                run["state"] = "unknown"
        return {
            "tickets": tickets,
            "launches": launches,
            "connectors": connectors,
            "evidence": evidence,
        }

    def save(self, ticket: dict[str, Any], revision: int) -> dict[str, Any]:
        """Validate and compare-and-swap a ticket; repeated identical writes are safe."""
        if type(revision) is not int or revision < 0:
            raise ValueError("Invalid ticket revision")
        validate_ticket(ticket)
        with locked(self.path):
            old = self._ticket(ticket["id"])
            if old == ticket:
                return {"ticket": ticket, "revision": content_revision(ticket)}
            if (content_revision(old) if old is not None else 0) != revision:
                raise ValueError("Ticket changed; refresh before saving your edits")
            self.tickets.put(ticket["id"], ticket)
        return {"ticket": ticket, "revision": content_revision(ticket)}

    def launch(
        self, ticket_id: str, agent: str, request_id: str, actor: str, connector: str
    ) -> str:
        """Reserve one launch, binding its request ID to the immutable ticket version."""
        if agent not in {"codex", "claude"} or not re.fullmatch(
            r"[A-Za-z0-9_-]{1,100}", request_id
        ):
            raise ValueError("Choose Codex or Claude and a valid request ID")
        with locked(self.path):
            if (
                os.environ.get("FORGE_CLOUD_WORKER_ID")
                and Path("/var/lib/forge/maintenance.json").exists()
            ):
                raise ValueError("Worker maintenance is in progress; new tasks are paused")
            previous = self.requests.get(request_id) or self.launches.get(request_id)
            if previous:
                if (
                    previous["ticket"],
                    previous["agent"],
                    previous["actor"],
                    previous["connector"],
                ) != (ticket_id, agent, actor, connector):
                    raise ValueError("Request ID already belongs to another launch")
                self.requests.put(
                    request_id,
                    {key: previous[key] for key in ("id", "ticket", "agent", "actor", "connector")},
                )
                return request_id
            ticket = self._ticket(ticket_id)
            if not ticket:
                raise ValueError("Ticket does not exist")
            if (
                ticket["status"] not in {"ready", "blocked", "in_progress"}
                or not ticket["acceptance"]
            ):
                raise ValueError("Make the ticket ready with acceptance criteria before launching")
            if any(
                item["ticket"] == ticket_id and item["state"] in {"queued", "running"}
                for item in self.launches.all()
            ):
                raise ValueError("Ticket already has a queued or running session")
            timestamp = time.time()
            payload = json.dumps(ticket, sort_keys=True)
            row = {
                "id": request_id,
                "ticket": ticket_id,
                "actor": actor,
                "connector": connector,
                "agent": agent,
                "state": "queued",
                "created": timestamp,
                "updated": timestamp,
                "detail": "",
                "payload": payload,
                "digest": hashlib.sha256(payload.encode()).hexdigest(),
            }
            self.launches.put(request_id, row)
            self.requests.put(
                request_id,
                {key: row[key] for key in ("id", "ticket", "agent", "actor", "connector")},
            )
        return request_id

    def evidence(self, value: dict[str, Any]) -> None:
        """Store explicit revision-bound normalized evidence, never an execution claim."""
        required = {
            "id",
            "ticket",
            "ticket_digest",
            "layer",
            "revision",
            "environment",
            "deployed_revision",
            "substitutes",
            "tests",
            "artifacts",
            "working_tree_digest",
            "source_clean",
            "collected_at",
        }
        if set(value) != required or value["layer"] not in {"unit", "e2e"}:
            raise ValueError("Invalid ticket evidence")
        if not isinstance(value["revision"], str) or not re.fullmatch(
            r"[a-f0-9]{40,64}", value["revision"]
        ):
            raise ValueError("Evidence needs the actual tested commit")
        if not isinstance(value["id"], str) or not re.fullmatch(
            r"[A-Za-z0-9_-]{1,100}", value["id"]
        ):
            raise ValueError("Invalid evidence identity")
        for name in ("environment", "deployed_revision", "working_tree_digest"):
            if value[name] is not None and (
                not isinstance(value[name], str) or len(value[name]) > 128
            ):
                raise ValueError("Invalid evidence metadata")
        if not isinstance(value["collected_at"], str) or len(value["collected_at"]) > 40:
            raise ValueError("Invalid evidence collection time")
        if not isinstance(value["tests"], list) or len(value["tests"]) > 10000:
            raise ValueError("Invalid test evidence")
        for test in value["tests"]:
            if (
                not isinstance(test, dict)
                or set(test) != {"id", "status", "criteria"}
                or not isinstance(test["id"], str)
                or len(test["id"]) > 1000
                or test["status"] not in {"passed", "failed", "skipped", "error"}
                or not isinstance(test["criteria"], list)
                or not all(isinstance(c, str) for c in test["criteria"])
            ):
                raise ValueError("Invalid test outcome")
        if not isinstance(value["substitutes"], list) or not all(
            isinstance(v, str) for v in value["substitutes"]
        ):
            raise ValueError("Declare substituted dependencies")
        if (
            not isinstance(value["artifacts"], dict)
            or not value["artifacts"]
            or not all(
                isinstance(v, str) and re.fullmatch(r"[a-f0-9]{64}", v)
                for v in value["artifacts"].values()
            )
        ):
            raise ValueError("Evidence needs native artifact hashes")
        if value["layer"] == "e2e" and (
            not value["environment"] or value["deployed_revision"] != value["revision"]
        ):
            raise ValueError("E2E needs an environment running the tested revision")
        if (
            not isinstance(value["source_clean"], bool)
            or not isinstance(value["ticket_digest"], str)
            or not re.fullmatch(r"[a-f0-9]{64}", value["ticket_digest"])
        ):
            raise ValueError("Invalid source or ticket identity")
        collected = datetime.fromisoformat(value["collected_at"].replace("Z", "+00:00"))
        if collected.tzinfo is None:
            raise ValueError("Evidence collection time needs a timezone")
        value = {**value, "collected_at": collected.astimezone(UTC).isoformat()}
        with locked(self.path):
            if self.tickets.get(value["ticket"]) is None:
                raise ValueError("Unknown evidence ticket")
            old = self.proofs.get(value["id"])
            if old is not None and old != value:
                raise ValueError("Evidence ID cannot be overwritten")
            self.proofs.put(value["id"], value)

    def claim(self, actor: str, connector: str) -> dict[str, Any] | None:
        """Claim once under a filesystem lock, never replaying abandoned sessions."""
        if not connector or len(connector) > 100:
            raise ValueError("Invalid connector identity")
        with locked(self.path):
            key = hashlib.sha256(connector.encode()).hexdigest()
            old = self.connectors.get(key)
            if old and old["actor"] != actor:
                raise ValueError("Connector belongs to another account")
            self.connectors.put(key, {"id": connector, "actor": actor, "seen": time.time()})
            runs = self.launches.all()
            if any(row["connector"] == connector and row["state"] == "running" for row in runs):
                return None
            queued = sorted(
                (
                    row
                    for row in runs
                    if row["actor"] == actor
                    and row["connector"] == connector
                    and row["state"] == "queued"
                ),
                key=lambda row: row["created"],
            )
            if not queued:
                return None
            row = {**queued[0], "state": "running", "updated": time.time()}
            self.launches.put(row["id"], row)
            return {**row, "ticket_data": json.loads(row["payload"])}

    def reconcile(self, run_id: str, actor: str) -> None:
        """Close a queued or stale session only after an explicit operator request."""
        with locked(self.path):
            row = self.launches.get(run_id)
            if (
                not row
                or row["actor"] != actor
                or not (
                    row["state"] == "queued"
                    or (row["state"] == "running" and row["updated"] < time.time() - 90)
                )
            ):
                raise ValueError("Only queued or stale sessions can be reconciled")
            self.launches.put(
                run_id,
                {
                    **row,
                    "state": "unknown",
                    "updated": time.time(),
                    "detail": "Operator reconciled; inspect local agent before restarting",
                },
            )

    def report(self, run_id: str, actor: str, connector: str, state: str, detail: str) -> None:
        """Record native process status without claiming verification success."""
        if (
            state not in {"running", "completed", "failed", "unknown", "cancelled"}
            or len(detail) > 4000
        ):
            raise ValueError("Invalid session report")
        with locked(self.path):
            row = self.launches.get(run_id)
            if not row or (row["actor"], row["connector"]) != (actor, connector):
                raise ValueError("Session is not owned by this connector or already finished")
            if row["state"] == state and row["detail"] == detail and state != "running":
                return
            if row["state"] != "running" and not (
                row["state"] == "unknown" and state in {"completed", "failed"}
            ):
                raise ValueError("Session is not owned by this connector or already finished")
            self.launches.put(
                run_id, {**row, "state": state, "detail": detail, "updated": time.time()}
            )

    def cancel(self, run_id: str, actor: str) -> None:
        """Request supervised cancellation without signalling an unverified process ID."""
        with locked(self.path):
            row = self.launches.get(run_id)
            if not row or row["actor"] != actor:
                raise ValueError("Session is not owned by this caller")
            if row["state"] not in {"queued", "running"}:
                raise ValueError("Only queued or running sessions can be cancelled")
            self.launches.put(
                run_id,
                {
                    **row,
                    "cancel_requested": True,
                    "updated": time.time(),
                    "state": "cancelled" if row["state"] == "queued" else "running",
                    "detail": "Cancellation requested; retained changes still need review",
                },
            )


class CloudTickets(Records):
    """Overlay worker-owned ticket edits on read-only repository ticket templates."""

    def __init__(self, directory: Path, templates: Path) -> None:
        super().__init__(directory)
        self.templates = Records(templates)

    def get(self, key: str) -> Any:
        """Prefer durable worker edits, falling back to the current source template."""
        value = super().get(key)
        return self.templates.get(key) if value is None else value

    def all(self) -> list[Any]:
        """Include templates and private edits once per stable ticket identity."""
        rows = {item["id"]: item for item in self.templates.all()}
        rows.update({item["id"]: item for item in super().all()})
        return [rows[key] for key in sorted(rows)]


def local_store(root: Path) -> WorkStore:
    """Locate private project management state outside the authored model."""
    from .common import safe

    task_root = os.environ.get("FORGE_TASK_ROOT")
    private = bool(os.environ.get("FORGE_CLOUD_WORKER_ID")) or bool(
        task_root and Path(task_root).resolve() == root.resolve()
    )
    store = WorkStore(
        safe(root, ".forge/local/work"),
        tickets=safe(root, ".forge/local/work/tickets")
        if private
        else safe(root, ".forge/tickets"),
        sessions=safe(root, ".forge/local/agent-sessions"),
        legacy=safe(root, ".forge/local/work.sqlite"),
    )
    if private:
        store.tickets = CloudTickets(
            safe(root, ".forge/local/work/tickets"), safe(root, ".forge/tickets")
        )
    return store


def migrate_cloud_tickets(root: Path) -> None:
    """Durably relocate pre-overlay untracked tickets without altering tracked templates."""
    import subprocess

    from .checkout import checkout_guard

    if not os.environ.get("FORGE_CLOUD_WORKER_ID"):
        raise ValueError("Cloud ticket migration requires a worker")
    with checkout_guard(root, blocking=True):
        result = subprocess.run(
            [
                "git",
                "-C",
                str(root),
                "ls-files",
                "--others",
                "--exclude-standard",
                "-z",
                "--",
                ".forge/tickets/",
            ],
            capture_output=True,
            timeout=10,
            check=True,
        )
        store = local_store(root)
        with locked(store.path):
            for relative in result.stdout.decode().split("\0"):
                if not relative or not relative.endswith(".json"):
                    continue
                source = safe(root, relative)
                value = json.loads(source.read_text())
                validate_ticket(value)
                if source.stem != value["id"]:
                    raise ValueError("Ticket identity does not match its filename")
                Records(store.tickets.directory).preserve(value["id"], value)
                source.unlink()  # Durable private preservation succeeded under the writer lease.


def dispatch(store: WorkStore, value: dict[str, Any], actor: str = "local") -> dict[str, Any]:
    """Expose the same validated ticket operations locally and in the cloud."""
    action = value.get("action", "list")
    if action == "cancel":
        store.cancel(value["id"], actor)
        return {"recorded": True}
    if action == "reconcile":
        store.reconcile(value["id"], actor)
        return {"recorded": True}
    if action == "evidence":
        store.evidence(value["evidence"])
        return {"recorded": True}
    if action == "save":
        return store.save(value["ticket"], value["revision"])
    if action == "launch":
        return {
            "id": store.launch(
                value["ticket_id"],
                value["agent"],
                value["request_id"],
                actor,
                value.get("connector", "local"),
            )
        }
    if action == "claim":
        return {"launch": store.claim(actor, value["connector"])}
    if action == "report":
        store.report(
            value["id"], actor, value["connector"], value["state"], value.get("detail", "")
        )
        return {"recorded": True}
    if action != "list":
        raise ValueError("Unknown work action")
    return store.listing(actor)


def attach_evidence(
    root: Path,
    ticket_id: str,
    run_id: str,
    layer: str,
    deployed: str | None,
    substitutes: list[str],
) -> dict[str, Any]:
    """Link a validated native result already imported through the execution contract."""
    from .store import Store

    store = local_store(root)
    with locked(store.path):
        row = store.tickets.get(ticket_id)
    if not row:
        raise ValueError("Unknown ticket")
    from .common import safe

    runs = Store(root)
    run = runs.get(run_id)
    result = run.get("result", {})
    for name, expected in result.get("artifact_sha256", {}).items():
        with safe(runs.directory(run_id), name).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError("Native evidence artifact changed after import")
    value = {
        "id": run_id + "-" + layer,
        "ticket": ticket_id,
        "ticket_digest": ticket_digest(row),
        "layer": layer,
        "revision": result.get("actual_sha"),
        "working_tree_digest": result.get("working_tree_digest"),
        "source_clean": (run["source"]["dirty"] is False)
        if "dirty" in run["source"]
        else result.get("source_clean") is True,
        "collected_at": result.get("collected_at"),
        "environment": result.get("environment"),
        "deployed_revision": deployed,
        "substitutes": substitutes,
        "artifacts": result.get("artifact_sha256", {}),
        "tests": [
            {"id": t["id"], "status": t["status"], "criteria": t.get("criteria", [])}
            for t in result.get("tests", [])
        ],
    }
    store.evidence(value)
    return value
