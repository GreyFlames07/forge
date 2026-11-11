"""Policy verification for the expanded local example; no network dependencies."""

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "jobs"))
from delivery import Delivery, record_attempt, select_digest
from publication import Publication, transition_note


# @forge:test_case
# id: publication_lifecycle
# name: Publication lifecycle
# description: Create a draft and submit, independently approve, publish and archive it. Assert each resulting state, revision increments and preservation of the original draft.
# symbol: test_publication_lifecycle
# verifies:
# - criterion: criterion:publication_round_trip
#   description: Exercise every valid state transition.
# - criterion: criterion:allow_independent_review
#   description: A different reviewer approves the submitted revision.
# @forge:end
def test_publication_lifecycle() -> None:
    """Follow the allowed lifecycle without mutating prior revisions."""
    draft = Publication(1, "alpha", "alice", "A decision")
    note = draft
    for action, actor, role, state in [
        ("submit", "alice", "editor", "submitted"),
        ("approve", "bob", "reviewer", "approved"),
        ("publish", "alice", "editor", "published"),
        ("archive", "alice", "editor", "archived"),
    ]:
        note = transition_note(note, "alpha", actor, role, action, note.revision)
        assert note.state == state
    assert draft.state == "draft" and draft.revision == 1
    assert note.revision == 5


# @forge:test_case
# id: reject_self_review_test
# name: Reject self review
# description: Create a submitted note and attempt approval as its author with the reviewer role. Assert that approval raises PermissionError.
# symbol: test_reject_self_review
# verifies:
# - criterion: criterion:reject_self_review
#   description: Author with reviewer role still cannot approve their own note.
# @forge:end
def test_reject_self_review() -> None:
    """Role alone must not defeat independent review."""
    note = Publication(1, "alpha", "alice", "Draft", "submitted")
    with pytest.raises(PermissionError):
        transition_note(note, "alpha", "alice", "reviewer", "approve", 1)


# @forge:test_case
# id: publication_scope_test
# name: Reject cross-organization transitions
# description: Parameterize submit, approve, request changes, publish and archive from their valid starting states. Attempt each action from another organization and assert PermissionError.
# symbol: test_publication_scope
# verifies:
# - criterion: criterion:publication_scope
#   description: Exercise all transitions with a foreign organization.
# @forge:end
@pytest.mark.parametrize(
    "action,state,role",
    [
        ("submit", "draft", "editor"),
        ("approve", "submitted", "reviewer"),
        ("request_changes", "submitted", "reviewer"),
        ("publish", "approved", "editor"),
        ("archive", "published", "editor"),
    ],
)
def test_publication_scope(action: str, state: str, role: str) -> None:
    """Every action rejects another organization before changing state."""
    note = Publication(1, "alpha", "alice", "Private", state)
    with pytest.raises(PermissionError):
        transition_note(note, "beta", "bob", role, action, 1)


# @forge:test_case
# id: approval_required_test
# name: Approval required
# description: Attempt to publish draft, submitted and archived notes as an editor. Assert an invalid-transition error for each unapproved state.
# symbol: test_approval_required
# verifies:
# - criterion: criterion:require_approval
#   description: Draft and submitted notes cannot publish.
# @forge:end
@pytest.mark.parametrize("state", ["draft", "submitted", "archived"])
def test_approval_required(state: str) -> None:
    """Reject publication from any unapproved state."""
    with pytest.raises(ValueError, match="Invalid transition"):
        transition_note(
            Publication(1, "alpha", "alice", "Text", state),
            "alpha",
            "alice",
            "editor",
            "publish",
            1,
        )


# @forge:test_case
# id: revision_conflict_test
# name: Reject stale revisions
# description: Submit a revision-three draft using expected revision two. Assert a stale-revision error and that the original state and revision remain unchanged.
# symbol: test_revision_conflict
# verifies:
# - criterion: criterion:stale_revision
#   description: Reject a revision mismatch and preserve the record.
# @forge:end
def test_revision_conflict() -> None:
    """A stale request must not update the record."""
    note = Publication(1, "alpha", "alice", "Text", revision=3)
    with pytest.raises(ValueError, match="Stale revision"):
        transition_note(note, "alpha", "alice", "editor", "submit", 2)
    assert note.revision == 3 and note.state == "draft"


# @forge:test_case
# id: request_changes_test
# name: Request changes
# description: Have an independent reviewer request changes on a submitted revision-two note. Assert a new draft at revision three.
# symbol: test_request_changes
# verifies:
# - criterion: criterion:review_changes
#   description: A distinct reviewer returns a submitted note to draft.
# @forge:end
def test_request_changes() -> None:
    """Requesting changes yields a new draft revision."""
    note = Publication(1, "alpha", "alice", "Text", "submitted", 2)
    result = transition_note(note, "alpha", "bob", "reviewer", "request_changes", 2)
    assert result.state == "draft" and result.revision == 3


# @forge:test_case
# id: digest_scope_test
# name: Digest scope and order
# description: Select a digest from mixed organizations and publication states. Assert only the requested organization’s published notes are returned in ID order, modifying the result leaves the input unchanged, and a blank organization is rejected.
# symbol: test_digest_scope
# verifies:
# - criterion: criterion:digest_excludes_foreign
#   description: Exclude foreign, draft and archived notes.
# - criterion: criterion:digest_order
#   description: Sort output and return copies.
# @forge:end
def test_digest_scope() -> None:
    """Only scoped published records enter the deterministic result."""
    records = [
        {"id": 3, "organization": "alpha", "state": "published"},
        {"id": 1, "organization": "alpha", "state": "published"},
        {"id": 2, "organization": "beta", "state": "published"},
        {"id": 4, "organization": "alpha", "state": "draft"},
        {"id": 5, "organization": "alpha", "state": "archived"},
    ]
    selected = select_digest(records, "alpha")
    assert [note["id"] for note in selected] == [1, 3]
    selected[0]["state"] = "changed"
    assert records[1]["state"] == "published"
    with pytest.raises(ValueError):
        select_digest(records, " ")


# @forge:test_case
# id: delivery_retry_test
# name: Bounded retries
# description: Record three failed delivery attempts and assert retry counts and terminal failure. Check that permanent failure terminates immediately, success is accepted, and failed or accepted jobs reject further attempts.
# symbol: test_delivery_retries
# verifies:
# - criterion: criterion:retry_limit
#   description: Third failure becomes terminal.
# - criterion: criterion:permanent_failure
#   description: Permanent failure terminates immediately.
# - criterion: criterion:accepted_terminal
#   description: Acceptance terminates further attempts.
# @forge:end
def test_delivery_retries() -> None:
    """Retry count is bounded and terminal jobs cannot be replayed."""
    job = Delivery("digest:alpha:day1", "alpha")
    for attempt in range(1, 4):
        job = record_attempt(job, "alpha", False)
        assert job.attempts == attempt
        assert job.state == ("retry" if attempt < 3 else "failed")
    with pytest.raises(ValueError):
        record_attempt(job, "alpha", True)
    failed = record_attempt(Delivery("export", "alpha"), "alpha", False, True)
    assert failed.state == "failed" and failed.attempts == 1
    accepted = record_attempt(Delivery("mail", "alpha"), "alpha", True)
    assert accepted.state == "accepted"
    with pytest.raises(ValueError):
        record_attempt(accepted, "alpha", True)


# @forge:test_case
# id: delivery_scope_test
# name: Delivery scope
# description: Attempt to record a successful delivery against a job owned by another organization. Assert PermissionError.
# symbol: test_delivery_scope
# verifies:
# - criterion: criterion:delivery_scope
#   description: Reject foreign job updates.
# @forge:end
def test_delivery_scope() -> None:
    """Attempts cannot mutate another organization's job."""
    with pytest.raises(PermissionError):
        record_attempt(Delivery("mail", "alpha"), "beta", True)


@pytest.mark.parametrize(
    "actor,role,action", [("", "editor", "submit"), ("bob", "member", "submit")]
)
def test_invalid_actor_role(actor: str, role: str, action: str) -> None:
    """Empty identity or a reader role cannot perform editor actions."""
    with pytest.raises(PermissionError):
        transition_note(
            Publication(1, "alpha", "alice", "Text"), "alpha", actor, role, action, 1
        )
