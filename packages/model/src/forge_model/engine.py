"""Compile repository documentation into a deterministic, navigable model."""

import hashlib
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from .extract import extract
from .schema import schema_errors
from .source import ModelInputError, Repository, parse_yaml
from .types import Finding, Result
from .validation import entries, live_entries, validate_model

# @forge:component
# id: model_engine
# name: Model engine
# description: Extract and validate repository-owned documentation without executing
#   customer code.
# container: container:workbench_cli
# responsibilities:
# - Compile source annotations and authored documents into versioned model data.
# - Preserve unknown extensions and derive navigation without duplicate authored links.
# verification:
#   required: []
# interfaces:
# - id: snapshot_exchange
#   name: Canonical snapshot exchange
#   kind: serialized_model
#   entrypoint: forge_model.crawl / forge_model.snapshots.load_snapshot
#   description: Produce schema-valid snapshots for local tools and refuse incompatible
#     serialized versions.
#   inputs: []
#   outputs:
#   - entity:model_snapshot
#   verification:
#     required: []
# @forge:end


def semantic_record(record: dict[str, Any]) -> dict[str, Any]:
    """Exclude maintenance bookkeeping without discarding unrelated extension data."""
    output: dict[str, Any] = {}
    for key, value in record.items():
        if key in {"updated_at", "reviewed_at", "reviewed_revision"}:
            continue
        if key == "extensions":
            kept = {k: v for k, v in value.items() if k != "org.forge.maintenance"}
            if kept:
                output[key] = kept
        elif isinstance(value, dict):
            output[key] = semantic_record(value)
        elif isinstance(value, list):
            output[key] = [semantic_record(v) if isinstance(v, dict) else v for v in value]
        else:
            output[key] = value
    return output


def review_content(repository: Repository, path: str) -> str:
    """Compare source while excluding persisted review and maintenance bookkeeping."""
    text = repository.read(path)
    if path.endswith((".yaml", ".yml", ".md")):
        if path.endswith(".md") and text.startswith("---\n"):
            header, body = text[4:].split("\n---\n", 1)
            return json.dumps(semantic_record(parse_yaml(header)), sort_keys=True) + body
        return json.dumps(semantic_record(parse_yaml(text)), sort_keys=True)
    kept: list[str] = []
    payload: list[str] | None = None
    for line in text.splitlines():
        marker = re.match(r"^\s*(?:#|//)\s*@forge:(\w+)", line)
        if marker and marker[1] != "end":
            payload = []
            kept.append(marker[0].strip())
        elif marker and marker[1] == "end" and payload is not None:
            kept.append(json.dumps(semantic_record(parse_yaml("\n".join(payload))), sort_keys=True))
            payload = None
        elif payload is not None:
            payload.append(re.sub(r"^\s*(?:#|//) ?", "", line))
        else:
            kept.append(line)
    return "\n".join(kept)


def upstream_dependencies(result: Result) -> dict[str, set[str]]:
    """Derive transitive upstream dependencies from live semantic relationships."""
    refs = {ref for ref, _, _ in live_entries(result.model)}
    graph: dict[str, set[str]] = {ref: set() for ref in refs}
    for edge in result.links:
        owner, target, relation = edge["from"], edge["to"], edge["relation"]
        if owner not in refs or target not in refs or relation == "supersedes":
            continue
        # Scope and decision destinations express influence toward their target.
        if relation in {"applies_to", "to"}:
            graph[target].add(owner)
        else:
            graph[owner].add(target)
    for ref in graph:
        seen: set[str] = set()
        pending = list(graph[ref])
        while pending:
            target = pending.pop()
            if target not in seen and target != ref:
                seen.add(target)
                pending.extend(graph[target])
        graph[ref] = seen
    return graph


def timestamp(value: str | None) -> datetime | None:
    """Parse schema-validated RFC 3339 timestamps with timezone-aware ordering."""
    return datetime.fromisoformat(value.replace("Z", "+00:00")) if value else None


def apply_update_freshness(result: Result, dependencies: dict[str, set[str]]) -> None:
    """Flag changes newer than downstream updates/reviews, without inventing dates."""
    records = {ref: record for ref, record, _ in live_entries(result.model)}
    for ref, record in records.items():
        updated = timestamp(record.get("updated_at"))
        reviewed = timestamp(record.get("reviewed_at"))
        if updated and reviewed and updated > reviewed:
            result.freshness[ref] = "needs_review"
            result.findings.append(
                Finding(
                    "updated_since_review",
                    ref,
                    "Item updated_at is later than reviewed_at",
                    "warning",
                )
            )
        acknowledged = max((t for t in (updated, reviewed) if t), default=None)
        for upstream in sorted(dependencies[ref]):
            changed = timestamp(records[upstream].get("updated_at"))
            if changed and (acknowledged is None or changed > acknowledged):
                # A verified commit baseline can acknowledge an upstream update even
                # when the author did not also supply review timestamps.
                if result.freshness.get(ref) == "reviewed":
                    continue
                result.freshness[ref] = "needs_review"
                result.findings.append(
                    Finding(
                        "upstream_updated",
                        ref,
                        f"Upstream {upstream} updated at {records[upstream]['updated_at']}; "
                        "downstream has no update or review at or after that time",
                        "warning",
                    )
                )


# @forge:code
# id: crawl_model
# name: Crawl model
# description: Read source, validate its model and resolve historical relationships
#   from Git.
# component: component:model_engine
# symbol: crawl
# verification:
#   required: []
# @forge:end
def crawl(
    root: Path,
    history_limit: int = 100,
    revision: str | None = None,
    annotation_cache: dict[str, Any] | None = None,
    verification_strict: bool = False,
) -> Result:
    """Extract and validate a repository, with bounded read-only history resolution.

    Args:
        root: Customer repository containing .forge.
        history_limit: Maximum commits inspected for unavailable historical relationships.
        revision: Optional Git revision; read blobs without checking out or running code.

    Returns:
        Authored model, findings, navigation, source identity and historical provenance.
    """
    repository = Repository(root)
    sha = repository.git(
        "rev-parse", "--verify", "--end-of-options", f"{revision or 'HEAD'}^{{commit}}"
    ).strip()
    if revision and not sha:
        raise ModelInputError(f"Unknown Git revision: {revision}")
    if revision:
        repository = Repository(root, sha)
    result = extract(repository, annotation_cache, verification_strict)
    dirty = (
        ""
        if revision
        else repository.git("status", "--porcelain", "--untracked-files=all", "--", ".")
    )
    result.source = {
        "revision": sha or None,
        "tree_state": ("dirty" if dirty else "clean") if sha else "unknown",
    }
    cache: dict[str, dict[str, dict[str, Any]]] = {}
    historical_blobs: dict[str, str] = {}
    historical_annotations: dict[str, Any] = {}
    histories = repository.git(
        "log", f"--max-count={max(0, history_limit)}", "--format=%H", sha or "HEAD"
    ).splitlines()

    def historical_records(revision: str) -> dict[str, dict[str, Any]]:
        if revision not in cache:
            try:
                old = extract(Repository(root, revision, historical_blobs), historical_annotations)
                if any(f.severity == "error" for f in old.findings) or schema_errors(old.model):
                    cache[revision] = {}
                else:
                    cache[revision] = {ref: record for ref, record, _ in entries(old.model)}
            except ModelInputError:
                cache[revision] = {}
        return cache[revision]

    def resolve(owner: str, record: dict[str, Any], target: str) -> dict[str, str] | None:
        reviewed = record.get("reviewed_revision")
        candidates = list(dict.fromkeys(([reviewed] if reviewed else []) + histories))
        for revision in candidates:
            old = historical_records(revision)
            if (
                owner in old
                and target in old
                and semantic_record(old[owner]) == semantic_record(record)
            ):
                return {
                    "owner": owner,
                    "target": target,
                    "revision": revision,
                    "owner_digest": hashlib.sha256(
                        json.dumps(semantic_record(record), sort_keys=True).encode()
                    ).hexdigest(),
                }
        return None

    validated = validate_model(result.model, resolve, verification_strict, repository)
    result.findings.extend(validated.findings)
    result.links = validated.links
    result.history = validated.history
    if not schema_errors(result.model):
        dependencies = upstream_dependencies(result)
        current_records = {ref: record for ref, record, _ in live_entries(result.model)}
        for ref, record, _ in live_entries(result.model):
            reviewed = record.get("reviewed_revision")
            status = "unreviewed"
            if reviewed:
                old = historical_records(reviewed)
                if ref not in old:
                    status = "historical_unavailable"
                elif dirty or not sha:
                    status = "needs_review"
                elif any(
                    old.get(upstream, {}).get("updated_at")
                    != current_records[upstream].get("updated_at")
                    for upstream in dependencies[ref] | {ref}
                ):
                    status = "needs_review"
                elif semantic_record(old[ref]) != semantic_record(record):
                    status = "needs_review"
                else:
                    # Include transitive upstream files as well as direct neighbours.
                    relevant = {result.locations.get(ref, {}).get("file", ".forge")}
                    for upstream in dependencies[ref]:
                        relevant.add(result.locations.get(upstream, {}).get("file", ".forge"))
                    for edge in result.links:
                        if edge["from"] == ref or edge["to"] == ref:
                            relevant.add(
                                result.locations.get(edge["from"], {}).get("file", ".forge")
                            )
                            relevant.add(result.locations.get(edge["to"], {}).get("file", ".forge"))
                    try:
                        previous = Repository(root, reviewed)
                        changed = any(
                            review_content(previous, path) != review_content(repository, path)
                            for path in sorted(relevant)
                        )
                        status = "needs_review" if changed else "reviewed"
                    except (ModelInputError, ValueError):
                        status = "needs_review"
            result.freshness[ref] = status
        apply_update_freshness(result, dependencies)
        definitions = [
            (f"data_structure:{item['id']}", item["definition"])
            for item in result.model["data_structure"]
        ]
        definitions += [
            (f"entity:{item['id']}", item["shape"])
            for item in result.model["entity"]
            if "shape" in item
        ]
        for definition_ref, definition in definitions:
            if "document" in definition:
                try:
                    if not repository.exists(definition["document"]):
                        raise ModelInputError("Referenced contract document does not exist")
                    repository.read(definition["document"])
                    result.findings.append(
                        Finding(
                            "native_definition_unvalidated",
                            definition_ref,
                            "Document is navigable; its native type syntax is not validated",
                            "info",
                        )
                    )
                except ModelInputError as exc:
                    result.findings.append(Finding("input", definition_ref, str(exc)))
    result.findings = [
        Finding(
            f.code,
            f.ref,
            f.message,
            f.severity,
            f.source
            or result.locations.get(f.ref, result.locations.get(f.ref.split("/")[0], {})).get(
                "file", ""
            ),
        )
        for f in result.findings
    ]
    from .inventory import fingerprints

    result.source["files"] = dict(sorted(fingerprints(repository).items()))
    if repository.git("rev-parse", "--is-inside-work-tree").strip():
        result.findings.append(
            Finding(
                "repository_inventory",
                "",
                "sha256-mode-v1: Git-owned and nonignored paths; "
                "submodules are identity boundaries, not recursive coverage",
                "info",
            )
        )
    result.source["input_digest"] = hashlib.sha256(
        json.dumps(result.source["files"], sort_keys=True).encode()
    ).hexdigest()
    result.source["model_digest"] = hashlib.sha256(
        json.dumps(result.model, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()
    return result


# @forge:flow
# id: compile_model_pipeline
# name: Compile Model Pipeline
# description: Read and validate source-owned records without importing customer code.
# level: component
# scope: container:workbench_cli
# trigger:
#   description: Model crawl is requested.
# inputs: []
# outcomes:
# - The requested result is returned, or an explicit validation/provider failure prevents
#   completion.
# steps:
# - id: read
#   name: Read
#   description: Resolve contained source paths and validate project identity.
#   performs: component:model_engine
#   inputs: []
#   outputs: []
#   code:
#   - code:read_repository
#   - code:read_model_project_settings
#   next:
#   - step: extract
#   verification:
#     required:
#     - type: system.happy
#       environment: live
#     - type: system.negative
#       environment: live
# - id: extract
#   name: Extract
#   description: Parse bounded central YAML, Markdown and configured comment blocks.
#   performs: component:model_engine
#   inputs: []
#   outputs: []
#   code:
#   - code:extract_model
#   next:
#   - step: validate
#   verification:
#     required:
#     - type: system.happy
#       environment: live
#     - type: system.negative
#       environment: live
# - id: validate
#   name: Validate
#   description: Check record shapes, ownership, references and flow topology; preserve
#     diagnostics.
#   performs: component:model_engine
#   inputs: []
#   outputs: []
#   code:
#   - code:validate_record_schema
#   - code:validate_relationships
#   - code:validate_flow
#   next:
#   - step: emit
#   verification:
#     required:
#     - type: system.happy
#       environment: live
#     - type: system.negative
#       environment: live
# - id: emit
#   name: Emit
#   description: Return deterministic model envelope with locations, findings and source
#     provenance.
#   performs: component:model_engine
#   inputs: []
#   outputs: []
#   code:
#   - code:serialize_model_result
#   next: []
#   verification:
#     required:
#     - type: system.happy
#       environment: live
#     - type: system.negative
#       environment: live
# verification:
#   required:
#   - type: system.happy
#     environment: live
#   - type: system.negative
#     environment: live
#   - type: system.persisted_outcome
#     environment: live
#   - type: system.critical_path
#     environment: live
#   - type: system.pairwise
#     environment: live
#   - type: data.correctness
#     environment: live
#   - type: security.allowed
#     environment: live
#   - type: security.denied
#     environment: live
#   - type: security.cross_tenant
#     environment: live
#   - type: security.zap
#     environment: live
#   - type: resilience.retry
#     environment: live
#   - type: resilience.recovery
#     environment: live
#   - type: operational.synthetic
#     environment: live
#   - type: operational.canary
#     environment: live
#   exceptions:
#   - type: security.cross_tenant
#     reason: Forge has no accounts, tenants or shared hosted model storage; each local
#       process serves one user-configured repository.
#     owner: Forge maintainers
#     review_condition: Introduce authentication, shared hosting or multiple tenant data
#       boundaries.
#   - type: security.zap
#     reason: This flow is a local filesystem/CLI compilation path with no HTTP application
#       surface; HTTP scanner coverage belongs to viewer and distribution flows.
#     owner: Forge maintainers
#     review_condition: Add an HTTP endpoint or remote connector to model compilation.
#   - type: operational.synthetic
#     reason: This is a user-invoked local tool with no continuously deployed service or
#       production endpoint to monitor.
#     owner: Forge maintainers
#     review_condition: Introduce a continuously running deployment or externally reachable
#       service.
#   - type: operational.canary
#     reason: This local-only flow has no staged traffic routing or production rollout target.
#     owner: Forge maintainers
#     review_condition: Introduce a deployed service with canary rollout traffic.
#   additional:
#   - type: performance.load
#     environment: live
#     workload:
#       scenario: capacity
#       concurrent_users: 4
#       duration_seconds: 5
#       data_profile: 120 authored containers
#       action_mix:
#         compile: 1.0
#     thresholds:
#     - metric: p95_end_to_end
#       operator: <=
#       value: 5000
#       unit: milliseconds
#     - metric: error_rate
#       operator: <=
#       value: 0
#       unit: percent
#   - type: performance.soak
#     environment: live
#     workload:
#       scenario: soak
#       concurrent_users: 2
#       duration_seconds: 30
#       data_profile: 120 authored containers
#       action_mix:
#         compile: 1.0
#     thresholds:
#     - metric: p95_end_to_end
#       operator: <=
#       value: 5000
#       unit: milliseconds
#     - metric: error_rate
#       operator: <=
#       value: 0
#       unit: percent
# @forge:end
