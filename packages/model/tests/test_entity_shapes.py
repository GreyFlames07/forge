"""Entity-owned canonical shapes and compatibility with separate representations."""

import shutil
from copy import deepcopy
from pathlib import Path

import yaml

from forge_model import crawl, validate_model
from forge_model.schema import schema_errors

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


# @forge:test_case
# id: entity_canonical_shapes
# name: Entity canonical shapes
# description: Extract source-owned entity shapes, reject conflicting definitions
#   and validate entity references while retaining legacy models.
# verifies: []
# @forge:end
def test_shape_references_and_duplicate_fields() -> None:
    """Canonical fields belong to the entity and can reference another entity."""
    model = deepcopy(crawl(EXAMPLE).model)
    entity = model["entity"][0]
    entity.pop("canonical_structure", None)
    entity["shape"] = {
        "fields": [{"name": "parent", "type": {"ref": f"entity:{entity['id']}"}, "required": False}]
    }
    assert not schema_errors(entity, "entity")
    result = validate_model(model)
    assert any(
        link["from"] == f"entity:{entity['id']}" and link["relation"] == "uses_type"
        for link in result.links
    )
    entity["shape"]["fields"].append(entity["shape"]["fields"][0])
    assert any(f.code == "duplicate_field" for f in validate_model(model).findings)
    entity["canonical_structure"] = "data_structure:old"
    assert schema_errors(entity, "entity")


def test_source_shape_merges_without_new_record_and_rejects_conflict(tmp_path: Path) -> None:
    """An entity_shape annotation supplies fields without another model identity."""
    shutil.copytree(
        EXAMPLE,
        tmp_path,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns(".git", "local", "__pycache__"),
    )
    path = tmp_path / ".forge/entities.yaml"
    data = yaml.safe_load(path.read_text())
    entity = data["entities"][0]
    entity.pop("canonical_structure", None)
    path.write_text(yaml.safe_dump(data))
    source = next((tmp_path / "src").glob("*.py"))
    block = (
        f"\n# @forge:entity_shape\n# entity: entity:{entity['id']}\n"
        "# definition:\n#   fields:\n#   - name: id\n#     type: string\n"
        "#     required: true\n# @forge:end\n"
    )
    source.write_text(source.read_text() + block)
    result = crawl(tmp_path, history_limit=0)
    actual = next(e for e in result.model["entity"] if e["id"] == entity["id"])
    assert actual["shape"]["fields"][0]["name"] == "id"
    source.write_text(source.read_text() + block)
    assert any("Conflicting canonical shape" in f.message for f in crawl(tmp_path).findings)


def test_scalar_identity_reference_preserves_type() -> None:
    """Explicit identity links preserve storage types and reject unknown entities."""
    model = deepcopy(crawl(EXAMPLE).model)
    entity = model["entity"][0]
    entity.pop("canonical_structure", None)
    field = {
        "name": "parent_id",
        "type": "string",
        "required": True,
        "references": f"entity:{entity['id']}",
    }
    entity["shape"] = {"fields": [field]}
    assert not schema_errors(entity, "entity")
    result = validate_model(model)
    assert any(
        link["from"] == field["references"]
        and link["to"] == field["references"]
        and link["relation"] == "uses_type"
        for link in result.links
    )
    assert field["type"] == "string"
    field["references"] = "entity:missing"
    assert any("entity:missing" in f.message for f in validate_model(model).findings)
    field["references"] = "code:wrong_kind"
    assert schema_errors(entity, "entity")
