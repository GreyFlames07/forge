"""Offline snapshot loading and explicit lossless format upgrades."""

import json
from copy import deepcopy
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator, FormatChecker

from .schema import load_schema, schema_errors
from .source import ModelInputError
from .types import Finding, Result
from .validation import validate_model

SNAPSHOT_VERSION = "1.1.0"


# @forge:code
# id: migrate_model_snapshot
# name: Migrate Model Snapshot
# description: Upgrade snapshots without changing authored records or inventing source
#   hashes.
# component: component:model_engine
# symbol: migrate_snapshot
# verification:
#   required: []
# @forge:end
def migrate_snapshot(value: dict[str, Any], target: str = SNAPSHOT_VERSION) -> dict[str, Any]:
    """Upgrade snapshot 1.0 to 1.1, retaining authored core 1.0 and unknown extensions.

    No file hashes are invented: historical snapshots without hashes retain null.
    Unsupported versions and malformed input fail before an output is produced.
    """
    if target != SNAPSHOT_VERSION:
        raise ModelInputError(f"Unsupported target snapshot version: {target}")
    source = value.get("schema_version")
    if source not in {"1.0.0", SNAPSHOT_VERSION}:
        raise ModelInputError(f"Unsupported snapshot version: {source}")
    if source == "1.0.0":
        legacy = deepcopy(load_schema())
        legacy["$defs"]["snapshot"]["properties"]["schema_version"]["const"] = "1.0.0"
        identity = legacy["$defs"]["source_identity"]
        identity["properties"].pop("files")
        identity["required"].remove("files")
        legacy["$ref"] = "#/$defs/snapshot"
        if list(Draft202012Validator(legacy, format_checker=FormatChecker()).iter_errors(value)):
            raise ModelInputError("Invalid snapshot 1.0.0; migration refused")
    elif schema_errors(value, "snapshot"):
        raise ModelInputError("Invalid current snapshot; migration refused")
    output = deepcopy(value)
    output["schema_version"] = SNAPSHOT_VERSION
    output["source"].setdefault("files", None)
    errors = schema_errors(output, "snapshot")
    if errors:
        raise ModelInputError("Invalid migrated snapshot: " + "; ".join(errors))
    return output


def load_snapshot(path: Path) -> Result:
    """Load a validated current snapshot; migration is always an explicit command."""
    if path.stat().st_size > 64 * 1024 * 1024:
        raise ModelInputError("Snapshot exceeds 64 MB")
    value = json.loads(path.read_text())
    errors = schema_errors(value, "snapshot")
    if errors:
        raise ModelInputError("Invalid snapshot (use migrate for 1.0.0): " + "; ".join(errors))
    canonical = validate_model(value["model"])

    def normalize(edges: list[dict[str, str]]) -> list[str]:
        return sorted(json.dumps(edge, sort_keys=True) for edge in edges)

    if normalize(value["links"]) != normalize(canonical.links):
        raise ModelInputError("Snapshot links do not match authored model relationships")
    return Result(
        model=value["model"],
        findings=[Finding(**f) for f in value["findings"]],
        links=value["links"],
        locations=value["locations"],
        history=value["history"],
        source=value["source"],
        freshness=value["freshness"],
    )
