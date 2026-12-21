"""Customer-owned persistent observation and native-agent incident supervision."""

import fcntl
import os
import signal
import threading
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .common import CliError, digest, now, read_object, redact, safe
from .file_records import Records, locked
from .file_records import identity as record_identity
from .incidents import event, record_sample
from .maintenance_config import settings
from .maintenance_workflow import operation, prepare_fix


def status(root: Path) -> dict[str, Any]:
    """Expose bounded incident/review data and distinguish stale runner heartbeat."""
    value = settings(root)
    directory = safe(root, ".forge/local/maintenance")
    worker = Records(directory / "control").get("runner") or {"state": "stopped"}
    if worker.get("heartbeat"):
        age = (datetime.now(UTC) - datetime.fromisoformat(worker["heartbeat"])).total_seconds()
        if age > 30 and worker["state"] == "running":
            worker = {**worker, "state": "unknown"}
    incidents = sorted(
        Records(directory / "incidents").all(), key=lambda r: r["updated_at"], reverse=True
    )[:100]
    events = sorted(Records(directory / "events").all(), key=lambda r: r["at"], reverse=True)[:100]
    from .maintenance_review import listing

    return {
        "available": True,
        "settings": value,
        "digest": digest(value),
        "runner": worker,
        "incidents": incidents,
        "events": events,
        "reviews": listing(root),
    }


def review_artifact(root: Path, incident: str, stage: str, name: str) -> Path:
    """Resolve only a registered, hash-checked artifact belonging to this proposal."""
    from .maintenance_review import artifact as retained_artifact
    from .maintenance_review import records
    from .test_reports import artifact

    if records(root).get(record_identity(incident)) is not None:
        return retained_artifact(root, incident, stage, name)

    job = safe(root, ".forge/local/maintenance/candidates/" + record_identity(incident))
    packet = read_object(safe(job, "review.json"))
    matches = [r for r in packet["runs"] if r["stage"] == stage]
    if len(matches) != 1 or matches[0].get("tree") not in {"baseline", "candidate"}:
        raise CliError("Unknown maintenance evidence stage")
    row = matches[0]
    if name not in row.get("artifacts", []):
        raise CliError("Unknown maintenance artifact")
    return artifact(safe(job, row["tree"]), row["id"], name)


# @forge:code
# id: supervise_maintenance_runner
# name: Supervise maintenance runner
# description: Persist observations and deduplicated incident proposals independently of
#   dashboard lifetime, invoking native coding CLIs and real configured verification only.
# component: component:cli_runner
# symbol: Runner
# @forge:end
class Runner:
    """Run on a customer-owned host; process locks never replace provider approvals."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.directory = safe(root, ".forge/local/maintenance")
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.stop = threading.Event()
        self.control = Records(self.directory / "control")

    def heartbeat(self) -> None:
        """Write liveness without implying observation or business-processing health."""
        self.control.put("runner", {"state": "running", "pid": os.getpid(), "heartbeat": now()})

    def once(self) -> dict[str, Any]:
        """Perform one serialized cycle without replaying an abandoned fix."""
        with (self.directory / "runner.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as error:
                raise CliError("Another maintenance runner owns this project") from error
            try:
                return self._once()
            finally:
                self.control.put("runner", {"state": "stopped", "heartbeat": now()})

    def _once(self) -> dict[str, Any]:
        captured = settings(self.root)
        if not captured["enabled"]:
            return {"state": "disabled"}
        self.heartbeat()
        if "controller" in captured:
            controller = captured["controller"]
            run = operation(
                self.root,
                self.root,
                controller["operation"],
                controller["environment"],
                {
                    "incident": "repository-controller",
                    "stage": str(time.time_ns()),
                    "environment": controller["environment"],
                    "mode": "isolated-audit",
                    "deployment": None,
                    "configuration_digest": digest(captured),
                },
                controller.get("environment_variables", []),
            )
            if run["state"] != "succeeded":
                event(
                    self.root,
                    {
                        "id": "repository-controller",
                        "state": "controller_failed",
                        "environment": controller["environment"],
                        "revision": run["source"]["actual_sha"],
                        "detail": "Repository audit controller failed; inspect run " + run["id"],
                    },
                    "controller_failed",
                )
            return status(self.root)
        episodes = Records(self.directory / "incidents")
        dispatches = Records(self.directory / "dispatches")
        for row in episodes.all():
            if row["dispatch"] == "running":
                row.update(
                    {
                        "dispatch": "unknown",
                        "state": "blocked",
                        "updated_at": now(),
                        "detail": "Interrupted workflow; inspect native state and candidate "
                        "before retrying",
                    }
                )
                episodes.put(row["id"], row)
                event(self.root, row, "workflow_interrupted")
        for target_id, target in captured["targets"].items():
            identity = {
                "incident": "observe-" + target_id,
                "stage": str(time.time_ns()),
                "environment": target["environment"],
                "mode": "observe",
                "deployment": None,
                "configuration_digest": digest(captured),
            }
            try:
                observed = operation(
                    self.root,
                    self.root,
                    target["observe"],
                    target["environment"],
                    identity,
                    target.get("environment_variables", []),
                )
                sample = (observed.get("result") or {}).get("maintenance_observation")
                if not isinstance(sample, dict):
                    raise CliError(
                        "Observer must emit maintenance_observation with actual target identity"
                    )
                if observed["state"] != "succeeded" and sample["healthy"]:
                    raise CliError("Failed observer cannot report healthy processing")
                episode = record_sample(self.root, target_id, target, sample)
            except (ValueError, OSError, KeyError) as error:
                diagnostic = {
                    "id": "observer-" + target_id,
                    "state": "observation_unavailable",
                    "environment": target["environment"],
                    "component": target["component"],
                    "revision": None,
                    "detail": redact(str(error))[:2000],
                }
                event(self.root, diagnostic, "observer_unavailable")
                continue
            if episode.get("dispatch") != "pending":
                continue
            with locked(self.directory):
                current = episodes.get(episode["id"])
                if current is None or current["dispatch"] != "pending":
                    continue
                if dispatches.get(current["id"]) is not None:
                    current.update(
                        dispatch="unknown",
                        state="blocked",
                        updated_at=now(),
                        detail="Dispatch already reserved; inspect native state before retrying",
                    )
                    episodes.put(current["id"], current)
                    continue
                dispatches.put(current["id"], {"id": current["id"], "reserved_at": now()})
                current.update(
                    {
                        "dispatch": "running",
                        "state": "investigating",
                        "attempts": current["attempts"] + 1,
                        "updated_at": now(),
                    }
                )
                episodes.put(current["id"], current)
            try:
                packet = prepare_fix(self.root, current, captured, self.heartbeat)
                current.update(
                    {"dispatch": "completed", "state": packet["state"], "review": packet}
                )
            except (ValueError, OSError, KeyError) as error:
                current.update(
                    {"dispatch": "blocked", "state": "blocked", "detail": redact(str(error))[:2000]}
                )
                packet_path = safe(
                    self.root,
                    ".forge/local/maintenance/candidates/" + current["id"] + "/review.json",
                )
                if packet_path.is_file():
                    current["review"] = read_object(packet_path)
            except BaseException:
                current.update(
                    {
                        "dispatch": "unknown",
                        "state": "blocked",
                        "detail": "Workflow interrupted; inspect native operation history",
                    }
                )
                raise
            finally:
                current["updated_at"] = now()
                episodes.put(current["id"], current)
                event(self.root, current, "proposal_" + current["state"])
        return status(self.root)

    def run(self) -> None:
        """Remain alive independently of dashboard; native service managers own restart."""
        with (self.directory / "runner.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as error:
                raise CliError("Another maintenance runner owns this project") from error
            old_handlers = {
                s: signal.signal(s, lambda *_: self.stop.set())
                for s in (signal.SIGINT, signal.SIGTERM)
            }

            def beat() -> None:
                while not self.stop.wait(5):
                    self.heartbeat()

            thread = threading.Thread(target=beat, daemon=True)
            thread.start()
            try:
                while not self.stop.is_set():
                    self._once()
                    self.stop.wait(settings(self.root).get("interval_seconds", 60))
            finally:
                self.stop.set()
                thread.join(timeout=6)
                self.control.put("runner", {"state": "stopped", "heartbeat": now()})
                for sig, handler in old_handlers.items():
                    signal.signal(sig, handler)
