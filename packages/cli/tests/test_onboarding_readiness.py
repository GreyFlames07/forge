"""Customer-owned initialization and portable native acceptance checks."""

import json
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

from forge_cli.main import main
from forge_cli.project import initialize


# @forge:test_case
# id: clean_customer_initialization
# symbol: test_initialization_preserves_customer_source_and_configuration
# name: Clean customer initialization
# description: Initialize a generic existing repository for both agents, check the
#   minimal model and disabled maintenance, then repeat with customer checks and scripts.
#   Existing source, identity, configuration and authored scripts must survive unchanged.
# verifies:
# - criterion: criterion:maintenance_clean_initialization
#   description: Fresh configuration has no Forge-specific targets or checks and repeated
#     initialization preserves customer-owned files and matching agent guidance.
# @forge:end
def test_initialization_preserves_customer_source_and_configuration(tmp_path: Path) -> None:
    source = tmp_path / "application.py"
    source.write_text('print("customer application")\n')
    initialize(tmp_path, ["codex", "claude"], None, False)
    model = yaml.safe_load((tmp_path / ".forge/containers.yaml").read_text())
    assert model["containers"] == [] and model["flows"] == []
    assert not (tmp_path / ".forge/checks.yaml").exists()
    assert not (tmp_path / ".forge/maintenance.yaml").exists()
    for agent in (".agents", ".claude"):
        guidance = tmp_path / agent / "skills/forge-setup/SKILL.md"
        assert (
            guidance.read_bytes()
            == (Path(__file__).resolve().parents[3] / "skills/forge-setup/SKILL.md").read_bytes()
        )
    checks = tmp_path / ".forge/checks.yaml"
    checks.write_text(json.dumps({"version": 1, "checks": {}}))
    observer = tmp_path / ".forge/scripts/observe/dev.sh"
    observer.write_text("#!/bin/sh\nprintf 'customer observation'\n")
    owned = [source, checks, observer, tmp_path / ".forge/settings.json"]
    previous = {path: path.read_bytes() for path in owned}
    initialize(tmp_path, ["codex", "claude"], None, False)
    assert {path: path.read_bytes() for path in owned} == previous


# @forge:test_case
# id: portable_customer_check_inventory
# symbol: test_public_checks_use_customer_inventory_and_trusted_base
# name: Portable customer check inventory
# description: Commit a generic project's native check inventory, execute it through the
#   public check command, then change working policy and execute the trusted committed
#   inventory. Assert the same configured check identity, durable readback and rejection
#   of working-policy substitution, without requiring a Forge Makefile or source layout.
# verifies:
# - criterion: criterion:maintenance_check_inventory_portable
#   description: Local and trusted-base execution consume project-selected native commands
#     and preserve the policy identity in an otherwise unrelated customer repository.
# @forge:end
def test_public_checks_use_customer_inventory_and_trusted_base(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    initialize(tmp_path, ["codex"], None, False)
    policy = {
        "version": 1,
        "checks": {
            "customer-journey": {
                "kind": "native",
                "command": [
                    sys.executable,
                    "-c",
                    "from pathlib import Path; "
                    "Path('.forge/local/customer-readback').write_text('verified')",
                ],
            }
        },
    }
    path = tmp_path / ".forge/checks.yaml"
    path.write_text(json.dumps(policy))
    for args in (
        ["init", "-q"],
        ["add", "."],
        ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "base"],
    ):
        subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True)
    command = ["--project", str(tmp_path), "check", "--json"]
    assert main(command) == 0
    first = json.loads(capsys.readouterr().out)
    assert first["checks"][0]["id"] == "customer-journey"
    assert first["checks"][0]["state"] == "passed"
    readback = tmp_path / ".forge/local/customer-readback"
    assert readback.read_text() == "verified"
    readback.unlink()
    path.write_text(json.dumps({"version": 1, "checks": {}}))
    assert main([*command, "--base", "HEAD"]) == 0
    second = json.loads(capsys.readouterr().out)
    assert second["policy_digest"] == first["policy_digest"]
    assert second["checks"][0]["id"] == "customer-journey"
    assert readback.read_text() == "verified"
    assert second["functionality_verified"] is False


# @forge:test_case
# id: installed_skills_exclude_bytecode
# symbol: test_skill_updates_ignore_installer_generated_bytecode
# name: Installed skills exclude bytecode
# description: Add interpreter-generated caches beside packaged skill source, install
#   the skill and regenerate those caches; neither discovery files nor managed hashes
#   may include bytecode or change when only the interpreter cache changes.
# verifies:
# - criterion: criterion:maintenance_clean_initialization
#   description: Customer guidance contains canonical sources, excluding pip-generated caches.
# @forge:end
def test_skill_updates_ignore_installer_generated_bytecode(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli import project

    resources = tmp_path / "distribution/skills"
    skill = resources / "forge-example"
    cache = skill / "__pycache__/helper.cpython-314.pyc"
    cache.parent.mkdir(parents=True)
    (skill / "SKILL.md").write_text("# Example skill\n")
    (skill / "helper.py").write_text('print("canonical helper")\n')
    cache.write_bytes(b"installer-generated bytecode")
    (skill / "helper.pyc").write_bytes(b"legacy bytecode")
    monkeypatch.setattr(project, "skill_source", lambda: resources)
    customer = tmp_path / "customer"
    project.update_skills(customer, ["codex"], False)
    installed = customer / ".agents/skills/forge-example"
    assert sorted(path.name for path in installed.iterdir()) == ["SKILL.md", "helper.py"]
    manifest = customer / ".forge/local/managed-skills.json"
    original = manifest.read_bytes()
    cache.write_bytes(b"bytecode from a reinstalled interpreter")
    assert project.update_skills(customer, ["codex"], False)["changed"] == []
    assert manifest.read_bytes() == original
