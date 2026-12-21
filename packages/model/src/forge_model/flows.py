"""Static checks for documented control flow, not a workflow execution engine."""

from typing import Any

from .types import Finding

# @forge:code
# id: validate_flow
# name: Validate Flow
# description: Check conditional edges and structured parallel joins.
# component: component:model_engine
# symbol: validate_flow
# verification:
#   required: []
# @forge:end


def validate_flow(ref: str, flow: dict[str, Any]) -> list[Finding]:
    """Check alternatives, structured parallel regions, joins and reachability."""
    findings: list[Finding] = []
    steps = {s["id"]: s for s in flow["steps"]}

    def report(code: str, step: str, text: str, severity: str = "error") -> None:
        findings.append(Finding(code, f"{ref}/step:{step}", text, severity))

    graph: dict[str, list[str]] = {}
    predecessors: dict[str, set[str]] = {step: set() for step in steps}
    joins: dict[str, str] = {}
    for sid, step in steps.items():
        edges = step["next"]
        conditions = [e.get("condition") for e in edges]
        if "parallel" in step:
            parallel = step["parallel"]
            graph[sid] = parallel["branches"]
            if edges:
                report("parallel_successor", sid, "A fork must have an empty next list")
            join = parallel["join"]
            if join not in steps or join == sid or join in parallel["branches"]:
                report("parallel_join", sid, "Join must be a distinct existing step")
            if join in joins:
                report("parallel_join", sid, "Join is already owned by another fork")
            joins[join] = sid
        else:
            graph[sid] = [e["step"] for e in edges]
        if any(c is not None for c in conditions):
            if any(c is None or not c.strip() for c in conditions):
                report("conditional_choice", sid, "Conditional and unconditional edges cannot mix")
            if conditions.count("else") > 1 or conditions == ["else"]:
                report(
                    "conditional_default", sid, "At most one else after non-default alternatives"
                )
            ordinary = [c for c in conditions if c is not None and c != "else"]
            if len(set(ordinary)) != len(ordinary):
                report(
                    "conditional_choice", sid, "Identical conditions are overlapping alternatives"
                )
            report(
                "condition_review",
                sid,
                "Review prose for exclusive cases; notation is not semantic proof",
                "info",
            )
            if "else" not in conditions:
                report(
                    "conditional_gap", sid, "No default: unmatched cases are unspecified", "warning"
                )
        elif len(edges) > 1:
            report(
                "conditional_choice", sid, "Several unconditional edges require explicit parallel"
            )
        for target in graph[sid]:
            if target not in steps:
                report("flow_target", sid, f"Unknown step {target}")
            else:
                predecessors[target].add(sid)
    if any(f.severity == "error" for f in findings):
        return findings

    def reachable(start: str, stop: str | None = None) -> set[str]:
        seen: set[str] = set()
        pending = [start]
        while pending:
            node = pending.pop()
            if node not in seen and node != stop:
                seen.add(node)
                pending.extend(graph[node])
        return seen

    reachable_steps = reachable(flow["steps"][0]["id"])
    for sid in steps.keys() - reachable_steps:
        report("flow_unreachable", sid, "Step is unreachable from entry")
    regions: dict[str, set[str]] = {}
    for join, fork in joins.items():
        branches = steps[fork]["parallel"]["branches"]
        branch_regions = [reachable(branch, join) for branch in branches]
        union: set[str] = set()
        for entry, region in zip(branches, branch_regions, strict=True):
            if union.intersection(region):
                report("parallel_overlap", fork, "Parallel branches overlap before their join")
            union.update(region)
            if fork in region:
                report("parallel_escape", fork, "Branch loops across its fork boundary")
            if join not in reachable(entry):
                report("parallel_escape", entry, "Branch cannot reach its join")
            for node in region:
                if not graph[node]:
                    report("parallel_escape", node, "Branch terminates before its join")
                permitted = region | ({fork} if node == entry else set())
                if predecessors[node] - permitted:
                    report("parallel_entry", node, "Incoming edge enters a branch from outside")
        if predecessors[join] - union:
            report("parallel_join", join, "Join receives control from outside its branch regions")
        regions[fork] = union | {fork, join}
    forks = list(regions)
    for index, a in enumerate(forks):
        for b in forks[index + 1 :]:
            intersection = regions[a] & regions[b]
            # Sequential regions may share an end/start node, never an inner region.
            if len(intersection) > 1 and not (regions[a] <= regions[b] or regions[b] <= regions[a]):
                report("parallel_nesting", a, "Parallel regions must be properly nested")
    return findings
