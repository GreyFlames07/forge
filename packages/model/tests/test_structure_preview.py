"""Contract previews preserve source authority and report resolution limits."""

import json
from pathlib import Path

from forge_model.structure_preview import preview_json_schema


def test_execution_contract_fields() -> None:
    root = Path(__file__).resolve().parents[3]
    preview = preview_json_schema((root / "contracts/execution/result.schema.json").read_text())
    fields = {field["name"]: field for field in preview["fields"]}
    assert fields["run_id"]["required"] is True
    assert fields["working_tree_digest"]["required"] is False
    assert fields["environment"]["type"] == "string | null"
    assert fields["state"]["type"] == {"enum": ["succeeded", "failed"]}
    reports = fields["reports"]["type"]["array"]["object"]
    assert [field["name"] for field in reports] == ["format", "path"]
    assert all(field["required"] for field in reports)
    assert preview["notices"] == []


def test_anchor_and_local_refs() -> None:
    value = {
        "$defs": {
            "text": {"type": "string"},
            "record": {
                "type": "object",
                "properties": {"value": {"$ref": "#/$defs/text"}},
            },
        }
    }
    preview = preview_json_schema(json.dumps(value), "/$defs/record")
    assert preview["fields"][0]["type"] == "string"
    assert preview["notices"] == []


def test_unsupported_and_recursive_schemas_are_explicit() -> None:
    value = {
        "type": "object",
        "properties": {
            "recursive": {"$ref": "#"},
            "remote": {"$ref": "https://example.org/schema"},
            "choice": {"oneOf": [{"type": "string"}, {"type": "integer"}]},
        },
    }
    preview = preview_json_schema(json.dumps(value))
    assert any("Recursive" in notice for notice in preview["notices"])
    assert any("External" in notice for notice in preview["notices"])
    assert any("oneOf" in notice for notice in preview["notices"])
    assert preview_json_schema("invalid")["notices"]
    assert preview_json_schema("{}", "/missing")["notices"]


# @forge:test_case
# id: coverage_packages_model_tests_test_structure_preview_test_anch_33260f27
# name: test_structure_preview.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:preview_contract_structure
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_anchor_and_local_refs
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_structure_preview_test_unsu_ee416039
# name: test_structure_preview.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:preview_contract_structure
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_unsupported_and_recursive_schemas_are_explicit
# @forge:end
