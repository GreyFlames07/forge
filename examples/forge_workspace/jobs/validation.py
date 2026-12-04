"""Executable local delivery policies; these helpers make no network requests."""

from collections.abc import Iterable
from dataclasses import dataclass, replace


# @forge:component
# id: validation_policy
# name: Verification retry policy
# description: Local example logic. Production transport and deployment are not implemented.
# container: container:worker
# responsibilities:
# - Bound delivery retries and preserve terminal outcomes.
# - Do not equate runner acceptance with completed verification.
# @forge:end
# @forge:data_structure
# id: validation_record
# name: Verification attempt record
# description: Local domain representation used by the executable example.
# component: component:validation_policy
# entity: entity:delivery
# kind: record
# definition:
#   fields:
#   - name: id
#     type: string
#     required: true
#   - name: project
#     type: string
#     required: true
#   - name: state
#     type: string
#     required: true
#   - name: attempts
#     type: integer
#     required: true
# @forge:end
@dataclass(frozen=True)
class ValidationJob:
    """Local delivery attempt state, without credentials or message bodies."""

    id: str
    project: str
    state: str = "pending"
    attempts: int = 0


# @forge:code
# id: record_attempt
# name: Record verification attempt
# description: Enforce scope and a three-attempt limit; accepted and failed jobs are terminal.
# component: component:validation_policy
# symbol: record_attempt
# @forge:end
def record_attempt(
    job: ValidationJob, project: str, accepted: bool, permanent_failure: bool = False
) -> ValidationJob:
    """Record one outcome without running a command or claiming it passed."""
    if project != job.project:
        raise PermissionError("Job unavailable")
    if job.state not in {"pending", "retry"}:
        raise ValueError("Job is terminal")
    attempts = job.attempts + 1
    state = (
        "accepted"
        if accepted
        else "failed"
        if permanent_failure or attempts >= 3
        else "retry"
    )
    return replace(job, attempts=attempts, state=state)


# @forge:component
# id: context_policy
# name: Context policy
# description: Local example logic. Production transport and deployment are not implemented.
# container: container:worker
# responsibilities:
# - Select only published records in the requested project.
# - Keep ordering deterministic and exclude withdrawn content.
# @forge:end
# @forge:code
# id: select_context
# name: Select context notes
# description: Select published records for exactly one project and sort by note ID.
# component: component:context_policy
# symbol: select_context
# @forge:end
def select_context(
    notes: Iterable[dict[str, object]], project: str
) -> list[dict[str, object]]:
    """Return scoped published note copies for a caller-supplied time window."""
    if not project.strip():
        raise ValueError("Project is required")
    selected = [
        dict(note)
        for note in notes
        if note.get("project") == project and note.get("state") == "published"
    ]
    return sorted(selected, key=lambda note: int(str(note["id"])))
