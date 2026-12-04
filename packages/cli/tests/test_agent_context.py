"""Real model closure, staged handoff blockers and native CLI context journeys."""

import json
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

from forge_cli.agent_context import load_packet, require_dispatch
from forge_cli.common import CliError, validate_contract
from forge_cli.views import context


@pytest.fixture
def modeled(root: Path) -> Path:
    """Build an isolated modeled CLI flow with a real annotated native test."""
    (root / "src").mkdir()
    (root / "src/tool.py").write_text("""# @forge:component
# id: tool
# name: Tool
# description: Isolated Forge CLI tool.
# container: container:cli
# responsibilities: [Persist a record]
# @forge:end
# @forge:code
# id: persist
# name: Persist
# description: Persist a record.
# component: component:tool
# @forge:end
def persist():
    return True
""")
    (root / ".forge/scripts/test").mkdir(parents=True, exist_ok=True)
    (root / ".forge/scripts/test/local.sh").write_text("#!/bin/sh\nexit 0\n")
    (root / ".forge/operations.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "operations": {"test/local": {"environment": "local"}},
            }
        )
    )
    (root / "tests").mkdir()
    (root / "tests/test_tool.py").write_text("""# @forge:test_case
# id: persist
# name: Persist record
# description: Read persisted records through the real CLI.
# verifies:
# - criterion: criterion:durable
#   description: Fresh readback preserves the record.
# @forge:end
def test_persist():
    assert True
""")
    (root / ".forge/containers.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "containers": [
                    {
                        "id": "cli",
                        "name": "CLI",
                        "system": "system:project",
                        "kind": "console_application",
                        "responsibilities": ["Persist"],
                        "source_roots": ["src"],
                    }
                ],
                "flows": [
                    {
                        "id": "persist",
                        "name": "Persist",
                        "description": "Persist a record",
                        "level": "container",
                        "scope": "system:project",
                        "trigger": {"description": "User invokes CLI"},
                        "inputs": [],
                        "outcomes": ["Record is durable"],
                        "steps": [
                            {
                                "id": "save",
                                "name": "Save",
                                "description": "Save record",
                                "performs": "container:cli",
                                "inputs": [],
                                "outputs": [],
                                "code": ["code:persist"],
                                "next": [],
                            }
                        ],
                    }
                ],
            }
        )
    )
    (root / ".forge/specifications").mkdir(exist_ok=True)
    (root / ".forge/specifications/persist.md").write_text("""---
id: persistence
name: Persistence
applies_to: [flow:persist]
requirements:
- id: save
  name: Save
  statement: Persist records.
  acceptance_criteria:
  - id: durable
    description: Fresh readback preserves records.
---
Durability is required.
""")
    (root / ".forge/checks.yaml").write_text(
        json.dumps(
            {
                "version": 1,
                "checks": {"native": {"kind": "native", "command": ["pytest"]}},
                "review_refs": ["flow:persist"],
            }
        )
    )
    return root


# @forge:test_case
# id: shared_agent_context_contract
# symbol: test_all_origins_close_over_required_flow_criteria_and_tests
# name: Shared agent context obligations
# description: Crawl an isolated project for all three agent origins and verify transitive
#   flow, criterion, native test and review obligations without inventing test execution.
# verifies:
# - criterion: criterion:maintenance_context_obligations
#   description: Every handoff shares graph-closed obligations and explicit missing-data blockers.
# @forge:end
@pytest.mark.parametrize("origin", ["ticket", "incident", "continuous_audit"])
def test_all_origins_close_over_required_flow_criteria_and_tests(
    modeled: Path,
    origin: str,
) -> None:
    text, invalid = context(
        modeled,
        ["code:persist"],
        "Repair",
        "build",
        "json",
        required_flows=["flow:persist"],
        origin=origin,
    )
    packet = load_packet(text)
    assert not invalid
    assert packet["dispatch_allowed"]
    obligations = packet["obligations"]
    assert "flow:persist" in obligations["flows"]
    assert "flow:persist/step:save" in packet["records"]
    assert obligations["criteria"]["criterion:durable"] == ["test_case:persist"]
    assert obligations["tests"] == [
        {"ref": "test_case:persist", "file": "tests/test_tool.py", "available": True}
    ]
    assert {"ref": "flow:persist", "status": "unreviewed"} in obligations["reviews"]
    assert not packet["context_complete"]
    assert any(b["code"] == "architecture_review_required" for b in packet["blockers"])
    require_dispatch(packet, modeled / ".forge/local/context.json")
    assert json.loads((modeled / ".forge/local/context.json").read_text()) == packet


@pytest.mark.parametrize("missing", ["flow", "scope", "review"])
def test_missing_required_references_prevent_dispatch(modeled: Path, missing: str) -> None:
    flows = ["flow:missing"] if missing == "flow" else []
    scopes = ["code:missing"] if missing == "scope" else ["code:persist"]
    if missing == "review":
        path = modeled / ".forge/checks.yaml"
        policy = json.loads(path.read_text())
        policy["review_refs"] = ["component:missing"]
        path.write_text(json.dumps(policy))
    text, invalid = context(modeled, scopes, "Repair", "build", "json", required_flows=flows)
    packet = load_packet(text)
    assert invalid
    with pytest.raises(CliError, match="Agent context blocked"):
        require_dispatch(packet, modeled / ".forge/local/blocked.json")
    assert (modeled / ".forge/local/blocked.json").is_file()


def test_missing_tests_are_acceptance_blockers_not_fabricated_passes(modeled: Path) -> None:
    (modeled / "tests/test_tool.py").unlink()
    packet = load_packet(context(modeled, ["code:persist"], None, "build", "json")[0])
    assert packet["dispatch_allowed"]  # An agent can author the missing test.
    assert any(
        b["code"] == "criterion_tests_missing" and b["stage"] == "acceptance"
        for b in packet["blockers"]
    )
    assert packet["obligations"]["criteria"]["criterion:durable"] == []


# @forge:test_case
# id: shared_context_public_cli_journey
# symbol: test_public_cli_emits_same_contract_and_actionable_blocked_packet
# name: Shared context public CLI journey
# description: Invoke the real public command on an isolated modeled filesystem and decode
#   its complete obligations and blocked diagnostic response.
# verifies:
# - criterion: criterion:maintenance_context_obligations
#   description: Real command output preserves model context and actionable blockers.
# @forge:end
def test_public_cli_emits_same_contract_and_actionable_blocked_packet(modeled: Path) -> None:
    """Exercise the public command against real files, including its nonzero blocked exit."""
    for scope, status in [("code:persist", 0), ("code:missing", 1)]:
        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "forge_cli",
                "--project",
                str(modeled),
                "agent",
                "context",
                "--scope",
                scope,
                "--format",
                "json",
            ],
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert result.returncode == status, result.stderr
        packet = load_packet(result.stdout)
        assert packet["dispatch_allowed"] == (status == 0)
        assert packet["source"]
        assert "Traceback" not in result.stderr


def test_contract_rejects_missing_obligations_and_false_readiness(modeled: Path) -> None:
    packet = load_packet(context(modeled, [], None, "build", "json")[0])
    packet["context_complete"] = True
    with pytest.raises(CliError, match="agent-context"):
        validate_contract(packet, "agent-context")
    packet["context_complete"] = False
    del packet["obligations"]["reviews"]
    with pytest.raises(CliError, match="agent-context"):
        validate_contract(packet, "agent-context")


def test_ticket_handoff_blocks_native_process_and_retains_context(
    modeled: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from test_work import ticket

    from forge_cli import agent_handoff

    data = ticket()
    data["model_refs"] = ["code:persist"]
    data["verification"] = {"e2e": {"command": "forge test --dev", "flows": ["flow:missing"]}}
    monkeypatch.setattr(agent_handoff.shutil, "which", lambda _: "/bin/false")
    original_popen = subprocess.Popen

    def guarded_popen(args, *a, **kw):
        if args[0] != "git":
            pytest.fail("Blocked ticket dispatched an agent")
        return original_popen(args, *a, **kw)

    monkeypatch.setattr(agent_handoff.subprocess, "Popen", guarded_popen)
    states = []
    agent_handoff.run_agent(
        modeled,
        {"ticket_data": data, "agent": "codex", "id": "blocked"},
        lambda state, detail: states.append((state, detail)),
    )
    assert states[-1][0] == "failed"
    assert "required_flow_missing" in states[-1][1]
    saved = modeled / ".forge/local/agent-sessions/blocked/context.json"
    assert load_packet(saved.read_text())["origin"] == "ticket"


def test_incident_handoff_blocks_native_agent_and_retains_candidate_context(
    modeled: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from forge_cli import maintenance_workflow as workflow

    def git(*args: str) -> str:
        return subprocess.check_output(["git", "-C", str(modeled), *args], text=True).strip()

    git("init", "-q")
    git("add", ".")
    git("-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-qm", "baseline")
    revision = git("rev-parse", "HEAD")
    incident = {
        "id": "INC-context",
        "revision": revision,
        "component": "component:tool",
        "verification": "dev",
    }
    profile = {
        "environment": "dev",
        "mode": "isolated",
        "differences": [],
        "journeys": [{"flow": "flow:missing"}],
    }
    monkeypatch.setattr(
        workflow, "invoke_native", lambda *a: pytest.fail("Dispatched blocked agent")
    )
    with pytest.raises(CliError, match="required_flow_missing"):
        workflow.prepare_fix(modeled, incident, {"verification": {"dev": profile}}, lambda: None)
    saved = modeled / ".forge/local/maintenance/candidates/INC-context/context.json"
    assert load_packet(saved.read_text())["origin"] == "incident"


def test_candidate_context_recomputes_missing_test_blockers(modeled: Path) -> None:
    from forge_cli.agent_context import acceptance_blocked, candidate_context

    destination = modeled / ".forge/local/candidate-context.json"
    before = candidate_context(modeled, ["code:persist"], [], "ticket", destination)
    assert not acceptance_blocked(before)  # Review remains required; coverage is present.
    (modeled / "tests/test_tool.py").unlink()
    after = candidate_context(modeled, ["code:persist"], [], "ticket", destination)
    assert before["source"] != after["source"]
    assert acceptance_blocked(after)
    assert any(b["code"] == "criterion_tests_missing" for b in after["blockers"])


def test_missing_verification_wrapper_is_an_explicit_acceptance_blocker(modeled: Path) -> None:
    (modeled / ".forge/scripts/test/local.sh").unlink()
    packet = load_packet(context(modeled, ["code:persist"], None, "build", "json")[0])
    assert packet["dispatch_allowed"]
    assert any(b["code"] == "test_dispatcher_missing" for b in packet["blockers"])


def test_missing_environment_target_stays_blocked(modeled: Path) -> None:
    (modeled / ".forge/operations.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "operations": {},
            }
        )
    )
    packet = load_packet(context(modeled, ["code:persist"], None, "build", "json")[0])
    assert any(b["code"] == "verification_target_missing" for b in packet["blockers"])


def test_unrelated_explicit_requirement_scope_is_not_pulled_from_shared_spec(modeled: Path) -> None:
    """A broad document does not make its unrelated, explicitly scoped criteria mandatory."""
    path = modeled / ".forge/specifications/persist.md"
    text = path.read_text().replace("applies_to: [flow:persist]", "applies_to: [system:project]")
    text = text.replace("- id: save\n", "- id: save\n  applies_to: [flow:persist]\n")
    text = text.replace(
        "---\nDurability",
        """- id: unrelated
  name: Unrelated requirement
  statement: Applies only to another container.
  applies_to: [container:other]
  acceptance_criteria:
  - id: unrelated
    description: Unrelated observable result.
---
Durability""",
    )
    path.write_text(text)
    path = modeled / ".forge/containers.yaml"
    model = yaml.safe_load(path.read_text())
    model["containers"].append(
        {
            "id": "other",
            "name": "Other",
            "system": "system:project",
            "kind": "console_application",
            "responsibilities": [],
            "source_roots": [],
        }
    )
    path.write_text(yaml.safe_dump(model))
    packet = load_packet(context(modeled, ["code:persist"], None, "build", "json")[0])
    assert "criterion:durable" in packet["obligations"]["criteria"]
    assert "criterion:unrelated" not in packet["obligations"]["criteria"]


def test_malformed_model_keeps_findings_in_blocked_contract(modeled: Path) -> None:
    path = modeled / ".forge/containers.yaml"
    model = yaml.safe_load(path.read_text())
    model["containers"].append(json.loads(json.dumps(model["containers"][0])))
    path.write_text(yaml.safe_dump(model))
    text, invalid = context(modeled, ["code:persist"], None, "build", "json")
    packet = load_packet(text)
    assert invalid
    assert packet["findings"]
    assert any(b["code"] == "model_unqueryable" for b in packet["blockers"])


def test_incident_context_uses_observed_revision_and_captured_owner_policy(
    modeled: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """An advanced owner checkout must not supply the model for an older observed candidate."""
    from forge_cli import maintenance_workflow as workflow

    def git(*args: str) -> str:
        return subprocess.check_output(["git", "-C", str(modeled), *args], text=True).strip()

    def commit() -> str:
        git("add", ".")
        git("-c", "user.name=Test", "-c", "user.email=test@localhost", "commit", "-qm", "snapshot")
        return git("rev-parse", "HEAD")

    git("init", "-q")
    observed = commit()
    path = modeled / "src/tool.py"
    path.write_text(path.read_text().replace("# name: Tool\n", "# name: Advanced owner model\n"))
    advanced = commit()
    profile = {
        "environment": "dev",
        "mode": "isolated",
        "differences": [],
        "journeys": [{"flow": "flow:persist"}],
    }
    captured = {"verification": {"dev": profile}}
    incident = {
        "id": "INC-revision",
        "revision": observed,
        "component": "component:tool",
        "verification": "dev",
    }

    class ReachedAgent(Exception):
        pass

    def inspect_candidate(candidate, *args):
        packet = load_packet((candidate.parent / "context.json").read_text())
        assert packet["source"]["revision"] == observed
        assert packet["records"]["component:tool"]["name"] == "Tool"
        assert packet["maintenance"]["policy_source"]["actual_sha"] == advanced
        assert packet["maintenance"]["environment_policy"] == captured
        raise ReachedAgent

    monkeypatch.setattr(workflow, "invoke_native", inspect_candidate)
    with pytest.raises(ReachedAgent):
        workflow.prepare_fix(modeled, incident, captured, lambda: None)
    assert git("rev-parse", "HEAD") == advanced
