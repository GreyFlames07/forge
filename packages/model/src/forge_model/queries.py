"""Shared tracing, snapshot comparison and review queries for every model consumer."""

from collections import deque
from dataclasses import asdict
from typing import Any

from .engine import upstream_dependencies
from .schema import schema_errors
from .source import ModelInputError
from .types import Result
from .validation import live_entries


def records(result: Result) -> dict[str, dict[str, Any]]:
    """Index live records, excluding superseded document versions and their children."""
    errors = schema_errors(result.model)
    if errors or any(f.code == "duplicate_id" for f in result.findings):
        raise ModelInputError("Cannot query malformed or ambiguously identified model")
    return {ref: record for ref, record, _ in live_entries(result.model)}


def dependency_edges(result: Result) -> list[dict[str, str]]:
    """Orient live authored relationships from upstream influence to dependant."""
    live = records(result)
    output = []
    for edge in result.links:
        a, b = edge["from"], edge["to"]
        if a not in live or b not in live or edge["relation"] == "supersedes":
            continue
        upstream, downstream = (a, b) if edge["relation"] in {"applies_to", "to"} else (b, a)
        output.append({**edge, "upstream": upstream, "downstream": downstream})
    return sorted(output, key=lambda edge: tuple(sorted(edge.items())))


# @forge:code
# id: trace_model
# name: Trace Model
# description: Explain upstream and downstream paths through live authored relationships.
# component: component:model_engine
# symbol: trace
# verification:
#   required: []
# @forge:end
def trace(
    result: Result,
    ref: str,
    direction: str = "both",
    max_depth: int = 20,
    target: str | None = None,
) -> dict[str, Any]:
    """Return one deterministic shortest explanatory path per reachable live item."""
    live = records(result)
    if ref not in live or (target is not None and target not in live):
        raise ModelInputError("Trace reference is missing or retired; inspect history separately")
    if direction not in {"upstream", "downstream", "both"} or max_depth < 1:
        raise ModelInputError("Direction must be upstream/downstream/both; depth must be positive")
    edges = dependency_edges(result)
    paths: dict[str, list[dict[str, Any]]] = {}
    truncated = False
    for way in ["upstream", "downstream"] if direction == "both" else [direction]:
        start, end = ("downstream", "upstream") if way == "upstream" else ("upstream", "downstream")
        adjacency: dict[str, list[dict[str, str]]] = {}
        for edge in edges:
            adjacency.setdefault(edge[start], []).append(edge)
        visited = {ref}
        queue: deque[tuple[str, list[dict[str, str]]]] = deque([(ref, [])])
        reached = []
        while queue:
            current, path = queue.popleft()
            for edge in adjacency.get(current, []):
                other = edge[end]
                if other in visited:
                    continue
                if len(path) == max_depth:
                    truncated = True
                    continue
                visited.add(other)
                route = path + [edge]
                reached.append(
                    {
                        "ref": other,
                        "path": route,
                        "location": result.locations.get(other),
                        "freshness": result.freshness.get(other, "unreviewed"),
                    }
                )
                queue.append((other, route))
        paths[way] = sorted(
            [row for row in reached if target is None or row["ref"] == target],
            key=lambda row: row["ref"],
        )
    return {
        "schema_version": "1.0.0",
        "ref": ref,
        "record": live[ref],
        "paths": paths,
        "truncated": truncated,
        "source": result.source,
        "history": [h for h in result.history if h["owner"] == ref or h["target"] == ref],
        "findings": [asdict(f) for f in result.findings],
    }


def own_fields(record: dict[str, Any]) -> dict[str, Any]:
    """Avoid counting separately indexed nested items as parent content changes."""
    return {
        k: v
        for k, v in record.items()
        if k
        not in {
            "actors",
            "external_systems",
            "requirements",
            "acceptance_criteria",
            "steps",
            "updated_at",
            "reviewed_at",
            "reviewed_revision",
        }
    }


# @forge:code
# id: compare_model
# name: Compare Model
# description: Compare source-bound snapshots and infer affected items from both dependency
#   graphs.
# component: component:model_engine
# symbol: compare
# verification:
#   required: []
# @forge:end
def compare(before: Result, after: Result) -> dict[str, Any]:
    """Compare live records and files, retaining removed dependency paths for impact."""
    if before.model["project"]["repository_id"] != after.model["project"]["repository_id"]:
        raise ModelInputError("Cannot compare snapshots from different repository identities")
    old, new = records(before), records(after)
    old_files, new_files = before.source.get("files"), after.source.get("files")
    source_available = old_files is not None and new_files is not None
    before_method = [f.message for f in before.findings if f.code == "repository_inventory"]
    after_method = [f.message for f in after.findings if f.code == "repository_inventory"]
    if before_method != after_method:
        source_available = False
    files = (
        sorted(
            k
            for k in set(old_files or {}) | set(new_files or {})
            if (old_files or {}).get(k) != (new_files or {}).get(k)
        )
        if source_available
        else []
    )
    changes: list[dict[str, Any]] = []
    for ref in sorted(old.keys() | new.keys()):
        fields = sorted(
            k
            for k in set(own_fields(old.get(ref, {}))) | set(own_fields(new.get(ref, {})))
            if own_fields(old.get(ref, {})).get(k) != own_fields(new.get(ref, {})).get(k)
        )
        status = "added" if ref not in old else "removed" if ref not in new else "changed"
        metadata = sorted(
            k
            for k in {"updated_at", "reviewed_at", "reviewed_revision"}
            if old.get(ref, {}).get(k) != new.get(ref, {}).get(k)
        )
        source_changed = any(r.locations.get(ref, {}).get("file") in files for r in (before, after))
        if fields or status != "changed" or source_changed or metadata:
            changes.append(
                {
                    "ref": ref,
                    "change": status,
                    "fields": fields,
                    "metadata_fields": metadata,
                    "source_changed": source_changed,
                    "before": old.get(ref),
                    "after": new.get(ref),
                }
            )
    affected: dict[str, set[str]] = {}
    changed_refs = {
        row["ref"]
        for row in changes
        if row["fields"]
        or row["source_changed"]
        or row["change"] != "changed"
        or "updated_at" in row["metadata_fields"]
    }
    for result in (before, after):
        dependencies = upstream_dependencies(result)
        for ref, upstream in dependencies.items():
            reasons = upstream & changed_refs
            if reasons and ref in new:
                affected.setdefault(ref, set()).update(reasons)
    # Deleting a target invalidates its surviving referencing items regardless of
    # influence direction (for example a decision whose destination was removed).
    removed = old.keys() - new.keys()
    for result in (before, after):
        for edge in result.links:
            if edge["to"] in removed and edge["from"] in new:
                affected.setdefault(edge["from"], set()).add(edge["to"])
    flow_refs = {
        ref.split("/step:")[0] for ref in changed_refs | affected.keys() if ref.startswith("flow:")
    }
    return {
        "schema_version": "1.0.0",
        "before": before.source,
        "after": after.source,
        "changes": changes,
        "changed_files": files,
        "unmapped_changed_files": sorted(
            set(files)
            - {
                location["file"]
                for result in (before, after)
                for location in result.locations.values()
            }
        ),
        "source_comparison": "available" if source_available else "unavailable",
        "impact_basis": "inferred_from_model",
        "affected": [
            {"ref": ref, "because": sorted(reasons), "needs_review": True}
            for ref, reasons in sorted(affected.items())
        ],
        "affected_flows": sorted(flow_refs),
        "findings": [asdict(f) for f in after.findings],
    }


def reviews(
    result: Result, comparison: dict[str, Any] | None = None, scope: str | None = None
) -> dict[str, Any]:
    """List unresolved freshness and optional revision-impact review work."""
    live = records(result)
    impacts = {row["ref"]: row["because"] for row in (comparison or {}).get("affected", [])}
    selected = set(live)
    if scope:
        if scope not in live:
            raise ModelInputError("Review scope must identify a live item")
        selected = {scope} | {
            ref
            for ref, dependencies in upstream_dependencies(result).items()
            if scope in dependencies
        }
    items = []
    for ref in sorted(selected & live.keys()):
        status = result.freshness.get(ref, "unreviewed")
        if status != "reviewed":
            items.append(
                {
                    "ref": ref,
                    "status": "needs_review" if ref in impacts else status,
                    "upstream_changes": impacts.get(ref, []),
                    "location": result.locations.get(ref),
                    "findings": [asdict(f) for f in result.findings if f.ref == ref],
                }
            )
    return {
        "schema_version": "1.0.0",
        "source": result.source,
        "items": items,
        "scope": scope,
        "unresolved": len(items),
        "findings": [asdict(f) for f in result.findings],
    }
