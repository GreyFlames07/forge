"""Executable local delivery policies; these helpers make no network requests."""

from collections.abc import Iterable
from dataclasses import dataclass, replace


# @forge:component
# id: delivery_policy
# name: Delivery policy
# description: Local example logic. Production transport and deployment are not implemented.
# container: container:worker
# responsibilities:
# - Bound delivery retries and preserve terminal outcomes.
# - Do not equate provider acceptance with recipient receipt.
# @forge:end
# @forge:data_structure
# id: delivery_record
# name: Delivery record
# description: Local domain representation used by the executable example.
# component: component:delivery_policy
# entity: entity:delivery
# kind: record
# definition:
#   fields:
#   - name: id
#     type: string
#     required: true
#   - name: organization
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
class Delivery:
    """Local delivery attempt state, without credentials or message bodies."""

    id: str
    organization: str
    state: str = "pending"
    attempts: int = 0


# @forge:code
# id: record_attempt
# name: Record delivery attempt
# description: Enforce scope and a three-attempt limit; accepted and failed jobs are terminal.
# component: component:delivery_policy
# symbol: record_attempt
# @forge:end
def record_attempt(
    job: Delivery, organization: str, accepted: bool, permanent_failure: bool = False
) -> Delivery:
    """Record one outcome without sending a message or claiming receipt."""
    if organization != job.organization:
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
# id: digest_policy
# name: Digest policy
# description: Local example logic. Production transport and deployment are not implemented.
# container: container:worker
# responsibilities:
# - Select only published records in the requested organization.
# - Keep ordering deterministic and exclude withdrawn content.
# @forge:end
# @forge:code
# id: select_digest
# name: Select digest notes
# description: Select published records for exactly one organization and sort by note ID.
# component: component:digest_policy
# symbol: select_digest
# @forge:end
def select_digest(
    notes: Iterable[dict[str, object]], organization: str
) -> list[dict[str, object]]:
    """Return scoped published note copies for a caller-supplied time window."""
    if not organization.strip():
        raise ValueError("Organization is required")
    selected = [
        dict(note)
        for note in notes
        if note.get("organization") == organization and note.get("state") == "published"
    ]
    return sorted(selected, key=lambda note: int(str(note["id"])))
