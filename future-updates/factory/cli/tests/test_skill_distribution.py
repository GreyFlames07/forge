"""Verify complete, portable skill delivery and preservation of customer edits."""

import re
from pathlib import Path

from forge_cli.project import skill_source, update_skills


# @forge:test_case
# id: cli_skill_distribution
# name: Portable Skill Distribution
# description: Installs portable skills for both agents and preserves customer edits.
# symbol: test_skill_suite_is_portable_for_both_agents
# verifies:
# - criterion: criterion:init_preservation
#   description: Repeated skill installation preserves edited references and reports conflicts.
# @forge:end
def test_skill_suite_is_portable_for_both_agents(tmp_path: Path) -> None:
    """Every canonical resource and linked reference survives project installation."""
    source = skill_source()
    result = update_skills(tmp_path, ["codex", "claude"], False)
    assert not result["conflicts"]
    for base in (".agents/skills", ".claude/skills"):
        installed = tmp_path / base
        for folder in source.iterdir():
            if not (folder / "SKILL.md").is_file():
                continue
            for resource in folder.rglob("*"):
                if not resource.is_file():
                    continue
                target = installed / resource.relative_to(source)
                assert target.read_bytes() == resource.read_bytes()
                if target.suffix == ".md":
                    for link in re.findall(r"\]\(([^)]+)\)", target.read_text()):
                        if "://" in link or link.startswith("#"):
                            continue
                        resolved = (target.parent / link.split("#")[0]).resolve()
                        assert resolved.is_relative_to(installed.resolve()), (target, link)
                        assert resolved.is_file(), (target, link)
    edited = tmp_path / ".agents/skills/forge-test/references/testing.md"
    edited.write_text(edited.read_text() + "\nCustomer verification policy.\n")
    updated = update_skills(tmp_path, ["codex", "claude"], False)
    assert ".agents/skills/forge-test/references/testing.md" in updated["conflicts"]
    assert edited.read_text().endswith("Customer verification policy.\n")
    assert not updated["changed"]


# @forge:test_case
# id: cli_model_authoring_resources
# name: Installed Model Authoring Contract
# description: Validate shipped schema examples and real annotation extraction.
# symbol: test_installed_model_contract_is_complete_and_extractable
# verifies:
# - criterion: criterion:schema_integrity
#   description: Installed skill resources match the schema and reject malformed annotations.
# @forge:end
def test_installed_model_contract_is_complete_and_extractable(tmp_path: Path) -> None:
    """Installed skills carry the exact schema and a valid source-owned model."""
    import json
    import shutil

    from forge_model import crawl
    from forge_model.schema import load_schema, schema_errors

    update_skills(tmp_path, ["codex"], False)
    contract = tmp_path / ".agents/skills/forge/references/model-contract"
    schema = json.loads((contract / "model.schema.json").read_text())
    assert schema == load_schema()
    samples = json.loads((contract / "record-examples.json").read_text())
    assert set(samples) == set(schema["$defs"])
    for definition, value in samples.items():
        assert schema_errors(value, definition) == [], definition
    project = tmp_path / "customer"
    shutil.copytree(contract / "example", project)
    result = crawl(project)
    assert not [finding for finding in result.findings if finding.severity == "error"]
    for kind in (
        "container",
        "component",
        "code",
        "test_case",
        "flow",
        "entity",
        "data_structure",
        "storage",
        "specification",
        "decision",
        "document",
    ):
        assert result.model[kind], kind
    # Prove the copied example actually exercises annotation parsing and field validation.
    source = project / "src/knowledge.py"
    source.write_text(
        source.read_text().replace(
            "# id: knowledge_repository",
            "# invented_core_property: true\n# id: knowledge_repository",
            1,
        )
    )
    invalid = crawl(project)
    assert any(finding.severity == "error" for finding in invalid.findings)
