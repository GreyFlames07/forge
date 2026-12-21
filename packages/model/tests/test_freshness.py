"""Freshness follows timestamps and directed dependencies without test result storage."""

from copy import deepcopy
from pathlib import Path

from forge_model import crawl
from forge_model.engine import apply_update_freshness, upstream_dependencies
from forge_model.types import Result
from forge_model.validation import entries

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


def model_result() -> Result:
    """Build an isolated in-memory result from the valid example."""
    result = deepcopy(crawl(EXAMPLE))
    result.findings = []
    result.freshness = {ref: "unreviewed" for ref, _, _ in entries(result.model)}
    return result


# @forge:test_case
# description: Check requirement updates flag dependent criteria, tests and decision-linked
#   code.
# id: upstream_update_review
# name: Upstream Update Review
# symbol: test_upstream_update_reaches_criterion_test_and_decision_target
# verifies:
# - criterion: criterion:upstream_review
#   description: Exercise transitive timestamp propagation across the authored dependency
#     graph.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:upstream_review
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_upstream_update_reaches_criterion_test_and_decision_target() -> None:
    """A requirement timestamp triggers review through multiple dependency paths."""
    result = model_result()
    records = {ref: record for ref, record, _ in entries(result.model)}
    records["requirement:project_isolation"]["updated_at"] = "2026-10-28T12:00:00Z"
    dependencies = upstream_dependencies(result)
    affected = {ref for ref in dependencies if "requirement:project_isolation" in dependencies[ref]}
    assert "code:read_document" in affected
    assert any(ref.startswith("test_case:") for ref in affected)
    assert any(ref.startswith("criterion:") for ref in affected)
    apply_update_freshness(result, dependencies)
    assert all(result.freshness[ref] == "needs_review" for ref in affected)
    assert all(
        any(f.code == "upstream_updated" and f.ref == ref for f in result.findings)
        for ref in affected
    )


def test_later_downstream_edit_does_not_claim_review() -> None:
    """A newer downstream timestamp addresses age but is not review evidence."""
    result = model_result()
    records = {ref: record for ref, record, _ in entries(result.model)}
    records["requirement:project_isolation"]["updated_at"] = "2026-10-28T12:00:00Z"
    records["code:read_document"]["updated_at"] = "2026-10-28T13:00:00Z"
    apply_update_freshness(result, upstream_dependencies(result))
    assert result.freshness["code:read_document"] == "unreviewed"


def test_timestamp_offsets_and_explicit_review() -> None:
    """Equivalent timezone offsets compare correctly; a later review addresses age."""
    result = model_result()
    records = {ref: record for ref, record, _ in entries(result.model)}
    records["requirement:project_isolation"]["updated_at"] = "2026-10-28T12:00:00Z"
    records["code:read_document"]["reviewed_at"] = "2026-10-28T09:00:00-04:00"
    apply_update_freshness(result, upstream_dependencies(result))
    assert not any(f.ref == "code:read_document" for f in result.findings)


def test_own_update_after_review_requires_review() -> None:
    """An item's timestamp participates even when it has no changed upstream."""
    result = model_result()
    record = result.model["system"]
    record["updated_at"] = "2026-10-28T12:00:00Z"
    record["reviewed_at"] = "2026-10-27T12:00:00Z"
    apply_update_freshness(result, upstream_dependencies(result))
    assert any(f.code == "updated_since_review" for f in result.findings)


def test_missing_timestamps_do_not_create_dates_or_reviews() -> None:
    """Unknown update times remain unknown; crawling does not fabricate activity."""
    result = model_result()
    apply_update_freshness(result, upstream_dependencies(result))
    assert not result.findings
    assert set(result.freshness.values()) == {"unreviewed"}
