"""Export a model-engine snapshot and bounded, model-owned source for the dashboard."""

from pathlib import Path
from typing import Any

from forge_model import crawl
from forge_model.source import ModelInputError, Repository
from forge_model.structure_preview import preview_json_schema


# @forge:code
# id: export_dashboard_model
# name: Export Dashboard Snapshot
# description: Crawl the configured repository and attach bounded source text from
#   model locations.
# component: component:model_engine
# symbol: export_snapshot
# verification:
#   required: []
# @forge:end
def export_snapshot(
    root: Path, history_limit: int = 20, annotation_cache: dict[str, Any] | None = None
) -> dict[str, Any]:
    """Return the engine snapshot with safe source previews.

    Args:
        root: Trusted server-configured repository root, never a browser parameter.
        history_limit: Maximum local Git commits inspected for historical references.

    Returns:
        Engine result and source previews, with unavailable files explicitly reported.
    """
    result = crawl(root, history_limit=history_limit, annotation_cache=annotation_cache)
    repository = Repository(root)
    sources: dict[str, str] = {}
    source_errors: dict[str, str] = {}
    definitions = {
        f"data_structure:{item['id']}": item.get("definition", {})
        for item in result.model.get("data_structure", [])
        if "document" in item.get("definition", {})
    }
    definitions.update(
        {
            f"entity:{item['id']}": item["shape"]
            for item in result.model.get("entity", [])
            if "document" in item.get("shape", {})
        }
    )
    paths = {entry["file"] for entry in result.locations.values()}
    paths.update(definition["document"] for definition in definitions.values())
    remaining = 4_000_000
    for path in sorted(paths):
        try:
            text = repository.read(path)
            size = len(text.encode("utf-8"))
            if size > 200_000 or size > remaining:
                source_errors[path] = "Source preview exceeds the display limit."
                continue
            sources[path] = text
            remaining -= size
        except (ModelInputError, OSError, UnicodeError):
            source_errors[path] = (
                "Source is unavailable or outside the permitted repository boundary."
            )
    previews = {
        ref: preview_json_schema(sources[definition["document"]], definition.get("anchor", ""))
        if definition["document"] in sources
        else {
            "fields": [],
            "notices": [source_errors.get(definition["document"], "Contract preview unavailable.")],
        }
        for ref, definition in definitions.items()
    }
    snapshot = result.to_dict()
    snapshot["source"]["repository"] = root.resolve().name
    return {
        **snapshot,
        "sources": sources,
        "source_errors": source_errors,
        "structure_previews": previews,
    }
