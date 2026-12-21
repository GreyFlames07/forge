"""Offline validation against the single bundled schema authority."""

import json
from functools import lru_cache
from importlib.resources import files
from typing import Any

from jsonschema import Draft202012Validator, FormatChecker

VERSION = "1.0.0"
COLLECTIONS = (
    "container",
    "component",
    "code",
    "test_case",
    "flow",
    "entity",
    "data_structure",
    "storage",
    "specification",
    "decision",
    "document",
)


@lru_cache(maxsize=1)
def load_schema() -> dict[str, Any]:
    """Load and check the canonical packaged schema without network retrieval."""
    schema = json.loads(files("forge_model.schemas").joinpath("model.schema.json").read_text())
    Draft202012Validator.check_schema(schema)
    return schema


# @forge:code
# id: validate_record_schema
# name: Validate Record Schema
# description: Validate a public record against bundled schemas.
# component: component:model_engine
# symbol: schema_errors
# verification:
#   required: []
#   additional:
#   - type: unit.partition
#     environment: isolated
#   - type: unit.boundary
#     environment: isolated
# @forge:end


def schema_errors(value: Any, definition: str = "model") -> list[str]:
    """Return deterministic structural diagnostics for one public definition."""
    schema = {**load_schema(), "$ref": f"#/$defs/{definition}"}
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    return sorted(
        f"/{'/'.join(str(p) for p in error.absolute_path)}: {error.message}"
        for error in validator.iter_errors(value)
    )
