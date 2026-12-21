"""Positive and negative relationship fixtures derived from the glossary."""

import json
from copy import deepcopy
from pathlib import Path

import pytest

from forge_model import crawl, validate_model
from forge_model.flows import validate_flow

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


@pytest.fixture
def model() -> dict:
    """Use independently authored generic records as the mutation baseline."""
    return crawl(EXAMPLE).model


def codes(model: dict) -> set[str]:
    """Return diagnostics to assert specific rejected contracts."""
    return {f.code for f in validate_model(model).findings}


@pytest.mark.parametrize(
    "fixture",
    sorted((Path(__file__).parent / "fixtures/invalid").glob("*.json")),
    ids=lambda p: p.stem,
)
def test_invalid_fixture(model: dict, fixture: Path) -> None:
    """Reject a named invalid-model fixture for its documented reason."""
    change = json.loads(fixture.read_text())
    target = model
    for part in change["path"][:-1]:
        target = (
            next(record for record in target if record["id"] == part["id"])
            if isinstance(part, dict)
            else target[part]
        )
    target[change["path"][-1]] = change["value"]
    assert change["expected"] in codes(model)


def test_nested_parallel_join_is_valid(model: dict) -> None:
    """An inner all-complete join finishes inside a single outer branch."""
    flow = next(f for f in model["flow"] if f["level"] == "component")
    check = next(s for s in flow["steps"] if s["id"] == "check_id")
    check["next"] = []
    check["parallel"] = {"branches": ["positive", "bounded"], "join": "id_ready"}
    for name in ["positive", "bounded", "id_ready"]:
        step = deepcopy(flow["steps"][-1])
        step.update(
            id=name, name=name, next=[{"step": "ready" if name == "id_ready" else "id_ready"}]
        )
        flow["steps"].append(step)
    assert not [f for f in validate_flow("flow:validate_request", flow) if f.severity == "error"]
    flow["steps"][-1]["next"] = []
    assert "parallel_escape" in codes(model)


def test_duplicate_join_rejected(model: dict) -> None:
    """A join must synchronize one owning fork, never two activations."""
    flow = next(f for f in model["flow"] if f["level"] == "component")
    flow["steps"][1]["next"] = []
    flow["steps"][1]["parallel"] = {"branches": ["check_org", "prepare"], "join": "ready"}
    assert "parallel_join" in codes(model)


def test_branch_entry_from_outside_rejected(model: dict) -> None:
    """Directly entering a fork branch would evade synchronization."""
    flow = next(f for f in model["flow"] if f["level"] == "component")
    flow["steps"][-1]["next"] = [{"step": "check_id"}]
    assert "parallel_entry" in codes(model)


def test_conditional_defaults_and_gaps(model: dict) -> None:
    """Missing defaults produce uncertainty; mixed/default-only choices are invalid."""
    flow = model["flow"][0]
    first = flow["steps"][0]
    destination = flow["steps"][1]["id"]
    first.pop("parallel", None)
    first["next"] = [
        {"step": destination, "condition": "Caller is authorized"},
        {"step": destination, "condition": "else"},
    ]
    assert not {"conditional_choice", "conditional_default", "conditional_gap"} & codes(model)
    first["next"].pop()
    assert "conditional_gap" in codes(model)
    first["next"].append({"step": destination})
    assert "conditional_choice" in codes(model)
    first["next"] = [{"step": destination, "condition": "else"}]
    assert "conditional_default" in codes(model)


def test_recursive_type_refs_and_duplicate_fields(model: dict) -> None:
    """Array/map references appear in navigation; nested duplicate fields fail."""
    result = validate_model(model)
    refs = [
        e
        for e in result.links
        if e["from"] == "data_structure:knowledge_batch" and e["relation"] == "uses_type"
    ]
    assert len(refs) == 2
    batch = next(s for s in model["data_structure"] if s["id"] == "knowledge_batch")
    fields = batch["definition"]["fields"]
    nested = fields[-1]["type"]["object"]
    nested.append(deepcopy(nested[0]))
    assert "duplicate_field" in codes(model)


def test_retained_requirement_moves_to_replacement_spec(model: dict) -> None:
    """Retirement is scoped to the document version, not all occurrences of its children."""
    replacement = deepcopy(
        next(spec for spec in model["specification"] if spec["id"] == "knowledge_access")
    )
    replacement.update(id="new_access", supersedes="specification:knowledge_access")
    model["specification"].append(replacement)
    for document in model["document"]:
        document["relates_to"] = [
            "specification:new_access" if ref == "specification:knowledge_access" else ref
            for ref in document["relates_to"]
        ]
    result = validate_model(model)
    assert not [f for f in result.findings if f.severity == "error"]
    assert any(
        e
        == {
            "from": "requirement:project_isolation",
            "to": "specification:new_access",
            "relation": "belongs_to",
        }
        for e in result.links
    )


def test_retired_requirement_cannot_keep_active_test(model: dict) -> None:
    """Current tests must not quietly target retired criteria."""
    replacement = deepcopy(
        next(spec for spec in model["specification"] if spec["id"] == "knowledge_access")
    )
    replacement.update(
        id="new_access", supersedes="specification:knowledge_access", requirements=[]
    )
    model["specification"].append(replacement)
    assert "unresolved_reference" in codes(model)


def test_scope_inherits_and_rejects_empty(model: dict) -> None:
    """Absence means inheritance, not an empty override."""
    req = next(spec for spec in model["specification"] if spec["id"] == "knowledge_access")[
        "requirements"
    ][0]
    req.pop("applies_to")
    result = validate_model(model)
    assert any(
        e
        == {
            "from": "requirement:project_isolation",
            "to": "system:forge_workspace",
            "relation": "applies_to",
        }
        for e in result.links
    )
    req["applies_to"] = []
    assert "schema" in codes(model)


def test_extensions_are_preserved_without_invented_edges(model: dict) -> None:
    """Unknown integration data must round-trip but cannot assert core relationships."""
    payload = {
        "com.example.extra": {
            "schema_version": "1.0",
            "ref": "code:absent",
            "nested": [1, {"flag": True}],
        }
    }
    model["component"][0]["extensions"] = payload
    result = validate_model(model)
    assert result.model["component"][0]["extensions"] == payload
    assert not any(e["to"] == "code:absent" for e in result.links)
    assert "extension_unvalidated" in {f.code for f in result.findings}


def test_multiple_tests_one_criterion_and_one_test_multiple_criteria(model: dict) -> None:
    """The only authoring direction supports both cardinalities."""
    test = model["test_case"][0]
    criterion = model["test_case"][1]["verifies"][0]["criterion"]
    test["verifies"].append({"criterion": criterion, "description": "Another aspect."})
    result = validate_model(model)
    assert not [f for f in result.findings if f.severity == "error"]
    assert (
        len([e for e in result.links if e["to"] == criterion and e["relation"] == "verifies"]) == 2
    )


# @forge:test_case
# component: component:model_engine
# description: 'Build isolated model fixtures, extract or validate them and assert
#   model/diagnostic behavior. Authored cases: invalid fixture; nested parallel join
#   is valid; duplicate join rejected; branch entry from outside rejected; conditional
#   defaults and gaps; recursive type refs and duplicate fields; retained requirement
#   moves to replacement spec; retired requirement cannot keep active test; scope
#   inherits and rejects empty; extensions are preserved without invented edges; multiple
#   tests one criterion and one test multiple criteria.'
# id: suite_packages_model_tests_test_semantics_py
# name: test_semantics verification
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_relationships
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:validate_flow
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_nested_parallel_join_is_valid
# @forge:end


# @forge:test_case
# id: coverage_packages_model_tests_test_semantics_test_duplicate_join_rejected
# name: test_semantics.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_flow
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_duplicate_join_rejected
# @forge:end
