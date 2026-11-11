"""Executable publication policy; no HTTP, identity verification or persistence."""

from dataclasses import dataclass, replace


# @forge:component
# id: publication_policy
# name: Publication policy
# description: Local example logic. Production transport and deployment are not implemented.
# container: container:application
# responsibilities:
# - Enforce organization and role boundaries for lifecycle transitions.
# - Require independent review and reject stale revisions.
# @forge:end
# @forge:data_structure
# id: publication_record
# name: Publication record
# description: Local domain representation used by the executable example.
# component: component:publication_policy
# entity: entity:publication
# kind: record
# definition:
#   fields:
#   - name: id
#     type: integer
#     required: true
#   - name: organization
#     type: string
#     required: true
#   - name: author
#     type: string
#     required: true
#   - name: body
#     type: string
#     required: true
#   - name: state
#     type: string
#     required: true
#   - name: revision
#     type: integer
#     required: true
# @forge:end
@dataclass(frozen=True)
class Publication:
    """Immutable local publication record."""

    id: int
    organization: str
    author: str
    body: str
    state: str = "draft"
    revision: int = 1


# @forge:code
# id: transition_note
# name: Transition note
# description: Check scope, role, independent review and optimistic revision before an allowed transition.
# component: component:publication_policy
# symbol: transition_note
# @forge:end
def transition_note(
    note: Publication,
    organization: str,
    actor: str,
    role: str,
    action: str,
    expected_revision: int,
) -> Publication:
    """Return a new revision after validating one lifecycle action."""
    if organization != note.organization or not actor.strip():
        raise PermissionError("Note unavailable")
    rules = {
        "submit": ("draft", "submitted", "editor"),
        "approve": ("submitted", "approved", "reviewer"),
        "request_changes": ("submitted", "draft", "reviewer"),
        "publish": ("approved", "published", "editor"),
        "archive": ("published", "archived", "editor"),
    }
    if action not in rules:
        raise ValueError("Unknown action")
    before, after, required_role = rules[action]
    if role != required_role or (required_role == "reviewer" and actor == note.author):
        raise PermissionError("Action not permitted")
    if expected_revision != note.revision:
        raise ValueError("Stale revision")
    if note.state != before:
        raise ValueError("Invalid transition")
    return replace(note, state=after, revision=note.revision + 1)
