"""One model-context contract and explicit handoff/acceptance obligations for agents."""

import json
from pathlib import Path
from typing import Any

from forge_model.queries import records
from forge_model.source import ModelInputError
from forge_model.types import Result

from .common import CliError, safe, validate_contract, write_private

# @forge:code
# id: shared_agent_context
# name: Shared agent context contract
# description: Close scoped model context over flows, criteria and tests and expose staged
#   blockers without treating model coverage or review assertions as execution evidence.
# component: component:cli_model_views
# symbol: complete_context
# @forge:end


def complete_context(
    root: Path,
    result: Result,
    payload: dict[str, Any],
    scopes: list[str],
    required_flows: list[str],
    origin: str,
) -> dict[str, Any]:
    """Expand obligations and validate the common versioned context envelope."""
    selected = set(payload["records"])
    blockers: list[dict[str, str]] = []

    def block(code: str, ref: str, detail: str, stage: str = "acceptance") -> None:
        blockers.append({"code": code, "ref": ref, "detail": detail, "stage": stage})

    try:
        live = records(result)
    except ModelInputError as exc:
        live = {}
        block("model_unqueryable", "", str(exc), "dispatch")
    policy = payload["maintenance"]["check_inventory"]
    usable_policy = policy or {}
    if policy:
        try:
            validate_contract(policy, "checks")
        except CliError as exc:
            block("check_inventory_invalid", ".forge/checks.yaml", str(exc), "dispatch")
            usable_policy = {}
    configured_reviews = usable_policy.get("review_refs", [])
    selected.update(ref for ref in configured_reviews if ref in live)
    anchors = {ref for ref in live if ref in scopes}
    for scope in scopes:
        matches = {
            ref
            for ref, loc in result.locations.items()
            if loc.get("file") == scope or loc.get("file", "").startswith(scope.rstrip("/") + "/")
        }
        anchors.update(matches)
        if scope not in live and not matches:
            block(
                "scope_unmapped",
                scope,
                "Map this source path to model records before coding.",
                "dispatch",
            )
    if not scopes:
        anchors = set(live)
    # Code ownership identifies flows even when navigation requires more than two hops.
    anchors |= {
        e["to"] for e in result.links if e["from"] in anchors and e["relation"] == "belongs_to"
    }
    for ref, record in live.items():
        if ref.startswith("flow:") and "/step:" not in ref:
            participants = {step.get("performs") for step in record.get("steps", [])}
            participants.update(
                code for step in record.get("steps", []) for code in step.get("code", [])
            )
            if participants & anchors:
                selected.add(ref)
    for ref in required_flows:
        if ref not in live or not ref.startswith("flow:") or "/step:" in ref:
            block(
                "required_flow_missing",
                ref,
                "Configure a live model flow for this journey.",
                "dispatch",
            )
        else:
            selected.add(ref)

    # Explicit child scopes override a specification's broader applicability.
    def applicable_child(ref: str) -> bool:
        targets = set(live[ref].get("applies_to", []))
        return not ref.startswith("requirement:") or not targets or bool(targets & selected)

    # Follow authored contracts, children of obligations, and incoming test verification.
    # Never expand every child of a system/container just because it is an ancestor.
    while True:
        previous = set(selected)
        for edge in result.links:
            a, b, relation = edge["from"], edge["to"], edge["relation"]
            if a in selected and b in live and relation != "supersedes":
                selected.add(b)
            if (
                b in selected
                and a in live
                and (
                    relation in {"verifies", "applies_to", "relates_to"}
                    or (a.startswith("decision:") and relation in {"from", "to"})
                    or (
                        relation == "belongs_to"
                        and b.startswith(("specification:", "requirement:", "flow:"))
                        and applicable_child(a)
                    )
                )
            ):
                selected.add(a)
        if selected == previous:
            break
    selected &= live.keys()
    flows = sorted(ref for ref in selected if ref.startswith("flow:") and "/step:" not in ref)
    criteria = sorted(ref for ref in selected if ref.startswith("criterion:"))
    tests = sorted(ref for ref in selected if ref.startswith("test_case:"))
    if not flows:
        block("flows_unmapped", "", "Identify the affected complete user flows before acceptance.")
    if not criteria:
        block("criteria_unmapped", "", "Model observable acceptance criteria for this scope.")
    coverage = {
        ref: sorted(
            test
            for test in tests
            if any(v.get("criterion") == ref for v in live[test].get("verifies", []))
        )
        for ref in criteria
    }
    for ref, mapped in coverage.items():
        if not mapped:
            block("criterion_tests_missing", ref, "Author a native test mapped to this criterion.")
    flow_criteria: dict[str, list[str]] = {}
    for flow in flows:
        owners = {
            edge["from"]
            for edge in result.links
            if edge["from"].startswith("requirement:")
            and edge["from"] in selected
            and edge["relation"] == "applies_to"
            and (edge["to"] == flow or edge["to"].startswith(flow + "/step:"))
        }
        mapped = sorted(
            edge["from"]
            for edge in result.links
            if edge["to"] in owners
            and edge["from"] in criteria
            and edge["relation"] == "belongs_to"
        )
        flow_criteria[flow] = mapped
        if not mapped:
            block(
                "flow_criteria_missing",
                flow,
                "Link observable criteria and native tests to this complete flow.",
            )
    test_obligations = []
    for ref in tests:
        location = result.locations.get(ref) or {}
        file = live[ref].get("file") or location.get("file")
        available = bool(file and safe(root, file).is_file())
        test_obligations.append({"ref": ref, "file": file, "available": available})
        if not available:
            block("test_source_missing", ref, "Restore or correct the mapped native test source.")
    for ref in configured_reviews:
        if ref not in live:
            block(
                "review_reference_missing",
                ref,
                "Repair the configured architecture review ref.",
                "dispatch",
            )
    review_refs = selected | (set(configured_reviews) & live.keys())
    review_obligations = []
    for ref in sorted(review_refs):
        status = result.freshness.get(ref, "unreviewed")
        review_obligations.append({"ref": ref, "status": status})
        if status != "reviewed":
            block(
                "architecture_review_required",
                ref,
                "Review affected architecture against the candidate; model freshness is "
                "not authenticated maintainer approval.",
            )
    for finding in payload["findings"]:
        if finding["severity"] == "error":
            block("model_invalid", finding.get("ref", ""), finding["message"], "dispatch")
    if not policy or not policy.get("checks"):
        block(
            "check_inventory_missing",
            ".forge/checks.yaml",
            "Configure the authoritative native acceptance checks.",
        )
    test_operations = {
        name: operation
        for name, operation in payload["maintenance"]["operations"].get("operations", {}).items()
        if name == "test" or name.startswith("test/")
    }
    if flows and not test_operations:
        block(
            "verification_target_missing",
            ".forge/operations.yaml",
            "Configure a real environment-bound Forge test operation for these flows.",
        )
    for name in test_operations:
        script = ".forge/scripts/" + name + ".sh"
        if not safe(root, script).is_file():
            block("test_dispatcher_missing", name, "Author the native test wrapper at " + script)
    for message in payload["maintenance"]["guidance_findings"]:
        block("guidance_mismatch", "", message)
    payload.update(
        {
            "schema_version": "1.0.0",
            "origin": origin,
            "scopes": scopes,
            "records": {ref: live[ref] for ref in sorted(selected)},
            "locations": {ref: result.locations.get(ref) for ref in sorted(selected)},
            "freshness": {ref: result.freshness.get(ref, "unreviewed") for ref in sorted(selected)},
            "obligations": {
                "flows": flows,
                "required_flows": sorted(set(required_flows)),
                "criteria": coverage,
                "flow_criteria": flow_criteria,
                "tests": test_obligations,
                "reviews": review_obligations,
                "checks": policy,
                "verification": {
                    "operations": payload["maintenance"]["operations"],
                    "environments": payload["maintenance"]["environment_policy"],
                    "rule": "Run connected E2E through configured Forge test scripts against "
                    "the exact candidate; local CLI is a real target. Missing infrastructure "
                    "blocks acceptance. Mocks and annotations are supporting evidence only.",
                },
                "approval": "Maintainer review is required before merge or deployment; "
                "this context grants no approval or execution evidence.",
            },
            "blockers": blockers,
            "dispatch_allowed": not any(b["stage"] == "dispatch" for b in blockers),
            "context_complete": not blockers,
        }
    )
    validate_contract(payload, "agent-context")
    return payload


def require_dispatch(payload: dict[str, Any], destination: Path) -> None:
    """Retain the actual packet, then reject unsafe native handoffs with actionable reasons."""
    validate_contract(payload, "agent-context")
    write_private(destination, payload)
    blockers = [b for b in payload["blockers"] if b["stage"] == "dispatch"]
    if blockers or not payload["dispatch_allowed"]:
        raise CliError(
            "Agent context blocked: "
            + "; ".join(f"{b['code']} [{b['ref']}]: {b['detail']}" for b in blockers)
        )


def load_packet(text: str) -> dict[str, Any]:
    """Decode a context produced by the public context command, preserving validation."""
    payload: dict[str, Any] = json.loads(text)
    validate_contract(payload, "agent-context")
    return payload


def candidate_context(
    root: Path,
    scopes: list[str],
    required_flows: list[str],
    origin: str,
    destination: Path,
    *,
    execution_policy: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Refresh obligations against candidate bytes and retain blockers for proposal review."""
    from .views import context

    text, _ = context(
        root,
        scopes,
        "Review candidate obligations",
        "review",
        "json",
        required_flows=required_flows,
        origin=origin,
        execution_policy=execution_policy,
    )
    packet = load_packet(text)
    write_private(destination, packet)
    return {
        key: packet[key]
        for key in (
            "schema_version",
            "source",
            "origin",
            "scopes",
            "dispatch_allowed",
            "context_complete",
            "blockers",
        )
    }


def acceptance_blocked(packet: dict[str, Any]) -> bool:
    """Keep incomplete mappings unverified; outstanding architecture reviews await review."""
    return any(b["code"] != "architecture_review_required" for b in packet["blockers"])
