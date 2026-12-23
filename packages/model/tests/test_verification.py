"""Deterministic verification contracts across source, graph and environment boundaries."""

import copy
import json
import shutil
from pathlib import Path
from typing import Any

import pytest
import yaml

from forge_model import crawl
from forge_model.discovery import discover, show_record
from forge_model.schema import schema_errors
from forge_model.source import Repository
from forge_model.validation import entries, validate_model
from forge_model.verification import BASELINES, condition_cases


@pytest.fixture
def covered_model() -> dict[str, Any]:
    """Construct a connected model whose declared baseline obligations are all covered."""
    model = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())["model"]
    dependencies = {
        ref: "real"
        for ref, _, _ in entries(model)
        if ref.startswith(("container:", "component:", "external_system:"))
    }
    model["system"]["verification_policy"] = {
        "schema_version": "1.0.0",
        "types": {},
        "environments": {
            "beta": {"mode": "live", "dependencies": dependencies, "preflight": "check_beta"},
            "local_unit": {"mode": "isolated", "dependencies": {}},
        },
    }
    covered = []
    for ref, record, _ in entries(model):
        kind = ref.split(":")[0]
        if "/step:" in ref:
            kind = "step"
        if kind in {"code", "component", "container", "flow", "criterion", "step"}:
            names = BASELINES.get(kind, ())
            if kind == "criterion":
                names = ("system.happy",)
            record["verification"] = {
                "required": [
                    {
                        "type": name,
                        "environment": "isolated" if name.startswith("unit.") else "live",
                    }
                    for name in names
                ]
            }
            for obligation in record["verification"]["required"]:
                if obligation["type"].startswith("performance."):
                    obligation.update(
                        {
                            "workload": {
                                "scenario": "expected",
                                "concurrent_users": 4,
                                "duration_seconds": 3,
                                "data_profile": "Seeded fixture",
                                "action_mix": {"read": 1.0},
                            },
                            "thresholds": [
                                {
                                    "metric": "latency_p95",
                                    "operator": "<=",
                                    "value": 5000,
                                    "unit": "ms",
                                }
                            ],
                        }
                    )
            if names:
                covered.append(
                    {
                        "subject": ref,
                        "types": list(names),
                        "description": "Assert the scenario's observable outcome.",
                    }
                )
    test = model["test_case"][0]
    test["covers"] = [c for c in covered if not c["subject"].startswith("code:")]
    test["environment"] = {"mode": "live", "profile": "beta"}
    test["execution"] = {"target": "local"}
    test["verifies"] = [
        {"criterion": ref, "description": "Assert the criterion's observable outcome."}
        for ref, _, _ in entries(model)
        if ref.startswith("criterion:")
    ]
    unit = model["test_case"][1]
    unit["covers"] = [c for c in covered if c["subject"].startswith("code:")]
    unit["environment"] = {"mode": "isolated", "profile": "local_unit"}
    unit["execution"] = {"target": "unit"}
    return model


def issues(model: dict[str, Any], **kwargs: Any) -> list[Any]:
    """Return verification failures without conflating them with unrelated diagnostics."""
    return [
        f
        for f in validate_model(model, **kwargs).findings
        if f.code.startswith("verification_") and f.severity == "error"
    ]


def test_complete_policy_and_source_are_valid(
    covered_model: dict[str, Any], tmp_path: Path
) -> None:
    """Existing source anchors and script targets satisfy a complete static design."""
    test = covered_model["test_case"][0]
    source = tmp_path / test["file"]
    source.parent.mkdir(parents=True)
    source.write_text(
        "\n".join(
            f"def {t['symbol']}():\n    raise RuntimeError('never import me')\n"
            for t in covered_model["test_case"]
        )
    )
    script = tmp_path / ".forge/scripts/test/local.sh"
    script.parent.mkdir(parents=True)
    script.write_text("touch must-not-execute\n")
    (script.parent / "check_beta.sh").write_text("touch must-not-preflight\n")
    (script.parent / "unit.sh").write_text("touch must-not-unit-test\n")
    assert not schema_errors(covered_model)
    assert not issues(covered_model, repository=Repository(tmp_path))
    assert not (tmp_path / "must-not-execute").exists()
    assert not (tmp_path / "must-not-preflight").exists()
    assert not (tmp_path / "must-not-unit-test").exists()


# @forge:test_case
# description: Remove C4 mappings and prove an empty declaration cannot remove mandatory
#   happy/negative obligations; failures aggregate to the owning component and container.
# id: verification_baseline_cannot_be_omitted
# name: Verification baseline enforcement
# symbol: test_baselines_cannot_be_omitted
# verifies:
# - criterion: criterion:verification_baseline_enforcement
#   description: Typed unmet obligations remain errors even when their declaration
#     is emptied.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:verification_contract_validation
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:verification_baseline_enforcement
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_baselines_cannot_be_omitted(covered_model: dict[str, Any]) -> None:
    """An empty required list cannot turn off the fixed C4 baseline."""
    covered_model["code"][0]["verification"] = {"required": []}
    test = covered_model["test_case"][1]
    test["covers"] = [c for c in test["covers"] if c["subject"] != "code:read_document"]
    findings = issues(covered_model)
    assert {"unit.happy", "unit.negative"} == {
        f.message.split()[0] for f in findings if f.ref == "code:read_document"
    }
    assert any(f.ref == "component:knowledge_repository" for f in findings)
    assert any(f.ref == "container:application" for f in findings)


@pytest.mark.parametrize("replacement", ["mock", "stub", "provider_sandbox"])
# @forge:test_case
# description: Replace a real flow participant with mock, stub and provider sandbox
#   metadata and prove each fails connected verification obligations despite the live
#   flag.
# id: verification_live_dependencies
# name: Verification live dependency fidelity
# symbol: test_live_flow_requires_real_participants
# verifies:
# - criterion: criterion:verification_environment_fidelity
#   description: Live flow obligations cannot be fulfilled with substituted participants.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:verification_environment_fidelity
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_live_flow_requires_real_participants(
    covered_model: dict[str, Any],
    replacement: str,
) -> None:
    """A live flag cannot hide substitutions for real flow participants."""
    profile = covered_model["system"]["verification_policy"]["environments"]["beta"]
    profile["dependencies"]["container:application"] = replacement
    assert any(f.ref == "flow:read_note" and "mismatch" in f.message for f in issues(covered_model))


def test_isolated_cannot_satisfy_live(covered_model: dict[str, Any]) -> None:
    """Changing both flags consistently still cannot satisfy a live obligation."""
    policy = covered_model["system"]["verification_policy"]
    policy["environments"]["beta"]["mode"] = "isolated"
    covered_model["test_case"][0]["environment"]["mode"] = "isolated"
    assert any(f.ref == "flow:read_note" for f in issues(covered_model))


def test_live_baseline_cannot_be_weakened(covered_model: dict[str, Any]) -> None:
    """An explicit isolated declaration cannot weaken the system baseline."""
    covered_model["flow"][0]["verification"]["required"][0]["environment"] = "isolated"
    assert any(f.code == "verification_environment_weakened" for f in issues(covered_model))


def test_custom_types_are_registered_and_mandatory(covered_model: dict[str, Any]) -> None:
    """Project-specific verification types are extensible and enforced."""
    covered_model["code"][0]["verification"]["additional"] = [
        {"type": "project.reconciliation", "environment": "live"},
    ]
    assert any(f.code == "verification_unknown_type" for f in issues(covered_model))
    covered_model["system"]["verification_policy"]["types"]["project.reconciliation"] = {
        "environment": "live",
        "description": "Reconcile persisted state.",
    }
    assert any("project.reconciliation" in f.message for f in issues(covered_model))
    covered_model["test_case"][0]["covers"].append(
        {
            "subject": "code:read_document",
            "types": ["project.reconciliation"],
            "description": "Assert persisted reconciliation through real services.",
        }
    )
    assert not issues(covered_model)


def test_builtins_cannot_be_overridden(covered_model: dict[str, Any]) -> None:
    """A custom registry cannot redefine a live builtin as isolated."""
    covered_model["system"]["verification_policy"]["types"]["system.happy"] = {
        "environment": "any",
        "description": "Weaken the built-in type.",
    }
    assert any(f.code == "verification_type_override" for f in issues(covered_model))


@pytest.mark.parametrize("field", ["symbol", "execution", "environment"])
def test_incomplete_test_cannot_cover_obligations(
    covered_model: dict[str, Any],
    field: str,
) -> None:
    """Test links alone are insufficient evidence of an executable design."""
    del covered_model["test_case"][0][field]
    assert any(f.code == "verification_test_design_missing" for f in issues(covered_model))
    assert any(f.code == "verification_uncovered" for f in issues(covered_model))


def test_source_and_target_must_exist(covered_model: dict[str, Any], tmp_path: Path) -> None:
    """A source-free snapshot cannot claim repository-owned executable coverage."""
    assert any(
        f.code == "verification_test_source"
        for f in issues(covered_model, repository=Repository(tmp_path))
    )


def test_unknown_subject_and_missing_criterion_link(covered_model: dict[str, Any]) -> None:
    """Coverage identities and canonical criterion links are both checked."""
    test = covered_model["test_case"][0]
    test["covers"].append(
        {
            "subject": "flow:does_not_exist",
            "types": ["system.happy"],
            "description": "Unknown subject.",
        }
    )
    test["verifies"] = []
    codes = {f.code for f in issues(covered_model)}
    assert {"verification_subject_missing", "verification_criterion_link"} <= codes


def test_parent_mapping_does_not_cover_children(covered_model: dict[str, Any]) -> None:
    """Container-level declarations cannot silently satisfy child behaviour obligations."""
    for mapping in covered_model["test_case"][1]["covers"]:
        if mapping["subject"] == "code:read_document":
            mapping["subject"] = "container:application"
    assert any(f.ref == "code:read_document" for f in issues(covered_model))


def test_exceptions_are_explicit_and_visible(covered_model: dict[str, Any]) -> None:
    """A valid exception removes only its named obligation and remains reported."""
    code = covered_model["code"][0]
    code["verification"]["exceptions"] = [
        {
            "type": "unit.negative",
            "reason": "Total function.",
            "owner": "Maintainer",
            "review_condition": "Input domain changes.",
        }
    ]
    for mapping in covered_model["test_case"][1]["covers"]:
        if mapping["subject"] == "code:read_document":
            mapping["types"].remove("unit.negative")
    result = validate_model(covered_model)
    assert not issues(covered_model)
    assert any(f.code == "verification_exempt" for f in result.findings)
    del code["verification"]["exceptions"][0]["reason"]
    assert schema_errors(covered_model)


def test_legacy_models_remain_readable_but_strict_audit_fails() -> None:
    """Existing model reads are compatible; explicit enforcement discovers the missing design."""
    model = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())["model"]
    assert not issues(copy.deepcopy(model))
    assert any(
        f.code == "verification_declaration_missing"
        for f in issues(model, verification_strict=True)
    )


def test_interface_contract_baseline_and_snapshot_links(covered_model: dict[str, Any]) -> None:
    """Individual operations require all contract roles and retain serializable graph links."""
    component = covered_model["component"][0]
    component["interfaces"] = [
        {
            "id": "read",
            "name": "Read",
            "kind": "function",
            "description": "Read a note.",
            "inputs": [],
            "outputs": [],
            "verification": {"required": []},
        }
    ]
    subject = "component:knowledge_repository/interface:read"
    assert sum(f.ref == subject for f in issues(covered_model)) == 3
    covered_model["test_case"][1]["covers"].append(
        {
            "subject": subject,
            "types": list(BASELINES["interface"]),
            "description": "Consumer/provider request, response and error compatibility.",
        }
    )
    result = validate_model(covered_model)
    assert not issues(covered_model)
    assert any(e["to"] == subject for e in result.links)
    result.locations["component:knowledge_repository"] = {"file": "src/knowledge.py", "line": 1}
    assert show_record(result, subject)["location"]["file"] == "src/knowledge.py"
    index = discover(result, [subject], limit=30)
    assert not index["missing_scopes"]
    assert any(
        row["command"] == ["forge", "test", "--environment", "beta", "local"]
        for row in index["index"]["verification_design"]
    )
    result.source = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())[
        "source_identity"
    ]
    assert not schema_errors(result.to_dict(), "snapshot")
    del component["interfaces"][0]["id"]
    assert any(f.code == "verification_interface_identity" for f in issues(covered_model))


def test_load_obligation_requires_measurable_workload(covered_model: dict[str, Any]) -> None:
    """A performance tag alone cannot stand in for workload and numeric acceptance targets."""
    samples = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())
    obligation = {"type": "performance.load", "environment": "live"}
    covered_model["flow"][0]["verification"]["required"] = [
        item
        for item in covered_model["flow"][0]["verification"]["required"]
        if item["type"] != "performance.load"
    ]
    for mapping in covered_model["test_case"][0]["covers"]:
        if mapping["subject"] == "flow:read_note":
            mapping["types"].remove("performance.load")
    covered_model["flow"][0]["verification"]["additional"] = [obligation]
    assert schema_errors(covered_model)
    obligation.update(
        workload=samples["verification_workload"], thresholds=[samples["verification_threshold"]]
    )
    assert not schema_errors(covered_model)
    assert any("performance.load" in f.message for f in issues(covered_model))
    covered_model["test_case"][0]["covers"].append(
        {
            "subject": "flow:read_note",
            "types": ["performance.load"],
            "description": "Assert throughput, latency and correctness under the specified load.",
        }
    )
    assert not issues(covered_model)
    obligation["workload"]["action_mix"] = {"read": 0.2}
    assert any(f.code == "verification_workload_mix" for f in issues(covered_model))


@pytest.mark.parametrize("missing", ["symbol", "target", "preflight"])
def test_stale_executable_anchors_do_not_count(
    covered_model: dict[str, Any],
    tmp_path: Path,
    missing: str,
) -> None:
    """Missing symbols, canonical targets and live preflights invalidate coverage."""
    test = covered_model["test_case"][0]
    source = tmp_path / test["file"]
    source.parent.mkdir(parents=True)
    symbol = "different_symbol" if missing == "symbol" else test["symbol"]
    source.write_text(f"def {symbol}():\n    pass\n")
    scripts = tmp_path / ".forge/scripts/test"
    scripts.mkdir(parents=True)
    if missing != "target":
        (scripts / "local.sh").write_text("exit 0\n")
    if missing != "preflight":
        (scripts / "check_beta.sh").write_text("exit 0\n")
    findings = issues(covered_model, repository=Repository(tmp_path))
    assert any(f.code == "verification_test_source" for f in findings)
    assert any(f.code == "verification_uncovered" for f in findings)


def test_provider_sandbox_requires_an_explicit_subject_allowance(
    covered_model: dict[str, Any],
) -> None:
    """Real provider sandboxes are allowed explicitly; stubs never inherit that allowance."""
    external = json.loads((Path(__file__).parent / "fixtures/schema-valid.json").read_text())[
        "external_system"
    ]
    external["id"] = "payments"
    covered_model["system"]["external_systems"].append(external)
    profile = covered_model["system"]["verification_policy"]["environments"]["beta"]
    profile["dependencies"]["external_system:payments"] = "provider_sandbox"
    design = covered_model["flow"][0]["verification"]
    for obligation in design["required"]:
        obligation["dependencies"] = ["external_system:payments"]
    assert any(f.ref == "flow:read_note" for f in issues(covered_model))
    design["allowed_provider_sandboxes"] = ["external_system:payments"]
    assert not issues(covered_model)
    profile["dependencies"]["external_system:payments"] = "stub"
    assert any(f.ref == "flow:read_note" for f in issues(covered_model))


@pytest.mark.parametrize("language", ["python", "typescript"])
def test_explicit_file_suites_require_actual_test_declarations(
    covered_model: dict[str, Any],
    tmp_path: Path,
    language: str,
) -> None:
    source = tmp_path / ("suite.py" if language == "python" else "suite.test.ts")
    source.write_text(
        "def test_actual():\n    raise RuntimeError('must not execute')\n"
        if language == "python"
        else 'it("actual", () => { throw Error("must not execute"); });\n'
    )
    for test in covered_model["test_case"]:
        test.pop("symbol", None)
        test["locator"] = "file"
        test["file"] = source.name
    scripts = tmp_path / ".forge/scripts/test"
    scripts.mkdir(parents=True)
    for name in ["unit", "local", "check_beta"]:
        (scripts / (name + ".sh")).write_text("exit 0\n")
    assert not issues(covered_model, repository=Repository(tmp_path))
    source.write_text(
        "# def test_invented(): pass\n"
        if language == "python"
        else '// it("invented", () => {});\n'
    )
    assert any(
        f.code == "verification_test_source"
        for f in issues(covered_model, repository=Repository(tmp_path))
    )


# @forge:test_case
# id: coverage_packages_model_tests_test_verification_test_complete_27c3cb0a
# name: test_verification.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:verification_contract_validation
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_complete_policy_and_source_are_valid
# @forge:end


def test_flow_empty_declaration_cannot_hide_expanded_baselines(
    covered_model: dict[str, Any],
) -> None:
    flow = covered_model["flow"][0]
    flow["verification"] = {"required": []}
    covered_model["test_case"][0]["covers"] = [
        mapping
        for mapping in covered_model["test_case"][0]["covers"]
        if mapping["subject"] != "flow:" + flow["id"]
    ]
    failures = issues(covered_model)
    missing = {
        f.message.split()[0]
        for f in failures
        if f.code == "verification_uncovered" and f.ref == "flow:" + flow["id"]
    }
    assert missing == set(BASELINES["flow"])
    assert any(f.code == "verification_performance_design_missing" for f in failures)


def test_whole_flow_coverage_does_not_cover_steps(covered_model: dict[str, Any]) -> None:
    covered_model["test_case"][0]["covers"] = [
        mapping
        for mapping in covered_model["test_case"][0]["covers"]
        if "/step:" not in mapping["subject"]
    ]
    failures = issues(covered_model)
    assert any(f.code == "verification_uncovered" and "/step:" in f.ref for f in failures)
    assert not any(f.code == "verification_uncovered" and "/step:" not in f.ref for f in failures)


def test_conditional_branches_require_identity_and_direct_mapping(
    covered_model: dict[str, Any],
) -> None:
    flow = covered_model["flow"][0]
    step = flow["steps"][0]
    step["next"] = [{"step": step["id"], "condition": "retry requested"}]
    assert any(f.code == "verification_branch_identity" for f in issues(covered_model))
    step["next"][0].update({"id": "retry", "verification": {"required": []}})
    branch_ref = f"flow:{flow['id']}/step:{step['id']}/branch:retry"
    assert any(
        f.code == "verification_uncovered" and f.ref == branch_ref for f in issues(covered_model)
    )
    covered_model["test_case"][0]["covers"].append(
        {
            "subject": branch_ref,
            "types": ["system.happy"],
            "description": "Trigger the retry condition and assert the destination outcome.",
        }
    )
    assert any(f.code == "verification_condition_design" for f in issues(covered_model))
    step["next"][0]["condition_design"] = {
        "predicates": [{"id": "requested", "description": "Retry was requested"}],
        "expression": "requested",
    }
    for case in ["f", "t"]:
        covered_model["test_case"][0]["covers"].append(
            {
                "subject": branch_ref + "/case:" + case,
                "types": ["system.condition"],
                "description": "Assert whether retry is taken for the requested predicate value.",
            }
        )
    assert not issues(covered_model)
    assert not schema_errors(covered_model)
    dependency = step["performs"]
    covered_model["system"]["verification_policy"]["environments"]["beta"]["dependencies"][
        dependency
    ] = "stub"
    assert any(
        f.code == "verification_uncovered" and f.ref == branch_ref for f in issues(covered_model)
    )


# @forge:test_case
# id: flow_verification_dimensions
# name: Flow verification dimensions enforcement
# description: Reject missing mandatory flow design without treating spanning mappings
#   as child evidence.
# symbol: test_flow_empty_declaration_cannot_hide_expanded_baselines
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Missing design and mappings remain deterministic validation errors.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Removing obligations, child mappings or branch identity produces errors.
# @forge:end

# @forge:test_case
# id: flow_verification_steps
# name: Flow verification steps enforcement
# description: Reject missing mandatory flow design without treating spanning mappings
#   as child evidence.
# symbol: test_whole_flow_coverage_does_not_cover_steps
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Missing design and mappings remain deterministic validation errors.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Removing obligations, child mappings or branch identity produces errors.
# @forge:end

# @forge:test_case
# id: flow_verification_branches
# name: Flow verification branches enforcement
# description: Reject missing mandatory flow design without treating spanning mappings
#   as child evidence.
# symbol: test_conditional_branches_require_identity_and_direct_mapping
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Missing design and mappings remain deterministic validation errors.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Removing obligations, child mappings or branch identity produces errors.
# @forge:end


@pytest.fixture
def conditional_model(covered_model: dict[str, Any]) -> tuple[dict[str, Any], str]:
    flow = covered_model["flow"][0]
    step = flow["steps"][0]
    step["next"] = [
        {
            "id": "authorized",
            "step": step["id"],
            "condition": "Ready and authorized",
            "condition_design": {
                "predicates": [
                    {"id": "ready", "description": "The resource is ready"},
                    {"id": "authorized", "description": "The user is authorized"},
                ],
                "expression": "ready and authorized",
            },
            "verification": {"required": []},
        }
    ]
    branch = f"flow:{flow['id']}/step:{step['id']}/branch:authorized"
    covered_model["test_case"][0]["covers"].append(
        {
            "subject": branch,
            "types": ["system.happy"],
            "description": "Assert the authorized transition is taken.",
        }
    )
    for identity, _ in condition_cases(step["next"][0]):
        covered_model["test_case"][0]["covers"].append(
            {
                "subject": branch + "/case:" + identity,
                "types": ["system.condition"],
                "description": "Set each predicate and assert the expected taken/not-taken result.",
            }
        )
    return covered_model, branch


def test_full_condition_truth_vectors_and_discovery(
    conditional_model: tuple[dict[str, Any], str],
) -> None:
    model, branch = conditional_model
    edge = model["flow"][0]["steps"][0]["next"][0]
    cases = dict(condition_cases(edge))
    assert {key: value["expected_taken"] for key, value in cases.items()} == {
        "f_f": False,
        "f_t": False,
        "t_f": False,
        "t_t": True,
    }
    assert cases["f_t"]["values"] == {"ready": False, "authorized": True}
    assert not issues(model)
    assert not schema_errors(model)
    result = validate_model(model)
    result.locations["flow:" + model["flow"][0]["id"]] = {"file": "flows.yaml", "line": 1}
    record = show_record(result, branch + "/case:f_t")
    assert record["record"]["expected_taken"] is False
    assert record["location"]["file"] == "flows.yaml"
    context = discover(result, [branch + "/case:f_t"], limit=30)
    assert not context["missing_scopes"]
    row = next(
        row
        for group in context["index"].values()
        for row in group
        if row["ref"] == branch + "/case:f_t"
    )
    assert row["location"]["file"] == "flows.yaml"
    edge["condition_design"]["expression"] = "not ready or authorized"
    assert {key: value["expected_taken"] for key, value in condition_cases(edge)} == {
        "f_f": True,
        "f_t": True,
        "t_f": False,
        "t_t": True,
    }


def test_missing_false_condition_vector_cannot_hide_behind_branch_mapping(
    conditional_model: tuple[dict[str, Any], str],
) -> None:
    model, branch = conditional_model
    missing = branch + "/case:f_t"
    model["test_case"][0]["covers"] = [
        row for row in model["test_case"][0]["covers"] if row["subject"] != missing
    ]
    assert any(f.code == "verification_uncovered" and f.ref == missing for f in issues(model))
    step = model["flow"][0]["steps"][0]
    edge = step["next"][0]
    edge["condition_design"]["infeasible"] = [
        {
            "case": "f_t",
            "reason": "Fixture invariant makes this combination unreachable",
            "owner": "Test maintainer",
            "review_condition": "The readiness/auth invariant changes",
        }
    ]
    assert not issues(model)
    assert any(
        f.code == "verification_exempt" and f.ref == missing for f in validate_model(model).findings
    )
    assert not schema_errors(model)
    del edge["condition_design"]["infeasible"][0]["owner"]
    assert schema_errors(model)


@pytest.mark.parametrize(
    "expression",
    [
        "unknown",
        "ready",
        "ready == authorized",
        "True",
        "ready or __import__('os').system('false')",
        "(",
    ],
)
def test_condition_logic_rejects_unknown_unused_and_executable_expressions(
    conditional_model: tuple[dict[str, Any], str],
    expression: str,
) -> None:
    model, branch = conditional_model
    model["flow"][0]["steps"][0]["next"][0]["condition_design"]["expression"] = expression
    assert any(f.code == "verification_condition_design" and f.ref == branch for f in issues(model))


def test_condition_vectors_reject_invalid_or_total_infeasibility(
    conditional_model: tuple[dict[str, Any], str],
) -> None:
    model, _ = conditional_model
    design = model["flow"][0]["steps"][0]["next"][0]["condition_design"]

    def exempt(case: str) -> dict[str, str]:
        return {
            "case": case,
            "reason": "Impossible",
            "owner": "Maintainer",
            "review_condition": "Invariant changes",
        }

    for exceptions in [
        [exempt("t")],
        [exempt("f_f"), exempt("f_f")],
        [exempt(case) for case in ["f_f", "f_t", "t_f", "t_t"]],
    ]:
        design["infeasible"] = exceptions
        assert any(f.code == "verification_condition_design" for f in issues(model))
    design.pop("infeasible")
    design["predicates"] *= 2
    assert any(f.code == "verification_condition_design" for f in issues(model))


def test_condition_cases_require_real_infrastructure(
    conditional_model: tuple[dict[str, Any], str],
) -> None:
    model, branch = conditional_model
    dep = model["flow"][0]["steps"][0]["performs"]
    model["system"]["verification_policy"]["environments"]["beta"]["dependencies"][dep] = "mock"
    assert any(
        f.code == "verification_uncovered" and f.ref.startswith(branch + "/case:")
        for f in issues(model)
    )


# @forge:test_case
# id: condition_coverage_truth_vectors
# name: Full condition coverage truth_vectors
# description: Enforce explicit feasible truth vectors and reject invalid or substituted design.
# symbol: test_full_condition_truth_vectors_and_discovery
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Condition combinations remain mandatory with explicit reviewed infeasibility.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:enumerate_condition_cases
#   types: ['unit.happy']
#   description: Validate safe full truth-table enumeration and rejected invalid designs.
# @forge:end

# @forge:test_case
# id: condition_coverage_missing_vector
# name: Full condition coverage missing_vector
# description: Enforce explicit feasible truth vectors and reject invalid or substituted design.
# symbol: test_missing_false_condition_vector_cannot_hide_behind_branch_mapping
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Condition combinations remain mandatory with explicit reviewed infeasibility.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:enumerate_condition_cases
#   types: ['unit.negative']
#   description: Validate safe full truth-table enumeration and rejected invalid designs.
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Enforce full feasible conditional coverage.
# @forge:end

# @forge:test_case
# id: condition_coverage_safe_logic
# name: Full condition coverage safe_logic
# description: Enforce explicit feasible truth vectors and reject invalid or substituted design.
# symbol: test_condition_logic_rejects_unknown_unused_and_executable_expressions
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Condition combinations remain mandatory with explicit reviewed infeasibility.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:enumerate_condition_cases
#   types: ['unit.negative']
#   description: Validate safe full truth-table enumeration and rejected invalid designs.
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Enforce full feasible conditional coverage.
# @forge:end

# @forge:test_case
# id: condition_coverage_infeasibility
# name: Full condition coverage infeasibility
# description: Enforce explicit feasible truth vectors and reject invalid or substituted design.
# symbol: test_condition_vectors_reject_invalid_or_total_infeasibility
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Condition combinations remain mandatory with explicit reviewed infeasibility.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:enumerate_condition_cases
#   types: ['unit.negative']
#   description: Validate safe full truth-table enumeration and rejected invalid designs.
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Enforce full feasible conditional coverage.
# @forge:end

# @forge:test_case
# id: condition_coverage_live_cases
# name: Full condition coverage live_cases
# description: Enforce explicit feasible truth vectors and reject invalid or substituted design.
# symbol: test_condition_cases_require_real_infrastructure
# verifies:
# - criterion: criterion:flow_verification_dimensions
#   description: Condition combinations remain mandatory with explicit reviewed infeasibility.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:enumerate_condition_cases
#   types: ['unit.negative']
#   description: Validate safe full truth-table enumeration and rejected invalid designs.
# - subject: criterion:flow_verification_dimensions
#   types: [unit.negative]
#   description: Enforce full feasible conditional coverage.
# @forge:end


@pytest.mark.parametrize(
    "path",
    [
        "test/e2e/support/moderated-dashboard.ts",
        "packages/widget/tests/support/answers.py",
        "apps/dashboard/e2e/browser-driver.mjs",
        "src/__tests__/helper.ts",
        "src/widget.spec.ts",
        "src/widget.test.tsx",
        "checks/test_widget.py",
        ".forge/scripts/test/browser.sh",
    ],
)
@pytest.mark.parametrize("declared", [True, False])
def test_test_support_has_no_recursive_obligations(
    covered_model: dict[str, Any], path: str, declared: bool
) -> None:
    """Test helpers remain in the model without requiring tests of the tests."""
    record = covered_model["code"][0]
    record["file"] = path
    if not declared:
        record.pop("verification")
    for test in covered_model["test_case"]:
        test["covers"] = [row for row in test["covers"] if row["subject"] != "code:read_document"]
    assert not issues(covered_model)
    result = validate_model(covered_model)
    assert result.model["code"][0]["id"] == "read_document"
    assert covered_model["test_case"][0]["verifies"]


def test_explicit_support_role_outside_test_directories(covered_model: dict[str, Any]) -> None:
    """Custom harness locations can declare their purpose without per-obligation exceptions."""
    record = covered_model["code"][0]
    record["role"] = "test_support"
    for test in covered_model["test_case"]:
        test["covers"] = [row for row in test["covers"] if row["subject"] != "code:read_document"]
    assert not schema_errors(covered_model)
    assert not issues(covered_model)


@pytest.mark.parametrize("path", ["src/knowledge.py", "src/testing.ts", "src/testimonials.ts"])
def test_production_verification_is_preserved(covered_model: dict[str, Any], path: str) -> None:
    """Testing-related names do not exempt production behavior from its baseline."""
    covered_model["code"][0]["file"] = path
    for test in covered_model["test_case"]:
        test["covers"] = [row for row in test["covers"] if row["subject"] != "code:read_document"]
    missing = [f for f in issues(covered_model) if f.ref == "code:read_document"]
    assert {f.message.split()[0] for f in missing} == {"unit.happy", "unit.negative"}


def test_implementation_role_overrides_test_path(covered_model: dict[str, Any]) -> None:
    """A shipped implementation in a conventional test directory retains ordinary enforcement."""
    record = covered_model["code"][0]
    record.update(file="tests/product_runtime.py", role="implementation")
    assert not schema_errors(covered_model)
    for test in covered_model["test_case"]:
        test["covers"] = [row for row in test["covers"] if row["subject"] != "code:read_document"]
    assert any(f.ref == "code:read_document" for f in issues(covered_model))


def test_support_exemption_does_not_waive_product_criteria(covered_model: dict[str, Any]) -> None:
    """Test implementations remain exempt while the product behavior they verify stays mandatory."""
    covered_model["code"][0]["file"] = "test/support/answers.ts"
    live = covered_model["test_case"][0]
    criterion = next(
        row["subject"] for row in live["covers"] if row["subject"].startswith("criterion:")
    )
    live["covers"] = [row for row in live["covers"] if row["subject"] != criterion]
    assert any(
        f.ref == criterion and f.code == "verification_uncovered" for f in issues(covered_model)
    )


@pytest.mark.parametrize("explicit", [False, True])
def test_actual_harness_annotations_are_kept_without_recursive_tests(
    tmp_path: Path, explicit: bool
) -> None:
    """Crawl real helper annotations, preserving code identity and ordinary test mappings."""
    root = tmp_path / "project"
    shutil.copytree(Path(__file__).resolve().parents[3] / "examples/forge_workspace", root)
    containers_path = root / ".forge/containers.yaml"
    containers = yaml.safe_load(containers_path.read_text())
    next(c for c in containers["containers"] if c["id"] == "application")["source_roots"].append(
        "tests"
    )
    containers_path.write_text(yaml.safe_dump(containers, sort_keys=False))
    helper = root / ("src/moderated.ts" if explicit else "tests/e2e/support/moderated.ts")
    helper.parent.mkdir(parents=True, exist_ok=True)
    role = "// role: test_support\n" if explicit else ""
    helper.write_text(
        "// @forge:code\n"
        "// id: assess_moderated_answers\n"
        "// name: Assess independently recorded answers\n"
        "// description: Test-only verification helper.\n"
        "// component: component:knowledge_repository\n"
        "// symbol: assessModeratedAnswers\n" + role + "// verification:\n"
        "//   required:\n"
        "//   - {type: unit.happy, environment: isolated}\n"
        "//   - {type: unit.negative, environment: isolated}\n"
        "// @forge:end\n"
        "export function assessModeratedAnswers(value: unknown) {\n"
        "  throw new Error('never execute');\n}\n"
    )
    result = crawl(root)
    assert any(record["id"] == "assess_moderated_answers" for record in result.model["code"])
    assert not [f for f in result.findings if f.severity == "error"]
