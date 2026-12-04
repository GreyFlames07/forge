"""Policy verification for the expanded local example; no network dependencies."""

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.path.insert(0, str(ROOT / "jobs"))
from review_policy import DocumentReview, transition_review
from validation import ValidationJob, record_attempt, select_context


# @forge:test_case
# id: document_review_lifecycle
# name: DocumentReview lifecycle
# description: Create a draft and submit, independently approve, publish and archive it. Assert each resulting state, revision increments and preservation of the original draft.
# symbol: test_document_review_lifecycle
# verifies:
# - criterion: criterion:document_review_round_trip
#   description: Exercise every valid state transition.
# - criterion: criterion:allow_independent_review
#   description: A different reviewer approves the submitted revision.
# @forge:end
def test_document_review_lifecycle() -> None:
    """Follow the allowed lifecycle without mutating prior revisions."""
    draft = DocumentReview(1, "alpha", "alice", "A decision")
    note = draft
    for action, actor, role, state in [
        ("submit", "alice", "editor", "submitted"),
        ("approve", "bob", "reviewer", "approved"),
        ("publish", "alice", "editor", "published"),
        ("archive", "alice", "editor", "archived"),
    ]:
        note = transition_review(note, "alpha", actor, role, action, note.revision)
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
    note = DocumentReview(1, "alpha", "alice", "Draft", "submitted")
    with pytest.raises(PermissionError):
        transition_review(note, "alpha", "alice", "reviewer", "approve", 1)


# @forge:test_case
# id: document_review_scope_test
# name: Reject cross-project transitions
# description: Parameterize submit, approve, request changes, publish and archive from their valid starting states. Attempt each action from another project and assert PermissionError.
# symbol: test_document_review_scope
# verifies:
# - criterion: criterion:document_review_scope
#   description: Exercise all transitions with a foreign project.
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
def test_document_review_scope(action: str, state: str, role: str) -> None:
    """Every action rejects another project before changing state."""
    note = DocumentReview(1, "alpha", "alice", "Private", state)
    with pytest.raises(PermissionError):
        transition_review(note, "beta", "bob", role, action, 1)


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
    """Reject document_review from any unapproved state."""
    with pytest.raises(ValueError, match="Invalid transition"):
        transition_review(
            DocumentReview(1, "alpha", "alice", "Text", state),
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
    note = DocumentReview(1, "alpha", "alice", "Text", revision=3)
    with pytest.raises(ValueError, match="Stale revision"):
        transition_review(note, "alpha", "alice", "editor", "submit", 2)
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
    note = DocumentReview(1, "alpha", "alice", "Text", "submitted", 2)
    result = transition_review(note, "alpha", "bob", "reviewer", "request_changes", 2)
    assert result.state == "draft" and result.revision == 3


# @forge:test_case
# id: context_scope_test
# name: Digest scope and order
# description: Select a context from mixed projects and document review states. Assert only the requested project’s published notes are returned in ID order, modifying the result leaves the input unchanged, and a blank project is rejected.
# symbol: test_context_scope
# verifies:
# - criterion: criterion:context_excludes_foreign
#   description: Exclude foreign, draft and archived notes.
# - criterion: criterion:context_order
#   description: Sort output and return copies.
# @forge:end
def test_context_scope() -> None:
    """Only scoped published records enter the deterministic result."""
    records = [
        {"id": 3, "project": "alpha", "state": "published"},
        {"id": 1, "project": "alpha", "state": "published"},
        {"id": 2, "project": "beta", "state": "published"},
        {"id": 4, "project": "alpha", "state": "draft"},
        {"id": 5, "project": "alpha", "state": "archived"},
    ]
    selected = select_context(records, "alpha")
    assert [note["id"] for note in selected] == [1, 3]
    selected[0]["state"] = "changed"
    assert records[1]["state"] == "published"
    with pytest.raises(ValueError):
        select_context(records, " ")


# @forge:test_case
# id: validation_retry_test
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
    job = ValidationJob("context:alpha:day1", "alpha")
    for attempt in range(1, 4):
        job = record_attempt(job, "alpha", False)
        assert job.attempts == attempt
        assert job.state == ("retry" if attempt < 3 else "failed")
    with pytest.raises(ValueError):
        record_attempt(job, "alpha", True)
    failed = record_attempt(ValidationJob("export", "alpha"), "alpha", False, True)
    assert failed.state == "failed" and failed.attempts == 1
    accepted = record_attempt(ValidationJob("mail", "alpha"), "alpha", True)
    assert accepted.state == "accepted"
    with pytest.raises(ValueError):
        record_attempt(accepted, "alpha", True)


# @forge:test_case
# id: validation_scope_test
# name: ValidationJob scope
# description: Attempt to record a successful delivery against a job owned by another project. Assert PermissionError.
# symbol: test_validation_scope
# verifies:
# - criterion: criterion:validation_scope
#   description: Reject foreign job updates.
# @forge:end
def test_validation_scope() -> None:
    """Attempts cannot mutate another project's job."""
    with pytest.raises(PermissionError):
        record_attempt(ValidationJob("mail", "alpha"), "beta", True)


@pytest.mark.parametrize(
    "actor,role,action", [("", "editor", "submit"), ("bob", "member", "submit")]
)
def test_invalid_actor_role(actor: str, role: str, action: str) -> None:
    """Empty identity or a reader role cannot perform editor actions."""
    with pytest.raises(PermissionError):
        transition_review(
            DocumentReview(1, "alpha", "alice", "Text"), "alpha", actor, role, action, 1
        )
