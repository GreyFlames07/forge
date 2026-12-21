"""Canonical script metadata is descriptive, validated and never executed by discovery."""

from pathlib import Path

import pytest
import yaml
from test_history import repo as repo

from forge_model import crawl
from forge_model.discovery import discover
from forge_model.schema import schema_errors


@pytest.fixture
def script_project(repo: Path) -> Path:
    """Annotate a real shell script in the generic project with explicit ownership and relations."""
    containers = repo / ".forge/containers.yaml"
    value = yaml.safe_load(containers.read_text())
    next(c for c in value["containers"] if c["id"] == "application")["source_roots"].append(
        ".forge/scripts"
    )
    containers.write_text(yaml.safe_dump(value, sort_keys=False))
    config = repo / ".forge/crawler.yaml"
    value = yaml.safe_load(config.read_text())
    value["comment_profiles"][".sh"] = ["#"]
    config.write_text(yaml.safe_dump(value))
    script = repo / ".forge/scripts/test/local.sh"
    script.parent.mkdir(parents=True)
    metadata = {
        "id": "native_tests",
        "name": "Native test entrypoint",
        "description": "Run the project native tests directly.",
        "component": "component:knowledge_repository",
        "extensions": {
            "org.forge.script": {
                "schema_version": "1.0.0",
                "operation": "test",
                "target": "local",
                "requires": ["bash"],
                "arguments": ["--help"],
                "effects": "Runs native tests.",
                "relates_to": ["requirement:project_isolation", "component:knowledge_repository"],
            }
        },
    }
    script.write_text(
        "#!/usr/bin/env bash\n# @forge:code\n"
        + "".join(
            "# " + line + "\n" for line in yaml.safe_dump(metadata, sort_keys=False).splitlines()
        )
        + "# @forge:end\ntouch executed-by-discovery\n"
    )
    return repo


# @forge:test_case
# description: Extract real script annotations and return relevant invocations, prerequisites,
#   targets and effects while proving that reading the model never executes the shell
#   body.
# id: canonical_script_context_discovery
# name: Canonical script context discovery
# symbol: test_discovery_returns_exact_native_interface_without_execution
# verifies:
# - criterion: criterion:canonical_script_discovery
#   description: A scoped index returns the native script without creating the execution
#     marker.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:canonical_script_discovery
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_discovery_returns_exact_native_interface_without_execution(script_project: Path) -> None:
    result = crawl(script_project)
    assert not [f for f in result.findings if f.severity == "error"]
    index = discover(result, ["requirement:project_isolation"], limit=30)
    script = next(row for row in index["index"]["scripts"] if row["ref"] == "code:native_tests")
    assert script["command"] == ["forge", "test", "local"]
    assert script["native_command"] == ["bash", ".forge/scripts/test/local.sh"]
    assert script["help"] == ["forge", "test", "local", "--", "--help"]
    assert script["working_directory"] == "."
    assert script["path_base"] == "project_root"
    assert script["operation"] == "test" and script["target"] == "local"
    assert script["requires"] == ["bash"]
    assert script["effects"] == "Runs native tests."
    assert any(edge["relation"] == "script_for" for edge in result.links)
    assert not (script_project / "executed-by-discovery").exists()
    by_task = discover(result, [], "native tests", limit=10)
    assert any(row["ref"] == "code:native_tests" for row in by_task["index"]["scripts"])


def test_script_metadata_cannot_disagree_with_its_file(script_project: Path) -> None:
    script = script_project / ".forge/scripts/test/local.sh"
    script.write_text(script.read_text().replace("target: local", "target: staging"))
    result = crawl(script_project)
    assert any(f.code == "script_entrypoint" for f in result.findings)
    index = discover(result, ["code:native_tests"])
    assert not index["context_valid"]
    assert not index["index"]["scripts"]


@pytest.mark.parametrize(
    "field,value",
    [
        ("schema_version", "9.0.0"),
        ("operation", "cloud"),
        ("requires", "bash"),
        ("target", "../production"),
        ("relates_to", []),
    ],
)
def test_native_script_contract_rejects_ambiguous_metadata(field: str, value: object) -> None:
    metadata = {
        "schema_version": "1.0.0",
        "operation": "test",
        "target": "local",
        "requires": ["bash"],
        "arguments": [],
        "effects": "Runs native tests.",
        "relates_to": ["component:example"],
    }
    metadata[field] = value
    assert schema_errors(metadata, "native_script")
    code = {
        "id": "native_test",
        "name": "Native test",
        "description": "Run native tests.",
        "component": "component:example",
        "file": ".forge/scripts/test/local.sh",
        "extensions": {"org.forge.script": metadata},
    }
    assert schema_errors(code, "code")
