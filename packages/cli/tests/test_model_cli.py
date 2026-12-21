"""Native CLI acceptance for the architecture-only product boundary."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from forge_cli.project import initialize, update_skills


def cli(root: Path, *arguments: str) -> subprocess.CompletedProcess[str]:
    """Invoke the real editable CLI in an isolated customer repository."""
    return subprocess.run(
        [sys.executable, "-m", "forge_cli", "--project", str(root), *arguments],
        text=True,
        capture_output=True,
        timeout=30,
        check=False,
    )


@pytest.fixture
def model_project(tmp_path: Path) -> Path:
    initialize(tmp_path, ["codex"])
    return tmp_path


# @forge:test_case
# component: component:cli_interface
# description: Invoke the actual CLI in an isolated model project, preserve poisoned
#   legacy operation and run files, validate/export/context without executing traps,
#   and reject every retired factory command.
# id: model_only_cli_boundary
# name: Model-only CLI boundary
# symbol: test_retired_commands_cannot_dispatch
# verifies:
# - criterion: criterion:architecture_cli_no_execution
#   description: Removed factory commands return argument errors and model validation
#     never executes configured customer commands.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: criterion:architecture_cli_no_execution
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
@pytest.mark.parametrize("command", ["work", "run", "runs", "cloud", "maintenance", "evidence"])
def test_retired_commands_cannot_dispatch(model_project: Path, command: str) -> None:
    result = cli(model_project, command)
    assert result.returncode == 2
    assert "invalid choice" in result.stderr
    assert not (model_project / ".forge/local/runs.sqlite3").exists()


def test_model_tools_ignore_execution_configuration(model_project: Path) -> None:
    marker = model_project / "executed"
    operations = model_project / ".forge/operations.yaml"
    operations.write_text("invalid: [legacy-operation-policy")
    checks = model_project / ".forge/checks.yaml"
    checks.write_text(
        json.dumps(
            {
                "version": 1,
                "checks": {
                    "trap": {
                        "kind": "native",
                        "command": [
                            sys.executable,
                            "-c",
                            f"open({str(marker)!r},'w').write('bad')",
                        ],
                    }
                },
            }
        )
    )
    runs = model_project / ".forge/local/runs.sqlite3"
    runs.write_bytes(b"legacy customer state; must not be opened or migrated")
    for arguments in [
        ("check",),
        ("model", "validate"),
        ("status",),
        ("doctor",),
        ("model", "export"),
        ("context",),
    ]:
        result = cli(model_project, *arguments, "--json")
        assert result.returncode == 0, result.stdout + result.stderr
        value = json.loads(result.stdout)
        assert (
            not {"runs", "maintenance", "dispatch_allowed", "test_evidence", "deployment_evidence"}
            & value.keys()
        )
    assert not marker.exists()
    assert operations.read_text() == "invalid: [legacy-operation-policy"
    assert runs.read_bytes() == b"legacy customer state; must not be opened or migrated"


def test_context_reports_unknown_design_scope(model_project: Path) -> None:
    result = cli(model_project, "context", "--scope", "component:missing", "--json")
    assert result.returncode == 1
    value = json.loads(result.stdout)
    assert value["format_version"] == "3.0.0"
    assert not value["context_valid"]
    assert value["missing_scopes"] == ["component:missing"]
    assert "dispatch_allowed" not in value


# @forge:test_case
# component: component:cli_project
# description: Initialize only model files and retain edited guidance and existing
#   operation files.
# id: model_only_initialization
# name: Model-only initialization preserves customer data
# symbol: test_initialization_preserves_customer_files
# verifies:
# - criterion: criterion:architecture_initialization_preserves_data
#   description: Generate no factory scaffolds and leave customer-owned files untouched.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:initialize_cli_project
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:architecture_initialization_preserves_data
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_initialization_preserves_customer_files(tmp_path: Path) -> None:
    first = initialize(tmp_path, ["codex"])
    assert first["skills"]["conflicts"] == []
    assert {p.name for p in (tmp_path / ".agents/skills").iterdir()} == {
        "forge",
        "forge-setup",
        "forge-architect",
        "forge-hydrate",
        "forge-model-maintain",
        "forge-review",
    }
    for retired in ["operations.yaml", "tickets", "scripts", "cloud.yaml", "maintenance.yaml"]:
        assert not (tmp_path / ".forge" / retired).exists()
    skill = tmp_path / ".agents/skills/forge/SKILL.md"
    skill.write_text("Customer-owned guidance")
    legacy = tmp_path / ".forge/operations.yaml"
    legacy.write_text("customer operation files are retained")
    system = tmp_path / ".forge/system.yaml"
    import yaml

    assert yaml.safe_load(system.read_text())["system"]["verification_policy"] == {
        "schema_version": "1.0.0",
        "types": {},
        "environments": {},
    }
    system_bytes = system.read_bytes()
    next_result = initialize(tmp_path, ["codex"])
    assert ".agents/skills/forge/SKILL.md" in next_result["skills"]["conflicts"]
    assert skill.read_text() == "Customer-owned guidance"
    assert system.read_bytes() == system_bytes
    assert legacy.read_text() == "customer operation files are retained"


def test_dry_run_creates_nothing(tmp_path: Path) -> None:
    initialize(tmp_path, ["codex"], dry_run=True)
    assert list(tmp_path.iterdir()) == []


def test_runtime_has_no_factory_modules(model_project: Path) -> None:
    code = (
        "import importlib.util,json; "
        "names=['worker','cloud','execution','work','maintenance',"
        "'test_service','observation_service','evidence']; "
        "print(json.dumps({n:importlib.util.find_spec('forge_cli.'+n) "
        "is not None for n in names}))"
    )
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=model_project,
        capture_output=True,
        text=True,
        check=True,
        env=os.environ.copy(),
    )
    assert not any(json.loads(result.stdout).values())


@pytest.mark.parametrize("legacy", [True, False])
def test_initialization_uses_existing_model_identity(tmp_path: Path, legacy: bool) -> None:
    """A missing system file uses the customer's descriptor identity, not a new example."""
    import yaml

    folder = tmp_path / ".forge"
    folder.mkdir()
    descriptor = folder / ("project.yaml" if legacy else "settings.json")
    if legacy:
        descriptor.write_text(
            yaml.safe_dump(
                {
                    "schema_version": "1.0.0",
                    "id": "custom_model",
                    "system": "system:custom_system",
                    "repository_id": "custom_repo",
                }
            )
        )
    else:
        descriptor.write_text(
            json.dumps(
                {
                    "version": 1,
                    "localId": "custom_repo",
                    "model": {"id": "custom_model", "system": "system:custom_system"},
                }
            )
        )
    before = descriptor.read_bytes()
    initialize(tmp_path, ["codex"])
    assert descriptor.read_bytes() == before
    assert yaml.safe_load((folder / "system.yaml").read_text())["system"]["id"] == "custom_system"
    assert cli(tmp_path, "check", "--json").returncode == 0


# @forge:test_case
# id: native_compact_discovery
# name: Native Compact Discovery
# symbol: test_real_cli_migrates_and_returns_compact_reading_index
# description: Exercise individual-file storage and bounded reading through native
#   model tooling.
# verifies:
# - criterion: criterion:compact_agent_discovery
#   description: Assert the stated contract against an isolated real repository.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: criterion:compact_agent_discovery
#   types:
#   - system.happy
#   description: Use actual CLI processes to migrate authored files, discover bounded
#     context and expand real requirement records.
# @forge:end
def test_real_cli_migrates_and_returns_compact_reading_index(tmp_path: Path) -> None:
    """Use actual CLI processes for migration, lexical discovery and single-record expansion."""
    import shutil

    example = Path(__file__).resolve().parents[3] / "examples/forge_workspace"
    shutil.copytree(
        example, tmp_path, dirs_exist_ok=True, ignore=shutil.ignore_patterns("local", "__pycache__")
    )
    preview = cli(tmp_path, "model", "migrate-layout", "--json")
    assert preview.returncode == 0, preview.stdout + preview.stderr
    plan = json.loads(preview.stdout)
    applied = cli(
        tmp_path,
        "model",
        "migrate-layout",
        "--write",
        "--expected-digest",
        plan["expected_digest"],
        "--json",
    )
    assert applied.returncode == 0, applied.stdout + applied.stderr
    assert not (tmp_path / ".forge/containers.yaml").exists()
    index = cli(tmp_path, "context", "--scope", "code:read_document", "--limit", "30", "--json")
    assert index.returncode == 0, index.stdout + index.stderr
    payload = json.loads(index.stdout)
    assert "records" not in payload
    assert payload["index"]["requirements"] and payload["index"]["decisions"]
    assert len(index.stdout.encode()) < 24_000
    task = cli(tmp_path, "context", "--task", "project isolation", "--limit", "3", "--json")
    assert json.loads(task.stdout)["selection"]["returned"] == 3
    assert json.loads(task.stdout)["selection"]["truncated"]
    expanded = cli(tmp_path, "model", "show", "requirement:project_isolation", "--json")
    assert (
        json.loads(expanded.stdout)["location"]["file"]
        == ".forge/requirements/project_isolation.md"
    )
    assert json.loads(expanded.stdout)["record"]["acceptance_criteria"]
    markdown = cli(tmp_path, "context", "--scope", "code:read_document")
    assert markdown.returncode == 0
    assert "# Forge context index" in markdown.stdout and "```json" not in markdown.stdout


def test_context_is_a_top_level_command(model_project: Path) -> None:
    help_result = cli(model_project, "--help")
    assert "context" in help_result.stdout
    old = cli(model_project, "agent", "context")
    assert old.returncode == 2
    assert "invalid choice" in old.stderr


@pytest.mark.parametrize("agent,folder", [("codex", ".agents"), ("claude", ".claude")])
def test_skill_retirement_preserves_edits_and_unmanaged_files(
    tmp_path: Path, agent: str, folder: str
) -> None:
    import hashlib

    initialize(tmp_path, [agent])
    manifest_path = tmp_path / ".forge/local/managed-skills.json"
    manifest = json.loads(manifest_path.read_text())
    for name in (
        "forge-business",
        "forge-security",
        "forge-test",
        "forge-build",
        "forge-migrate",
        "forge-devops",
        "forge-operations",
        "forge-ticket",
    ):
        relative = f"{folder}/skills/{name}/SKILL.md"
        target = tmp_path / relative
        target.parent.mkdir(parents=True)
        content = b"previous managed guidance"
        target.write_bytes(content)
        manifest["files"][relative] = hashlib.sha256(content).hexdigest()
    manifest_path.write_text(json.dumps(manifest))
    edited = tmp_path / folder / "skills/forge-security/SKILL.md"
    edited.write_text("customer edits")
    unmanaged = tmp_path / folder / "skills/forge-build/notes.md"
    unmanaged.write_text("customer notes")
    before = {p: p.read_bytes() for p in tmp_path.rglob("*") if p.is_file()}
    preview = update_skills(tmp_path, [agent], dry_run=True)
    assert len(preview["removed"]) == 7
    assert preview["conflicts"] == [f"{folder}/skills/forge-security/SKILL.md"]
    assert all(p.read_bytes() == content for p, content in before.items())
    applied = update_skills(tmp_path, [agent], dry_run=False)
    assert applied["removed"] == preview["removed"]
    assert applied["conflicts"] == preview["conflicts"]
    assert all(not (tmp_path / p).exists() for p in applied["removed"])
    assert edited.read_text() == "customer edits"
    assert unmanaged.read_text() == "customer notes"
    remaining = json.loads(manifest_path.read_text())["files"]
    assert all(p not in remaining for p in applied["removed"])
    assert update_skills(tmp_path, [agent], dry_run=False)["removed"] == []


# @forge:test_case
# id: coverage_packages_cli_tests_test_model_cli_test_skill_retireme_2b4a7a44
# name: test_model_cli.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:initialize_cli_project
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_skill_retirement_preserves_edits_and_unmanaged_files
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_model_cli_test_context_is_a_t_f8399b0f
# name: test_model_cli.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:cli_interface_main
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_context_is_a_top_level_command
# @forge:end


# @forge:test_case
# id: context_passive_contract
# name: model tools ignore execution configuration
# description: Exercise actual CLI boundary behavior in an isolated repository and
#   assert passive reads or explicit missing-scope failure.
# symbol: test_model_tools_ignore_execution_configuration
# verifies:
# - criterion: criterion:architecture_cli_no_execution
#   description: Assert this aspect of the criterion using native CLI output and preserved
#     files.
# - criterion: criterion:architecture_context_only
#   description: Assert this aspect of the criterion using native CLI output and preserved
#     files.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: criterion:architecture_cli_no_execution
#   types:
#   - unit.happy
#   description: Check the stated passive-reading or rejection behavior.
# - subject: criterion:architecture_context_only
#   types:
#   - unit.happy
#   description: Check the stated passive-reading or rejection behavior.
# @forge:end


# @forge:test_case
# id: context_missing_scope_contract
# name: context reports unknown design scope
# description: Exercise actual CLI boundary behavior in an isolated repository and
#   assert passive reads or explicit missing-scope failure.
# symbol: test_context_reports_unknown_design_scope
# verifies:
# - criterion: criterion:architecture_context_only
#   description: Assert this aspect of the criterion using native CLI output and preserved
#     files.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: criterion:architecture_context_only
#   types:
#   - unit.negative
#   description: Check the stated passive-reading or rejection behavior.
# @forge:end
