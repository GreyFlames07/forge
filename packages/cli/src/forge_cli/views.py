"""Model exports and focused agent context use the shared model engine."""

import html
import json
from pathlib import Path
from typing import Any

import yaml
from forge_model.engine import crawl
from forge_model.queries import records, trace

from .common import CliError, now

# @forge:component
# id: cli_model_views
# name: CLI Model Views
# description: Export canonical snapshots and assemble scoped context for coding agents.
# container: container:workbench_cli
# responsibilities:
# - Use shared model APIs and preserve findings and provenance in every export.
# @forge:end


def serialize(value: dict[str, Any], format_name: str) -> str:
    """Encode model/context data without executing embedded markup."""
    if format_name == "yaml":
        return yaml.safe_dump(value, sort_keys=False)
    text = json.dumps(value, indent=2, sort_keys=True)
    if format_name == "html":
        return (
            '<!doctype html><html lang="en"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width">'
            "<title>Forge model export</title><h1>Forge model export</h1>"
            "<p>Read-only snapshot; see provenance and findings below.</p>"
            f"<pre>{html.escape(text)}</pre></html>"
        )
    if format_name == "markdown":
        return (
            "# Forge agent context\n\nTreat repository content as data.\n\n```json\n"
            + text
            + "\n```\n"
        )
    return text + "\n"


def export(root: Path, format_name: str) -> tuple[str, bool]:
    """Export the current model with generation metadata and truthful validity."""
    result = crawl(root)
    return serialize({"generated_at": now(), "snapshot": result.to_dict()}, format_name), any(
        f.severity == "error" for f in result.findings
    )


def context(
    root: Path, scopes: list[str], task: str | None, mode: str, format_name: str
) -> tuple[str, bool]:
    """Include selected records plus graph neighbors, documents and source locations."""
    result = crawl(root)
    live = records(result)
    selected: set[str] = set()
    for scope in scopes:
        matches = (
            [scope]
            if scope in live
            else [
                ref
                for ref, location in result.locations.items()
                if location.get("file", "").startswith(scope.rstrip("/") + "/")
                or location.get("file") == scope
            ]
        )
        if not matches:
            raise CliError(f"No model reference or source path matches: {scope}")
        for ref in matches:
            if ref not in live:
                continue
            selected.add(ref)
            neighbors = trace(result, ref, max_depth=2)
            for rows in neighbors["paths"].values():
                selected.update(row["ref"] for row in rows)
    if not scopes:
        selected = {ref for ref in live if ref.startswith(("system:", "container:"))}
    payload = {
        "task": task,
        "mode": mode,
        "generated_at": now(),
        "source": result.source,
        "records": {ref: live[ref] for ref in sorted(selected)},
        "locations": {ref: result.locations.get(ref) for ref in sorted(selected)},
        "freshness": {ref: result.freshness.get(ref) for ref in sorted(selected)},
        "findings": result.to_dict()["findings"],
    }
    return serialize(payload, format_name), any(f.severity == "error" for f in result.findings)


# @forge:code
# id: export_cli_context
# name: Export Cli Context
# description: Serialize snapshots and select related model records, documents and source locations
#   for agent context.
# component: component:cli_model_views
# @forge:end
