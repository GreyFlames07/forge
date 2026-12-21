"""Validate model relationships, ownership and history beyond JSON Schema."""

from collections import defaultdict
from collections.abc import Callable, Iterator
from typing import Any

from .flows import validate_flow
from .schema import COLLECTIONS, schema_errors
from .source import Repository
from .types import Finding, Result

HistoricalResolver = Callable[[str, dict[str, Any], str], dict[str, str] | None]


def entries(model: dict[str, Any]) -> list[tuple[str, dict[str, Any], str | None]]:
    """Flatten identifiable records while preserving authored parent relationships."""
    output: list[tuple[str, dict[str, Any], str | None]] = [
        (f"system:{model['system']['id']}", model["system"], None)
    ]
    for kind in ("actor", "external_system"):
        for record in model["system"][kind + "s"]:
            output.append((f"{kind}:{record['id']}", record, output[0][0]))
    for kind in COLLECTIONS:
        for record in model[kind]:
            ref = f"{kind}:{record['id']}"
            output.append((ref, record, None))
            if kind == "flow":
                output.extend((f"{ref}/step:{step['id']}", step, ref) for step in record["steps"])
            if kind == "specification":
                for req in record["requirements"]:
                    req_ref = f"requirement:{req['id']}"
                    output.append((req_ref, req, ref))
                    output.extend(
                        (f"criterion:{c['id']}", c, req_ref) for c in req["acceptance_criteria"]
                    )
    return output


def successors(record: dict[str, Any]) -> list[str]:
    """Normalize singular and plural supersession targets."""
    value = record.get("supersedes", [])
    return [value] if isinstance(value, str) else value


def live_entries(model: dict[str, Any]) -> list[tuple[str, dict[str, Any], str | None]]:
    """Select current records without letting retired document children shadow them."""
    rows = entries(model)
    retired = {target for _, record, _ in rows for target in successors(record)}
    inactive = {id(record) for ref, record, _ in rows if ref in retired}
    for spec in model["specification"]:
        for requirement in spec["requirements"]:
            if id(spec) in inactive:
                inactive.add(id(requirement))
            if id(requirement) in inactive:
                inactive.update(id(c) for c in requirement["acceptance_criteria"])
    return [(ref, record, parent) for ref, record, parent in rows if id(record) not in inactive]


def cycles(graph: dict[str, list[str]]) -> list[str]:
    """Find cycle participants without recursion limits on long reference chains."""
    done: set[str] = set()
    cyclic: set[str] = set()
    for root in graph:
        stack: list[tuple[str, bool]] = [(root, False)]
        active: set[str] = set()
        while stack:
            node, leaving = stack.pop()
            if leaving:
                active.discard(node)
                done.add(node)
            elif node in active:
                cyclic.add(node)
            elif node not in done:
                active.add(node)
                stack.append((node, True))
                stack.extend((child, False) for child in graph.get(node, []))
    return sorted(cyclic)


def structural_refs(value: Any) -> Iterator[str]:
    """Extract explicit type and entity identity references."""
    if isinstance(value, dict):
        if "name" in value and "type" in value and "references" in value:
            yield value["references"]
        if set(value) == {"ref"}:
            yield value["ref"]
        else:
            for child in value.values():
                yield from structural_refs(child)
    elif isinstance(value, list):
        for child in value:
            yield from structural_refs(child)


# @forge:code
# id: validate_relationships
# name: Validate Relationships
# description: Check ownership, scope, identity and history while deriving navigation.
# component: component:model_engine
# symbol: validate_model
# verification:
#   required: []
# @forge:end


def validate_model(
    model: dict[str, Any],
    historical_resolver: HistoricalResolver | None = None,
    verification_strict: bool = False,
    repository: Repository | None = None,
) -> Result:
    """Check a merged model and derive single-authority forward/reverse links."""
    result = Result(model)
    for error in schema_errors(model):
        result.findings.append(Finding("schema", "", error))
    if result.findings:
        return result
    all_entries = entries(model)
    retired = {target for _, record, _ in all_entries for target in successors(record)}
    # Classify nested versions by their actual containing document, not just ID.
    # A retained requirement can appear in an old and a replacement specification.
    inactive_objects: set[int] = set()
    for ref, record, _ in all_entries:
        if ref in retired:
            inactive_objects.add(id(record))
    for spec in model["specification"]:
        for req in spec["requirements"]:
            if id(spec) in inactive_objects:
                inactive_objects.add(id(req))
            if id(req) in inactive_objects:
                inactive_objects.update(id(c) for c in req["acceptance_criteria"])
    live_entries = [
        (ref, r, parent) for ref, r, parent in all_entries if id(r) not in inactive_objects
    ]
    grouped: dict[str, list[tuple[dict[str, Any], str | None]]] = defaultdict(list)
    for ref, record, parent in live_entries:
        grouped[ref].append((record, parent))
    records = {ref: rows[0][0] for ref, rows in grouped.items()}
    parents = {ref: rows[0][1] for ref, rows in grouped.items()}
    historical = [
        (ref, record, parent)
        for ref, record, parent in all_entries
        if id(record) in inactive_objects
    ]
    live = set(records)

    def finding(code: str, ref: str, message: str, severity: str = "error") -> None:
        result.findings.append(Finding(code, ref, message, severity))

    for ref, rows in grouped.items():
        if len(rows) > 1:
            finding("duplicate_id", ref, "Identity appears more than once in the live model")
    # A historical document version must itself have unambiguous child identities.
    for spec in model["specification"]:
        child_ids = [f"requirement:{r['id']}" for r in spec["requirements"]]
        child_ids += [
            f"criterion:{c['id']}" for r in spec["requirements"] for c in r["acceptance_criteria"]
        ]
        for child in set(child_ids):
            if child_ids.count(child) > 1:
                finding("duplicate_id", child, "Duplicate identity within a specification version")
    # Duplicate top-level identities are invalid even when superseded.
    top_ids = [ref for ref, _, parent in all_entries if parent is None]
    for ref in sorted(set(top_ids)):
        if top_ids.count(ref) > 1:
            finding("duplicate_id", ref, "Duplicate top-level identity")
    if any(f.code == "duplicate_id" for f in result.findings):
        return result

    def link(owner: str, target: str, relation: str, description: str = "") -> None:
        if target not in live:
            finding("unresolved_reference", owner, f"{relation}: {target} is not a live target")
        edge = {"from": owner, "to": target, "relation": relation}
        if description:
            edge["description"] = description
        result.links.append(edge)

    def historic_link(owner: str, record: dict[str, Any], target: str) -> None:
        resolved = historical_resolver(owner, record, target) if historical_resolver else None
        if resolved:
            result.history.append(resolved)
        else:
            finding(
                "historical_target_unavailable",
                owner,
                f"No proven historical relationship to {target}",
                "warning",
            )

    supersession = {ref: successors(record) for ref, record, _ in all_entries}
    for ref in cycles(supersession):
        finding("supersession_cycle", ref, "Supersession must be acyclic")
    all_ids = {ref for ref, _, _ in all_entries}
    for ref, record, _ in all_entries:
        for target in successors(record):
            if target not in all_ids:
                historic_link(ref, record, target)
            result.links.append({"from": ref, "to": target, "relation": "supersedes"})

    owner_graph: dict[str, list[str]] = {}
    for ref, record in records.items():
        kind = ref.split(":")[0]
        owner = None
        if "/step:" in ref:
            owner = parents[ref]
        elif kind == "actor":
            owner = f"system:{model['system']['id']}"
        elif kind in {
            "container",
            "component",
            "code",
            "test_case",
            "entity",
            "data_structure",
            "storage",
            "flow",
        }:
            field = {
                "container": "system",
                "component": "container",
                "code": "component",
                "test_case": "component",
                "entity": "owner",
                "data_structure": "component",
                "storage": "owner",
                "flow": "scope",
            }[kind]
            owner = record.get(field)
        elif kind in {"requirement", "criterion"}:
            owner = parents[ref]
        owner_graph[ref] = [owner] if owner else []
        if owner:
            link(ref, owner, "belongs_to")
        if kind == "component" and "parent_component" in record:
            parent = record["parent_component"]
            link(ref, parent, "parent_component")
            owner_graph[ref].append(parent)
            if parent in records and records[parent].get("container") != record["container"]:
                finding("ownership", ref, "Parent component belongs to a different container")
    for ref in cycles(owner_graph):
        finding("ownership_cycle", ref, "Containment must be acyclic")

    def ancestors(ref: str) -> set[str]:
        visited: set[str] = set()
        pending = [ref]
        while pending:
            current = pending.pop()
            if current not in visited:
                visited.add(current)
                pending.extend(owner_graph.get(current, []))
        return visited

    link("project:" + model["project"]["id"], model["project"]["system"], "models")
    for ref, record in records.items():
        kind = ref.split(":")[0]
        extensions = record.get("extensions", {})
        if set(extensions) - ({"org.forge.script"} if kind == "code" else set()):
            finding("extension_unvalidated", ref, "Preserved namespaced extension data", "info")
        if kind == "code" and "org.forge.script" in extensions:
            script = extensions["org.forge.script"]
            if "environment" in script:
                profiles = model["system"].get("verification_policy", {}).get("environments", {})
                if script["operation"] != "test" or script["environment"] not in profiles:
                    finding(
                        "script_environment",
                        ref,
                        "Test script environment must name a registered profile",
                    )
            expected = f".forge/scripts/{script['operation']}/{script['target']}.sh"
            if record["file"] != expected:
                finding(
                    "script_entrypoint", ref, "Script metadata must match its canonical file path"
                )
            for target in script["relates_to"]:
                link(ref, target, "script_for")
        if "/step:" in ref:
            link(ref, record["performs"], "performed_by")
            for field in ("inputs", "outputs", "code"):
                for target in record[field]:
                    link(ref, target, field)
            flow = records.get(parents[ref] or "", {})
            performer = record["performs"]
            if not performer.startswith("external_system:"):
                expected = "container:" if flow.get("level") == "container" else "component:"
                if not performer.startswith(expected) or flow.get("scope") not in ancestors(
                    performer
                ):
                    finding(
                        "flow_scope", ref, "Performer must belong to the flow's level and scope"
                    )
            for target in record["code"]:
                if not performer.startswith("external_system:") and performer not in ancestors(
                    target
                ):
                    finding("ownership", ref, "Step code must belong to its performing element")
        elif kind == "flow":
            expected = "system:" if record["level"] == "container" else "container:"
            if not record["scope"].startswith(expected):
                finding("flow_scope", ref, "Flow scope does not match level")
            for target in record["inputs"]:
                link(ref, target, "inputs")
            if "actor" in record["trigger"]:
                link(ref, record["trigger"]["actor"], "triggered_by")
            if "expands" in record:
                ex = record["expands"]
                target = ex["flow"] + "/step:" + ex["step"]
                link(ref, target, "expands")
                outer = records.get(ex["flow"], {})
                if (
                    record["level"] != "component"
                    or outer.get("level") != "container"
                    or records.get(target, {}).get("performs") != record["scope"]
                ):
                    finding(
                        "flow_expansion", ref, "Component flow must expand its container's step"
                    )
            result.findings.extend(validate_flow(ref, record))
        elif kind == "component":
            for interface in record.get("interfaces", []):
                for target in interface["inputs"] + interface["outputs"]:
                    link(ref, target, "interface_type")
        elif kind == "entity":
            if "canonical_structure" in record:
                link(ref, record["canonical_structure"], "canonical_structure")
            if "shape" in record:
                shape = record["shape"]
                if "source" in shape:
                    link(ref, shape["source"], "defined_by")
                for target in structural_refs(shape):
                    link(ref, target, "uses_type")
                pending_shape: list[Any] = [shape]
                while pending_shape:
                    value = pending_shape.pop()
                    if isinstance(value, dict):
                        for key, child in value.items():
                            if key in {"fields", "object"}:
                                names = [field["name"] for field in child]
                                if len(names) != len(set(names)):
                                    finding(
                                        "duplicate_field", ref, "Data field names must be unique"
                                    )
                            pending_shape.append(child)
                    elif isinstance(value, list):
                        pending_shape.extend(value)
            lifecycle = record.get("lifecycle", {})
            for transition in lifecycle.get("transitions", []):
                if any(transition[f] not in lifecycle["states"] for f in ("from", "to")):
                    finding("lifecycle_state", ref, "Transition names an undeclared state")
                if "flow" in transition:
                    link(ref, transition["flow"], "lifecycle_flow")
        elif kind == "data_structure":
            if "entity" in record:
                link(ref, record["entity"], "represents")
            definition = record["definition"]
            if "source" in definition:
                link(ref, definition["source"], "defined_by")
            else:
                for target in structural_refs(definition):
                    link(ref, target, "uses_type")
            pending: list[Any] = [definition]
            while pending:
                item = pending.pop()
                if isinstance(item, dict):
                    for key, value in item.items():
                        if key in {"fields", "object"}:
                            names = [f["name"] for f in value]
                            if len(names) != len(set(names)):
                                finding("duplicate_field", ref, "Data field names must be unique")
                        pending.append(value)
                elif isinstance(item, list):
                    pending.extend(item)
        elif kind == "storage":
            for field in ("entity", "structure", "store"):
                if field in record:
                    link(ref, record[field], field)
        elif kind == "specification":
            for target in record["applies_to"]:
                link(ref, target, "applies_to")
        elif kind == "requirement":
            parent_record = records.get(parents[ref] or "", {})
            parent_scope = parent_record.get("applies_to", [])
            scope = record.get("applies_to", parent_scope)
            for target in scope:
                link(ref, target, "applies_to")
                if target in live and not ancestors(target).intersection(parent_scope):
                    finding(
                        "scope_review",
                        ref,
                        f"Explicit scope {target} is outside parent scope",
                        "warning",
                    )
            for target in record.get("refines", []):
                link(ref, target, "refines")
        elif kind == "test_case":
            targets = [v["criterion"] for v in record["verifies"]]
            if len(targets) != len(set(targets)):
                finding("duplicate_verification", ref, "One explained link per test/criterion pair")
            for verification in record["verifies"]:
                link(ref, verification["criterion"], "verifies", verification["description"])
        elif kind == "decision":
            link(ref, record["from"], "from")
            link(ref, record["to"], "to", record["description"])
        elif kind == "document":
            for target in record["relates_to"]:
                link(ref, target, "explains")
    for ref in cycles({r: v.get("refines", []) for r, v in records.items()}):
        finding("refinement_cycle", ref, "Requirement refinement must be acyclic")
    for ref, record, _ in historical:
        # Historical versions have no current-model ownership or applicability claims.
        targets = []
        if ref.startswith("decision:"):
            targets = [record["from"], record["to"]]
        elif ref.startswith(("specification:", "requirement:")):
            targets = record.get("applies_to", []) + record.get("refines", [])
        for target in targets:
            historic_link(ref, record, target)
    verified = {e["to"] for e in result.links if e["relation"] == "verifies"}
    for ref in records:
        if ref.startswith("criterion:") and ref not in verified:
            finding("missing_test", ref, "No test maps to this criterion", "warning")
    from .verification import validate_verification

    validate_verification(result, live_entries, verification_strict, repository)
    return result
