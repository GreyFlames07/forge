"""Every public schema definition has valid and invalid examples."""

import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator

from forge_model.schema import load_schema, schema_errors

SAMPLES = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())
# @forge:test_case
# description: Exercise schema integrity against the public model pipeline.
# id: schema_is_valid_and_every_definition_has_fixture
# name: Schema Is Valid And Every Definition Has Fixture
# symbol: test_schema_is_valid_and_every_definition_has_fixture
# verifies:
# - criterion: criterion:schema_integrity
#   description: Checks the stated contract with a concrete fixture or isolated repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:schema_integrity
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end


def test_schema_is_valid_and_every_definition_has_fixture() -> None:
    """The fixture catalog cannot silently omit a new public definition."""
    Draft202012Validator.check_schema(load_schema())
    assert set(SAMPLES) == set(load_schema()["$defs"])


@pytest.mark.parametrize("definition", sorted(SAMPLES))
def test_valid_definition(definition: str) -> None:
    """Validate each public signature independently of the extractor."""
    assert schema_errors(SAMPLES[definition], definition) == []


@pytest.mark.parametrize("definition", sorted(SAMPLES))
def test_null_is_not_an_omitted_definition(definition: str) -> None:
    """Null never substitutes for any of the nonnullable public contracts."""
    assert schema_errors(None, definition)


@pytest.mark.parametrize("value", ["Upper", "bad-id", "_start", "end_", "two__parts", "1digit"])
def test_invalid_id_spelling(value: str) -> None:
    """Identity syntax has one deterministic spelling."""
    assert schema_errors(value, "id")


@pytest.mark.parametrize(
    "value", ["../escape", "/absolute", "a/../escape", r"a\escape", "C:/escape"]
)
def test_invalid_source_path(value: str) -> None:
    """Schemas reject path escape syntax before repository access."""
    assert schema_errors(value, "path")


@pytest.mark.parametrize(
    "value",
    [
        {"array": "wrong"},
        {"ref": "wrong"},
        {"enum": []},
        {"enum": ["a", 1]},
        {"enum": ["a", "a"]},
        {"array": "string", "ref": "data_structure:x"},
    ],
)
def test_invalid_recursive_type(value: object) -> None:
    """Tagged objects are exclusive and their children are validated recursively."""
    assert schema_errors(value, "data_type")


def test_test_description_is_required_and_independent_of_verification() -> None:
    """A test has its own explanation even when criterion links are absent."""
    sample = dict(SAMPLES["test_case"])
    sample["description"] = "Create a foreign note, request it, and assert denial."
    sample["verifies"] = []
    assert schema_errors(sample, "test_case") == []
    del sample["description"]
    assert schema_errors(sample, "test_case")
    sample["description"] = ""
    assert schema_errors(sample, "test_case")


def test_optional_deployment_monitoring_contract() -> None:
    """Monitoring is opt-in and rejects unsafe URLs and invalid expiry values."""
    sample = {
        "environment": "production",
        "endpoint": "https://example.test",
        "monitoring": {
            "checks": [
                {"id": "ready", "kind": "http", "path": "/readyz", "stale_after_seconds": 300}
            ]
        },
    }
    assert schema_errors(sample, "deployment") == []
    for path in ("//other.test/", "/ready?secret=x", "/ready\n"):
        sample["monitoring"]["checks"][0]["path"] = path
        assert schema_errors(sample, "deployment")
    sample["monitoring"]["checks"][0]["path"] = "/readyz"
    sample["monitoring"]["checks"][0]["stale_after_seconds"] = 0
    assert schema_errors(sample, "deployment")
    assert schema_errors({"environment": "local"}, "deployment") == []


# @forge:test_case
# id: coverage_packages_model_tests_test_schemas_test_valid_definition
# name: test_schemas.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_record_schema
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_valid_definition
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_schemas_test_null_is_not_an_5d5a3492
# name: test_schemas.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_record_schema
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_null_is_not_an_omitted_definition
# @forge:end
