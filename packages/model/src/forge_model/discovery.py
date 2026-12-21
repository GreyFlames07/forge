"""Bounded, explainable discovery indexes for agents that read repository files themselves."""

import re
from collections import Counter
from pathlib import PurePosixPath
from typing import Any

from .queries import records
from .source import ModelInputError
from .types import Result
from .validation import live_entries
from .verification import target_environments, verification_rows

STOP_WORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "by",
    "can",
    "for",
    "from",
    "how",
    "i",
    "in",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "this",
    "to",
    "use",
    "we",
    "with",
    "want",
    "which",
    "what",
    "change",
    "find",
}


def words(text: str) -> set[str]:
    """Tokenize local names and prose; this is lexical matching, not semantic inference."""
    expanded = re.sub(r"([a-z])([A-Z])", r"\1 \2", text)
    return set(re.findall(r"[a-z0-9]+", expanded.lower())) - STOP_WORDS


def summary(record: dict[str, Any], limit: int = 180) -> str:
    """Return a bounded description without nested records or whole document bodies."""
    value = next(
        (record.get(k) for k in ("statement", "description", "purpose", "role") if record.get(k)),
        record.get("name", ""),
    )
    text = " ".join(str(value).split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def show_record(result: Result, ref: str) -> dict[str, Any]:
    """Expand one live record, preserving its exact content and source location."""
    live = records(result)
    rows = verification_rows(live_entries(result.model))
    live.update({r: value for r, value, _ in rows if "/interface:" in r or "/branch:" in r})
    if ref not in live:
        raise ModelInputError("Unknown or retired model item: " + ref)
    parents = {r: p for r, _, p in rows}
    parent = parents.get(ref)
    location_ref: str | None = ref
    while location_ref is not None and location_ref not in result.locations:
        location_ref = parents.get(location_ref)
    return {
        "ref": ref,
        "record": live[ref],
        "location": result.locations.get(location_ref or ""),
        "parent": parent,
        "freshness": result.freshness.get(ref, "unreviewed"),
    }


# @forge:code
# id: discover_model_context
# name: Discover relevant model context
# description: Rank explicit scope, local lexical matches and explained design relationships;
#   return a bounded reading index with honest omissions instead of nested document
#   bundles.
# component: component:model_engine
# symbol: discover
# verification:
#   required: []
# @forge:end
def discover(
    result: Result,
    scopes: list[str],
    task: str | None = None,
    required_flows: list[str] | None = None,
    limit: int = 12,
    full: bool = False,
) -> dict[str, Any]:
    """Select relevant source pointers, requirements and decisions with deterministic reasons."""
    if not 1 <= limit <= 100:
        raise ModelInputError("Context limit must be between 1 and 100")
    try:
        live = records(result)
        live.update(
            {
                r: value
                for r, value, _ in verification_rows(live_entries(result.model))
                if "/interface:" in r or "/branch:" in r
            }
        )
    except ModelInputError:
        live = {}
    parents = (
        {ref: parent for ref, _, parent in verification_rows(live_entries(result.model))}
        if live
        else {}
    )
    for ref, record in live.items():
        for key in ("component", "container", "system", "owner"):
            if isinstance(record.get(key), str) and record[key] in live:
                parents[ref] = record[key]
                break
    candidates: dict[str, tuple[int, list[str]]] = {}
    seeds: set[str] = set()
    missing = []
    unmodeled: dict[str, list[str]] = {}
    unmodeled_candidates: set[str] = set()
    missing_flows = []

    def add(ref: str, rank: int, reason: str) -> None:
        if ref not in live:
            return
        prior_rank, reasons = candidates.get(ref, (rank, []))
        if reason not in reasons and len(reasons) < 3:
            reasons.append(reason)
        candidates[ref] = (min(rank, prior_rank), reasons)

    for requested in scopes:
        scope = requested if requested in live else str(PurePosixPath(requested))
        matches = (
            {scope}
            if scope in live
            else {
                ref
                for ref, location in result.locations.items()
                if location["file"] == scope or location["file"].startswith(scope.rstrip("/") + "/")
            }
        )
        matches &= live.keys()
        if not matches:
            source_paths = [
                p
                for p in result.source.get("files", {})
                if p == scope or p.startswith(scope.rstrip("/") + "/")
            ]
            if source_paths:
                unmodeled_candidates.update(source_paths)
                for path in sorted(source_paths)[:limit]:
                    unmodeled.setdefault(path, []).append(requested)
            else:
                missing.append(requested)
        for ref in matches:
            seeds.add(ref)
            add(ref, 0, "Explicit scope: " + scope)
    query = words(task or "")
    task_matches: list[tuple[int, str]] = []
    if query:
        for ref, record in live.items():
            score = sum(
                weight * len(query & words(text))
                for weight, text in [
                    (6, ref),
                    (5, str(record.get("name", ""))),
                    (4, result.locations.get(ref, {}).get("file", "")),
                    (2, summary(record, 1000)),
                ]
            )
            if score:
                task_matches.append((-score, ref))
        for _, ref in sorted(task_matches)[:5]:
            seeds.add(ref)
            add(
                ref,
                1,
                "Lexical task match: "
                + ", ".join(
                    sorted(
                        query
                        & words(
                            ref
                            + " "
                            + str(live[ref].get("name", ""))
                            + " "
                            + summary(live[ref], 1000)
                            + " "
                            + result.locations.get(ref, {}).get("file", "")
                        )
                    )
                ),
            )
    for ref in required_flows or []:
        if ref not in live or not ref.startswith("flow:") or "/step:" in ref:
            missing_flows.append(ref)
        else:
            seeds.add(ref)
            add(ref, 0, "Required design flow")
    if not scopes and not query and not required_flows:
        for ref in live:
            if ref.startswith(("system:", "container:")):
                seeds.add(ref)
                add(ref, 0, "Project architecture entry point")
    # Ownership supplies governing scope, never a traversal from ancestors into all siblings.
    ancestors: set[str] = set(seeds)
    distances = {ref: 0 for ref in seeds}
    affinity = set().union(*(words(ref + " " + str(live[ref].get("name", ""))) for ref in seeds))
    affinity -= {"model", "architecture", "forge", "shared", "code", "component", "requirement"}
    for seed in sorted(seeds):
        parent = parents.get(seed)
        seen = {seed}
        distance = 0
        while parent and parent not in seen:
            distance += 1
            seen.add(parent)
            ancestors.add(parent)
            distances[parent] = min(distance, distances.get(parent, distance))
            add(parent, 2 + distance, "Owns or contains " + seed)
            parent = parents.get(parent)
    selected_requirements = set()
    for ref, record in live.items():
        if not ref.startswith("requirement:"):
            continue
        spec = live.get(parents.get(ref) or "", {})
        scope = record.get("applies_to", spec.get("applies_to", []))
        matched = set(scope) & ancestors
        if ref in ancestors or matched:
            selected_requirements.add(ref)
            add(
                ref,
                1
                if ref in ancestors or set(scope) & seeds
                else 2
                if affinity & words(ref + " " + summary(record, 1000))
                else 3 + min(distances[target] for target in matched),
                "Governs " + ", ".join(sorted(matched)) if matched else "Owns selected criterion",
            )
    related = ancestors | selected_requirements
    script_errors = {f.ref for f in result.findings if f.severity == "error"}
    scripts = {
        ref: record["extensions"]["org.forge.script"]
        for ref, record in live.items()
        if ref.startswith("code:")
        and ref not in script_errors
        and "org.forge.script" in record.get("extensions", {})
    }
    for ref, script in scripts.items():
        targets = set(script["relates_to"]) & related
        if targets:
            rank = 1 + min(candidates[target][0] for target in targets)
            add(ref, rank, "Native script for " + ", ".join(sorted(targets)))
    for ref, record in live.items():
        if ref.startswith("decision:") and (
            {record["from"], record["to"]} & related or ref in seeds
        ):
            endpoints = {record["from"], record["to"]}
            rank = (
                1
                if endpoints & seeds or ref in seeds
                else 1 + min(candidates[target][0] for target in endpoints & related)
            )
            add(ref, rank, "Explains " + record["from"] + " → " + record["to"])
            for endpoint in (record["from"], record["to"]):
                add(endpoint, rank + 1, "Endpoint of " + ref)
        elif ref.startswith("document:") and set(record.get("relates_to", [])) & related:
            add(ref, 4, "Supporting design linked to selected scope")
    for seed in sorted(seeds):
        record = live[seed]
        for target in record.get("relates_to", []):
            add(target, 2, "Explicit design reference from " + seed)
        if seed.startswith("flow:") and "/step:" not in seed:
            for step in record["steps"]:
                add(step["performs"], 2, "Performs a step in " + seed)
                for code in step["code"]:
                    add(code, 2, "Implements a step in " + seed)
        if seed.startswith(("container:", "component:", "requirement:")):
            for ref, parent in parents.items():
                if parent == seed:
                    add(ref, 2, "Direct child of " + seed)
    selected_criteria = {
        ref
        for ref, parent in parents.items()
        if ref.startswith("criterion:") and parent in selected_requirements
    }
    for ref, record in live.items():
        matched_subjects = {
            mapping["subject"]
            for mapping in record.get("covers", [])
            if mapping["subject"] in related
        }
        if ref.startswith("test_case:") and matched_subjects:
            add(ref, 2, "Typed verification for " + ", ".join(sorted(matched_subjects)))
        if ref.startswith("test_case:") and any(
            v["criterion"] in selected_criteria for v in record.get("verifies", [])
        ):
            add(ref, 5, "Authored verification design for a relevant requirement")
    ordered = sorted(candidates, key=lambda ref: (candidates[ref][0], ref))
    chosen = ordered[:limit]
    groups: dict[str, list[dict[str, Any]]] = {
        name: []
        for name in [
            "scripts",
            "architecture",
            "requirements",
            "decisions",
            "documents",
            "verification_design",
        ]
    }
    files: dict[str, dict[str, Any]] = {}
    for ref in chosen:
        location_ref: str | None = ref
        seen_locations: set[str] = set()
        while location_ref is not None and location_ref not in result.locations:
            if location_ref in seen_locations:
                location_ref = None
                break
            seen_locations.add(location_ref)
            location_ref = parents.get(location_ref)
        location = result.locations.get(location_ref or "")
        record = live[ref]
        row = {
            "ref": ref,
            "name": str(record.get("name", ref.split(":", 1)[1]))[:100],
            "summary": summary(record),
            "location": location,
            "freshness": result.freshness.get(ref, "unreviewed"),
            "reasons": candidates[ref][1],
            "read_more": f"forge model show {ref}",
        }
        if record.get("symbol"):
            row["symbol"] = record["symbol"]
        if ref.startswith("test_case:") and record.get("execution"):
            row["environment"] = record.get("environment", {})
            row["coverage_types"] = sorted(
                {name for mapping in record.get("covers", []) for name in mapping["types"]}
            )
            command = ["forge", "test"]
            if record.get("environment", {}).get("mode") == "live":
                command.extend(["--environment", record["environment"]["profile"]])
            row["command"] = [*command, record["execution"]["target"]]
        if ref in scripts:
            script = scripts[ref]
            row.update(
                {
                    key: script[key]
                    for key in ["operation", "target", "requires", "arguments", "effects"]
                }
            )
            row.update(
                command=["forge", script["operation"], script["target"]],
                native_command=["bash", record["file"]],
                help=["forge", script["operation"], script["target"], "--", "--help"],
                working_directory=".",
                path_base="project_root",
            )
            if script["operation"] == "test":
                profiles = sorted(target_environments(result.model, script["target"]))
                if profiles:
                    row["environment_profiles"] = profiles
                if len(profiles) == 1:
                    command = ["forge", "test", "--environment", profiles[0], script["target"]]
                    row["command"] = command
                    row["help"] = [*command, "--", "--help"]
        group = (
            "scripts"
            if ref in scripts
            else "requirements"
            if ref.startswith(("requirement:", "criterion:", "specification:"))
            else "decisions"
            if ref.startswith("decision:")
            else "documents"
            if ref.startswith("document:")
            else "verification_design"
            if ref.startswith("test_case:")
            else "architecture"
        )
        groups[group].append(row)
        if location:
            path = location["file"]
            files.setdefault(path, {"path": path, "items": []})["items"].append(ref)
    for path, requested_scopes in unmodeled.items():
        if len(files) >= limit:
            break
        files.setdefault(
            path,
            {
                "path": path,
                "items": [],
                "modeled": False,
                "reasons": ["Explicit source path: " + s for s in requested_scopes],
            },
        )
    counts = Counter(f.severity for f in result.findings)
    payload: dict[str, Any] = {
        "format_version": "3.0.0",
        "task": task,
        "scopes": scopes,
        "source": {
            k: result.source.get(k)
            for k in ["revision", "tree_state", "input_digest", "model_digest"]
        },
        "index": groups,
        "files": list(files.values()),
        "context_valid": not (missing or missing_flows or counts["error"]),
        "missing_scopes": missing,
        "missing_flows": missing_flows,
        "selection": {
            "method": "Explicit scope, lexical task matching and typed model relationships",
            "returned": len(chosen),
            "candidates": len(ordered),
            "limit": limit,
            "truncated": len(ordered) > limit
            or len(unmodeled_candidates)
            > sum(row.get("modeled") is False for row in files.values()),
            "files_returned": len(files),
            "unmodeled_files_found": len(unmodeled_candidates),
            "task_matches": len(task_matches),
        },
        "diagnostics": {"counts": dict(counts), "details_command": "forge model validate --json"},
        "limitations": [
            "Model mappings are partial; use native file search for unmapped source.",
            "Lexical matching is not semantic search or complete dependency analysis.",
            "Authored verification links are design, not execution results.",
        ],
    }
    if full:
        payload["records"] = {ref: live[ref] for ref in chosen}
    return payload
