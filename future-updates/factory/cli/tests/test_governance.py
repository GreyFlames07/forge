"""Review must come from native controls and match the current candidate."""

from forge_cli.governance import approved, assess_protection


# @forge:test_case
# id: native_review_authority
# name: Native review authority
# description: Reject absent protections, stale, withdrawn and self-approvals; accept only
#   a native maintainer approval tied to the exact candidate with configured controls.
# verifies:
# - criterion: criterion:maintenance_protected_rules
#   description: Candidate-bound maintainer review cannot be replaced by local actor metadata.
# @forge:end
def test_native_reviews_are_exact_and_can_be_withdrawn() -> None:
    original = {
        "user": {"login": "maintainer"},
        "state": "APPROVED",
        "commit_id": "head",
        "submitted_at": "2026-11-30T10:00:00Z",
    }
    assert approved([original], "head", {"maintainer"}, "agent")
    assert not approved([original], "changed", {"maintainer"}, "agent")
    assert not approved([original], "head", {"maintainer"}, "maintainer")
    withdrawn = {**original, "state": "CHANGES_REQUESTED", "submitted_at": "2026-11-30T11:00:00Z"}
    assert not approved([original, withdrawn], "head", {"maintainer"}, "agent")


def test_protection_requires_native_review_and_checks() -> None:
    assert len(assess_protection({})) == 5
    assert (
        assess_protection(
            {
                "required_pull_request_reviews": {
                    "require_code_owner_reviews": True,
                    "dismiss_stale_reviews": True,
                    "required_approving_review_count": 1,
                },
                "required_status_checks": {"strict": True, "contexts": ["product-checks"]},
            }
        )
        == []
    )
