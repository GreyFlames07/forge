"""Static verification obligations; never execute tests or contact infrastructure."""

import ast
import re
from collections import defaultdict
from itertools import product
from math import isclose
from pathlib import PurePosixPath
from typing import Any

from .source import ModelInputError, Repository
from .types import Finding, Result

BUILTIN_TYPES = {
    **dict.fromkeys(
        ("unit.happy", "unit.negative", "unit.boundary", "unit.partition", "unit.property"),
        "isolated",
    ),
    **dict.fromkeys(("contract.consumer", "contract.provider", "contract.error"), "isolated"),
    **dict.fromkeys(
        (
            "system.happy",
            "system.negative",
            "system.persisted_outcome",
            "system.critical_path",
            "system.pairwise",
            "system.condition",
            "security.allowed",
            "security.denied",
            "security.cross_tenant",
            "security.zap",
            "performance.load",
            "performance.soak",
            "resilience.retry",
            "resilience.recovery",
            "data.correctness",
            "operational.synthetic",
            "operational.canary",
        ),
        "live",
    ),
}
BASELINES = {
    "code": ("unit.happy", "unit.negative"),
    "interface": ("contract.consumer", "contract.provider", "contract.error"),
    "flow": (
        "system.happy",
        "system.negative",
        "system.persisted_outcome",
        "system.critical_path",
        "system.pairwise",
        "data.correctness",
        "security.allowed",
        "security.denied",
        "security.cross_tenant",
        "security.zap",
        "performance.load",
        "performance.soak",
        "resilience.retry",
        "resilience.recovery",
        "operational.synthetic",
        "operational.canary",
    ),
    "step": ("system.happy", "system.negative"),
    "branch": ("system.happy",),
    "condition_case": ("system.condition",),
}
MANDATORY_DECLARATIONS = {
    "code",
    "component",
    "container",
    "flow",
    "criterion",
    "interface",
    "step",
    "branch",
    "condition_case",
}


def _is_test_support(record: dict[str, Any]) -> bool:
    """Classify code purpose without exempting production by its function/component name."""
    role = record.get("role")
    if role is not None:
        return role == "test_support"
    path = PurePosixPath(record.get("file", "").replace("\\", "/"))
    if any(part in {"test", "tests", "__tests__", "e2e"} for part in path.parts[:-1]):
        return True
    return (
        ".test." in path.name
        or ".spec." in path.name
        or (path.suffix == ".py" and (path.name.startswith("test_") or path.stem.endswith("_test")))
    )


def target_environments(model: dict[str, Any], target: str) -> set[str]:
    """Resolve live target bindings from tests and canonical script metadata."""
    profiles = {
        test["environment"]["profile"]
        for test in model.get("test_case", [])
        if test.get("execution", {}).get("target") == target
        and test.get("environment", {}).get("mode") == "live"
    }
    environments = model.get("system", {}).get("verification_policy", {}).get("environments", {})
    for code in model.get("code", []):
        script = code.get("extensions", {}).get("org.forge.script", {})
        profile = script.get("environment")
        if script.get("operation") == "test" and script.get("target") == target and profile:
            if environments.get(profile, {}).get("mode") != "isolated":
                profiles.add(profile)
    return profiles


# @forge:code
# id: enumerate_condition_cases
# name: Enumerate full conditional coverage
# description: Enumerate every predicate truth assignment from bounded declarative boolean
#   logic, reject unsafe expressions and retain reviewed infeasibility exceptions.
# component: component:model_engine
# symbol: condition_cases
# verification:
#   required: []
#   additional:
#   - type: system.happy
#     environment: live
#   - type: system.negative
#     environment: live
# @forge:end
def condition_cases(edge: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    """Enumerate all Boolean combinations without evaluating project code."""
    design = edge.get("condition_design")
    if design is None:
        raise ModelInputError("Conditional transition needs condition_design")
    predicates = [predicate["id"] for predicate in design["predicates"]]
    if not 1 <= len(predicates) <= 8 or len(set(predicates)) != len(predicates):
        raise ModelInputError("Declare 1–8 unique predicates; split larger decisions")
    if len(design["expression"]) > 1024:
        raise ModelInputError("Condition expression exceeds 1024 characters")
    try:
        expression = ast.parse(design["expression"], mode="eval").body
    except (SyntaxError, RecursionError) as exc:
        raise ModelInputError("Invalid Boolean condition expression") from exc
    used: set[str] = set()

    def evaluate(node: ast.AST, values: dict[str, bool]) -> bool:
        if isinstance(node, ast.Name) and node.id in values:
            used.add(node.id)
            return values[node.id]
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
            return not evaluate(node.operand, values)
        if isinstance(node, ast.BoolOp) and isinstance(node.op, (ast.And, ast.Or)):
            # Visit every operand; short-circuiting must not hide invalid expressions.
            operands = [evaluate(value, values) for value in node.values]
            return all(operands) if isinstance(node.op, ast.And) else any(operands)
        raise ModelInputError("Conditions permit only declared predicate names, and/or/not")

    infeasible = {case["case"]: case for case in design.get("infeasible", [])}
    if len(infeasible) != len(design.get("infeasible", [])):
        raise ModelInputError("Repeated infeasible condition case")
    cases = []
    for bits in product((False, True), repeat=len(predicates)):
        identity = "_".join("t" if bit else "f" for bit in bits)
        values = dict(zip(predicates, bits, strict=True))
        outcome = evaluate(expression, values)
        verification: dict[str, Any] = {
            "required": [{"type": "system.condition", "environment": "live"}]
        }
        if identity in infeasible:
            exception = infeasible[identity]
            verification["exceptions"] = [
                {
                    "type": "system.condition",
                    "reason": exception["reason"],
                    "owner": exception["owner"],
                    "review_condition": exception["review_condition"],
                }
            ]
        cases.append(
            (
                identity,
                {
                    "name": "Condition " + identity,
                    "description": f"Assert predicates {values} and transition taken={outcome}",
                    "values": values,
                    "expected_taken": outcome,
                    "step": edge["step"],
                    "verification": verification,
                },
            )
        )
    if used != set(predicates):
        raise ModelInputError("Expression must reference every declared predicate")
    if set(infeasible) - {identity for identity, _ in cases}:
        raise ModelInputError("Infeasible case does not match the declared predicate vector")
    if len(infeasible) == len(cases):
        raise ModelInputError("Cannot exempt every case of a modeled transition")
    return cases


def verification_rows(
    rows: list[tuple[str, dict[str, Any], str | None]],
) -> list[tuple[str, dict[str, Any], str | None]]:
    """Add individually addressable interface operations to canonical model records."""
    output = list(rows)
    for ref, record, _ in rows:
        if ref.startswith("component:"):
            for interface in record.get("interfaces", []):
                if "id" in interface:
                    output.append((f"{ref}/interface:{interface['id']}", interface, ref))
        if ref.startswith("flow:") and "/step:" in ref:
            for edge in record.get("next", []):
                if edge.get("id"):
                    branch = f"{ref}/branch:{edge['id']}"
                    output.append((branch, edge, ref))
                    if edge.get("condition") or edge.get("condition_design"):
                        try:
                            cases = condition_cases(edge)
                        except ModelInputError:
                            # Validation reports invalid design; discovery stays readable.
                            continue
                        output.extend((f"{branch}/case:{key}", case, branch) for key, case in cases)
    return output


# @forge:code
# id: verification_contract_validation
# name: Verification contract validation
# description: Enforce typed test coverage, baseline obligations, real source anchors
#   and declared live infrastructure without executing customer code or contacting
#   services.
# component: component:model_engine
# symbol: validate_verification
# verification:
#   required: []
# @forge:end
def validate_verification(
    result: Result,
    rows: list[tuple[str, dict[str, Any], str | None]],
    strict: bool = False,
    repository: Repository | None = None,
) -> None:
    """Check deterministic design coverage and optionally repository-owned test anchors.

    Policy presence activates mandatory declarations. Legacy models can be audited explicitly
    with strict=True. Environment declarations are design claims, never runtime evidence.
    """
    policy = result.model["system"].get("verification_policy")
    strict = strict or policy is not None
    rows = verification_rows(rows)
    if not strict and not any(r.get("verification") or r.get("covers") for _, r, _ in rows):
        return
    policy = policy or {"types": {}, "environments": {}}
    registry = dict(BUILTIN_TYPES)

    def fail(code: str, ref: str, message: str) -> None:
        result.findings.append(Finding("verification_" + code, ref, message))

    for name, definition in policy["types"].items():
        if name in registry:
            fail(
                "type_override",
                "system:" + result.model["system"]["id"],
                f"Built-in verification type cannot be overridden: {name}",
            )
        else:
            registry[name] = definition["environment"]
    records = {ref: r for ref, r, _ in rows}
    for profile_name, profile in policy["environments"].items():
        for dependency in profile["dependencies"]:
            if dependency not in records:
                fail(
                    "dependency_missing",
                    "system:" + result.model["system"]["id"],
                    f"Environment {profile_name} names unknown dependency: {dependency}",
                )
    parents = {ref: parent for ref, _, parent in rows}
    for ref, record, _ in rows:
        kind = ref.split(":")[0]
        field = {
            "code": "component",
            "component": "container",
            "container": "system",
            "flow": "scope",
            "entity": "owner",
            "storage": "owner",
        }.get(kind)
        if field and record.get(field):
            parents[ref] = record[field]

    obligations: dict[str, dict[str, dict[str, Any]]] = {}
    for ref, record, _ in rows:
        kind = "interface" if "/interface:" in ref else ref.split(":")[0]
        if "/step:" in ref:
            kind = (
                "condition_case" if "/case:" in ref else "branch" if "/branch:" in ref else "step"
            )
        if (
            kind == "branch"
            and strict
            and (record.get("condition") or record.get("condition_design"))
        ):
            try:
                condition_cases(record)
            except ModelInputError as exc:
                fail("condition_design", ref, str(exc))
        if kind == "step" and strict:
            edges = record.get("next", [])
            ids = [edge.get("id") for edge in edges]
            if len(edges) > 1 or any(
                edge.get("condition") or edge.get("condition_design") for edge in edges
            ):
                if any(identity is None for identity in ids) or len(ids) != len(set(ids)):
                    fail(
                        "branch_identity",
                        ref,
                        "Conditional/fan-out transitions need unique stable ids",
                    )
        if kind == "component" and strict:
            ids = [i.get("id") for i in record.get("interfaces", [])]
            if any(i is None for i in ids) or len(ids) != len(set(ids)):
                fail("interface_identity", ref, "Every interface needs a unique stable id")
        # Tests establish product obligations; their implementation does not recursively
        # acquire obligations of its own, including declarations from older generators.
        # Keep the records and all test-to-product mappings for discovery and validation.
        if kind == "code" and _is_test_support(record):
            continue
        design = record.get("verification")
        if strict and kind in MANDATORY_DECLARATIONS and design is None:
            fail("declaration_missing", ref, "Missing verification declaration")
        if design is None and not (strict and kind in BASELINES):
            continue
        design = design or {"required": []}
        for dependency in design.get("allowed_provider_sandboxes", []):
            if dependency not in records:
                fail("dependency_missing", ref, f"Unknown provider sandbox: {dependency}")
        required = (
            {
                name: {"type": name, "environment": registry[name]}
                for name in BASELINES.get(kind, ())
            }
            if strict
            else {}
        )
        declared: set[str] = set()
        for obligation in design["required"] + design.get("additional", []):
            name = obligation["type"]
            if name in declared:
                fail("duplicate_obligation", ref, f"Repeated obligation: {name}")
            declared.add(name)
            if name not in registry:
                fail("unknown_type", ref, f"Unregistered verification type: {name}")
                continue
            environment = obligation["environment"]
            minimum = registry[name]
            if minimum != "any" and environment != minimum:
                fail("environment_weakened", ref, f"{name} requires {minimum} infrastructure")
                environment = minimum
            required[name] = {**obligation, "environment": environment}
            if "workload" in obligation:
                weights = obligation["workload"]["action_mix"].values()
                if not isclose(sum(weights), 1.0, abs_tol=1e-9):
                    fail("workload_mix", ref, f"{name}: action_mix weights must sum to 1")
        exceptions = design.get("exceptions", [])
        seen_exceptions: set[str] = set()
        for exception in exceptions:
            name = exception["type"]
            if name in seen_exceptions:
                fail("duplicate_exception", ref, f"Repeated exception: {name}")
            seen_exceptions.add(name)
            if name not in required:
                fail("invalid_exception", ref, f"Exception does not match an obligation: {name}")
            else:
                required.pop(name)
                result.findings.append(
                    Finding(
                        "verification_exempt",
                        ref,
                        f"{name}: {exception['reason']} (owner: {exception['owner']}; "
                        f"review: {exception['review_condition']})",
                        "info",
                    )
                )
        if strict and kind == "criterion" and not declared:
            fail("criterion_design_missing", ref, "Criterion needs an explicit verification type")
        for name, obligation in required.items():
            if name.startswith("performance.") and (
                not obligation.get("workload") or not obligation.get("thresholds")
            ):
                fail("performance_design_missing", ref, f"{name}: declare workload and thresholds")
        obligations[ref] = required

    coverage: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    target_profiles: dict[str, set[str]] = defaultdict(set)
    for _, test, _ in rows:
        if test.get("execution") and test.get("environment", {}).get("mode") == "live":
            target_profiles[test["execution"]["target"]].add(test["environment"]["profile"])
    for test_ref, test, _ in rows:
        if not test_ref.startswith("test_case:") or not test.get("covers"):
            continue
        valid = True
        file_suite = test.get("locator") == "file"
        if (
            (not file_suite and not test.get("symbol"))
            or not test.get("execution")
            or not test.get("environment")
        ):
            fail(
                "test_design_missing",
                test_ref,
                "Covered tests need a symbol or file locator, execution.target and environment",
            )
            valid = False
        if len(target_profiles.get(test.get("execution", {}).get("target", ""), set())) > 1:
            fail(
                "target_environment",
                test_ref,
                "A live test target must bind to one profile; split canonical targets",
            )
            valid = False
        environment = test.get("environment", {})
        profile = policy["environments"].get(environment.get("profile"))
        if profile is None or profile["mode"] != environment.get("mode"):
            fail("environment_profile", test_ref, "Missing or inconsistent environment profile")
            valid = False
        if repository is not None:
            try:
                if not repository.exists(test["file"]):
                    raise ModelInputError("Test source does not exist")
                text = repository.read(test["file"])
                symbol = test.get("symbol", "")
                if file_suite and test["file"].endswith(".py"):
                    if not any(
                        isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
                        and node.name.startswith("test_")
                        for node in ast.walk(ast.parse(text))
                    ):
                        raise ModelInputError("File suite contains no Python tests")
                elif file_suite:
                    code = re.sub(r"(?m)^\s*//.*$", "", text)
                    if not re.search(r"(?m)^\s*(?:describe|it|test)(?:\.[a-zA-Z_]+)*\s*\(", code):
                        raise ModelInputError("File suite contains no native test declarations")
                elif test["file"].endswith(".py"):
                    from .extract import symbol_names

                    if symbol not in symbol_names(text):
                        raise ModelInputError("Test symbol does not exist")
                elif not symbol or symbol not in re.sub(r"(?m)^\s*//.*$", "", text):
                    raise ModelInputError("Test locator does not occur in source")
                target = test.get("execution", {}).get("target", "")
                if not target or not repository.exists(f".forge/scripts/test/{target}.sh"):
                    raise ModelInputError("Canonical test target does not exist")
                if profile and profile["mode"] == "live":
                    preflight = profile["preflight"]
                    if target == preflight:
                        raise ModelInputError(
                            "Live preflight must be separate from the test target"
                        )
                    if not repository.exists(f".forge/scripts/test/{preflight}.sh"):
                        raise ModelInputError("Live environment preflight target does not exist")
            except (ModelInputError, SyntaxError) as exc:
                fail("test_source", test_ref, str(exc))
                valid = False
        seen_pairs: set[tuple[str, str]] = set()
        for mapping in test["covers"]:
            subject = mapping["subject"]
            if subject not in records:
                fail("subject_missing", test_ref, f"Unknown verification subject: {subject}")
                continue
            if subject.startswith("criterion:") and subject not in {
                v["criterion"] for v in test["verifies"]
            }:
                fail("criterion_link", test_ref, f"covers must retain a verifies link to {subject}")
                continue
            for name in mapping["types"]:
                if name not in registry:
                    fail("unknown_type", test_ref, f"Unregistered verification type: {name}")
                    continue
                if registry[name] != "any" and environment.get("mode") != registry[name]:
                    fail("test_environment", test_ref, f"{name} requires {registry[name]}")
                    continue
                pair = (subject, name)
                if pair in seen_pairs:
                    fail("duplicate_coverage", test_ref, f"Repeated coverage: {subject} {name}")
                seen_pairs.add(pair)
                if valid:
                    coverage[pair].append(profile or {})
                    edge = {
                        "from": test_ref,
                        "to": subject,
                        "relation": "covers",
                        "description": name + ": " + mapping["description"],
                    }
                    if edge not in result.links:
                        result.links.append(edge)

    for subject, required in obligations.items():
        for name, obligation in required.items():
            dependencies = set(obligation.get("dependencies", []))
            record = records[subject]
            if subject.startswith("flow:") and "/step:" not in subject:
                dependencies.update(step["performs"] for step in record["steps"])
            unknown = dependencies - records.keys()
            if unknown:
                fail("dependency_missing", subject, f"Unknown dependencies: {sorted(unknown)}")
                continue
            if "/step:" in subject:
                step_ref = subject.split("/branch:")[0]
                dependencies.add(records[step_ref]["performs"])
                if "/branch:" in subject:
                    flow_ref = subject.split("/step:")[0]
                    destination = records.get(f"{flow_ref}/step:{record['step']}", {})
                    if destination.get("performs"):
                        dependencies.add(destination["performs"])
            candidates = coverage[(subject, name)]
            matching = False
            for profile in candidates:
                if obligation["environment"] != "any" and (
                    profile.get("mode") != obligation["environment"]
                ):
                    continue
                if obligation["environment"] == "live":
                    # Every declared flow participant must be real. Provider sandboxes and
                    # mocks cannot silently satisfy a live dependency obligation.
                    sandboxes = record.get("verification", {}).get("allowed_provider_sandboxes", [])
                    if any(
                        profile["dependencies"].get(dep) != "real"
                        and not (
                            dep in sandboxes
                            and profile["dependencies"].get(dep) == "provider_sandbox"
                        )
                        for dep in dependencies
                    ):
                        continue
                matching = True
                break
            if not matching:
                reason = "No mapped test" if not candidates else "Environment/dependencies mismatch"
                fail("uncovered", subject, f"{name} [{obligation['environment']}]: {reason}")

    # Parent summaries never substitute for direct coverage of a spanning obligation.
    broken = {
        f.ref
        for f in result.findings
        if f.code.startswith("verification_") and f.severity == "error"
    }
    summaries: dict[str, set[str]] = defaultdict(set)
    for subject in broken:
        pending = [parents.get(subject)]
        if subject.startswith("flow:") and "/step:" not in subject:
            pending.extend(step["performs"] for step in records[subject]["steps"])
        seen = {subject}
        while pending:
            parent = pending.pop()
            if parent and parent not in seen:
                seen.add(parent)
                if parent.startswith(("component:", "container:")):
                    summaries[parent].add(subject)
                pending.append(parents.get(parent))
    for parent, children in sorted(summaries.items()):
        fail("children_incomplete", parent, "Unmet verification in: " + ", ".join(sorted(children)))
