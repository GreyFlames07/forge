"""Structured diagnostics and deterministic pipeline output."""

import json
from dataclasses import asdict, dataclass, field
from typing import Any


@dataclass(frozen=True, order=True)
class Finding:
    """An actionable finding; warnings never imply semantic verification."""

    code: str
    ref: str
    message: str
    severity: str = "error"
    source: str = ""


@dataclass
class Result:
    """Merged authored model and separately derived navigation/diagnostics."""

    model: dict[str, Any]
    findings: list[Finding] = field(default_factory=list)
    links: list[dict[str, str]] = field(default_factory=list)
    locations: dict[str, dict[str, Any]] = field(default_factory=dict)
    history: list[dict[str, str]] = field(default_factory=list)
    source: dict[str, Any] = field(default_factory=dict)
    freshness: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Serialize without volatile timestamps or absolute checkout paths."""
        value = {"schema_version": "1.1.0", **asdict(self)}
        value["findings"] = [asdict(f) for f in sorted(set(self.findings))]
        value["links"] = sorted(self.links, key=lambda e: tuple(sorted(e.items())))
        return value

    def to_json(self) -> str:
        """Return stable UTF-8 JSON suitable for snapshots or diffs."""
        return json.dumps(self.to_dict(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"


# @forge:code
# id: serialize_model_result
# name: Serialize Model Result
# description: Represent findings and merged results; serialize deterministic snapshot
#   1.1.0 envelopes.
# component: component:model_engine
# verification:
#   required: []
#   additional:
#   - type: unit.property
#     environment: isolated
# @forge:end

# @forge:entity_shape
# entity: entity:model_snapshot
# definition:
#   document: packages/model/schemas/model.schema.json
#   anchor: /$defs/snapshot
# @forge:end
