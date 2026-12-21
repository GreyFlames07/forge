"""Contract tests for the reviewed product documentation model."""

from copy import deepcopy
from pathlib import Path

import pytest

from forge_model import crawl, validate_model
from forge_model.schema import schema_errors

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


@pytest.fixture
def model() -> dict:
    """Extract the generic model from real source and documents."""
    return crawl(EXAMPLE).model


# @forge:test_case
# description: Exercise trace integrity against the public model pipeline.
# id: example_extracts_traceability_without_errors
# name: Example Extracts Traceability Without Errors
# symbol: test_example_extracts_traceability_without_errors
# verifies:
# - criterion: criterion:trace_integrity
#   description: Checks the stated contract with a concrete fixture or isolated repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:crawl_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:extract_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:trace_integrity
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end


def test_example_extracts_traceability_without_errors() -> None:
    """The model links a criterion to code through only test-owned links."""
    result = crawl(EXAMPLE)
    assert not [f for f in result.findings if f.severity == "error"]
    assert result.model["test_case"][0]["file"] == "tests/test_knowledge.py"
    criterion = "criterion:prevent_cross_project_access"
    assert any(e["to"] == criterion and e["relation"] == "verifies" for e in result.links)
    assert (
        "tests" not in result.model["specification"][0]["requirements"][0]["acceptance_criteria"][0]
    )
    assert result.to_json() == crawl(EXAMPLE).to_json()


@pytest.mark.parametrize("kind", ["component", "code", "test_case", "entity", "decision"])
def test_duplicate_identity_is_rejected(model: dict, kind: str) -> None:
    """IDs are unique per kind even across different source locations."""
    model[kind].append(deepcopy(model[kind][0]))
    assert "duplicate_id" in {f.code for f in validate_model(model).findings}


def test_no_reverse_test_links_in_schema(model: dict) -> None:
    """Criteria cannot acquire independently authored test lists."""
    criterion = model["specification"][0]["requirements"][0]["acceptance_criteria"][0]
    criterion["tests"] = []
    assert schema_errors(criterion, "criterion")


def test_unknown_core_version_rejected(model: dict) -> None:
    """Readers never guess the meaning of unsupported contracts."""
    model["schema_version"] = "2.0.0"
    assert "schema" in {f.code for f in validate_model(model).findings}


def test_scope_override_does_not_merge(model: dict) -> None:
    """An explicit outside target is used, but produces a review finding."""
    spec = model["specification"][0]
    spec["applies_to"] = ["container:database"]
    result = validate_model(model)
    assert "scope_review" in {f.code for f in result.findings}
    edges = [
        e
        for e in result.links
        if e["from"] == "requirement:project_isolation" and e["relation"] == "applies_to"
    ]
    assert [e["to"] for e in edges] == ["component:knowledge_repository"]


# @forge:test_case
# id: coverage_packages_model_tests_test_pipeline_test_duplicate_ide_eb56b2ac
# name: test_pipeline.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_relationships
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_duplicate_identity_is_rejected
# @forge:end
