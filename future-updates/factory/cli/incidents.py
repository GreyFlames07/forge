"""Durable incident episodes and deterministic, freshness-bound alert rules."""

import math
import statistics
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .common import CliError, digest, now, redact, safe, validate_contract
from .file_records import Records, locked


# @forge:code
# id: correlate_maintenance_incidents
# name: Correlate maintenance incidents
# description: Deduplicate observation episodes, bound anomaly baselines and record
#   sanitized revision-linked events without interpreting liveness as business health.
# component: component:project_work
# symbol: record_sample
# @forge:end
def record_sample(
    root: Path, target_id: str, target: dict[str, Any], sample: dict[str, Any]
) -> dict[str, Any]:
    """Record a sample once; repeated/concurrent failures cannot duplicate a fix."""
    validate_contract(sample, "maintenance-sample")
    if (sample["environment"], sample["component"]) != (target["environment"], target["component"]):
        raise CliError("Observation belongs to another environment or component")
    observed = datetime.fromisoformat(sample["observed_at"].replace("Z", "+00:00"))
    if observed.tzinfo is None:
        raise CliError("Observation time needs a timezone")
    age = (datetime.now(UTC) - observed).total_seconds()
    if age < -5 or age > target.get("stale_after_seconds", 300):
        raise CliError("Observation is stale or in the future")
    if any(not math.isfinite(v) for v in sample["signals"].values()):
        raise CliError("Observation signals must be finite")
    directory = safe(root, ".forge/local/maintenance")
    states, episodes = Records(directory / "targets"), Records(directory / "incidents")
    key = digest({"target": target_id, "configuration": target})
    with locked(directory):
        state = states.get(key) or {"samples": [], "failures": 0, "successes": 0, "incident": None}
        # Reserve identity before publishing a second file. Recover this intent after
        # interruption rather than allocating another incident for the same failure.
        if state.get("pending_episode"):
            reserved = state["pending_episode"]
            if episodes.get(reserved["id"]) is None:
                episodes.put(reserved["id"], reserved)
            del state["pending_episode"]
            states.put(key, state)
        if state["samples"] and observed <= datetime.fromisoformat(
            state["samples"][-1]["observed_at"].replace("Z", "+00:00")
        ):
            return episodes.get(state["incident"]) if state["incident"] else {"state": "duplicate"}
        reasons = [] if sample["healthy"] else ["unhealthy"]
        for signal, limit in target.get("signal_limits", {}).items():
            if signal not in sample["signals"]:
                reasons.append("signal_missing:" + signal)
            elif sample["signals"][signal] > limit:
                reasons.append("signal_limit:" + signal)
        anomaly = target.get("anomaly")
        baseline = "not_configured"
        if anomaly:
            signal, size = anomaly["signal"], anomaly["samples"]
            values = [
                s["signals"][signal]
                for s in state["samples"]
                if signal in s["signals"]
                and s["healthy"]
                and s["revision"] == sample["revision"]
                and (
                    observed - datetime.fromisoformat(s["observed_at"].replace("Z", "+00:00"))
                ).total_seconds()
                <= target.get("stale_after_seconds", 300)
            ][-size:]
            baseline = "insufficient"
            if signal in sample["signals"] and len(values) == size:
                baseline = "established"
                median = statistics.median(values)
                if median > 0 and sample["signals"][signal] > median * anomaly["factor"]:
                    reasons.append("anomaly:" + signal)
        state["samples"] = (state["samples"] + [{**sample, "healthy": not reasons}])[-100:]
        state["failures"] = state["failures"] + 1 if reasons else 0
        state["successes"] = 0 if reasons else state["successes"] + 1
        episode = episodes.get(state["incident"]) if state["incident"] else None
        if not episode and state["failures"] >= target.get("consecutive_failures", 3):
            episode = {
                "id": "INC-" + uuid.uuid4().hex[:16],
                "state": "detected",
                "target": target_id,
                "created_at": now(),
                "dispatch": "pending",
                "attempts": 0,
                "revision": sample["revision"],
                "environment": sample["environment"],
                "component": sample["component"],
                "configuration_digest": key,
                "verification": target["verification"],
            }
            state["incident"] = episode["id"]
        if episode:
            episode.update(
                {"updated_at": now(), "latest": sample, "reasons": reasons, "baseline": baseline}
            )
            if state["successes"] >= target.get("recovery_samples", 2):
                episode["observed_recovered_at"] = now()
                # Observation recovery does not approve or merge an in-flight fix.
                if episode["dispatch"] == "pending":
                    episode["state"] = "observed_recovered"
                    episode["dispatch"] = "not_needed"
                state["incident"] = None
            state["pending_episode"] = episode
            states.put(key, state)
            episodes.put(episode["id"], episode)
            del state["pending_episode"]
            event(root, episode, "observation_failure" if reasons else "observation_recovery")
        states.put(key, state)
    return episode or {"state": "observing", "failures": state["failures"], "baseline": baseline}


def event(root: Path, incident: dict[str, Any], code: str) -> None:
    """Persist one structured sanitized local log event, without raw provider payloads."""
    directory = safe(root, ".forge/local/maintenance/events")
    value = {
        "id": uuid.uuid4().hex,
        "code": code,
        "incident": incident["id"],
        "at": now(),
        "environment": incident.get("environment"),
        "component": incident.get("component"),
        "revision": incident.get("revision"),
        "state": incident["state"],
        "detail": redact(str(incident.get("detail", "")))[:2000],
    }
    Records(directory).put(value["id"], value)
