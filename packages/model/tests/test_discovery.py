"""Compact retrieval must identify relevant design without dumping authored bodies."""

import json
from pathlib import Path

from test_history import repo as repo

from forge_model import crawl
from forge_model.discovery import discover, show_record
from forge_model.layout import migrate_layout


# @forge:test_case
# description: Exercise individual-file storage and bounded reading through native
#   model tooling.
# id: compact_context_index
# name: Compact Context Index
# symbol: test_compact_index_discovers_requirements_and_decisions
# verifies:
# - criterion: criterion:compact_agent_discovery
#   description: Assert the stated contract against an isolated real repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:discover_model_context
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:compact_agent_discovery
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_compact_index_discovers_requirements_and_decisions(repo: Path) -> None:
    """Scope context explains relevant pointers and keeps document bodies out of the index."""
    preview = migrate_layout(repo)
    migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    result = crawl(repo)
    payload = discover(result, ["code:read_document"], limit=30)
    assert payload["context_valid"]
    assert payload["format_version"] == "3.0.0"
    assert "records" not in payload
    assert any(
        r["ref"] == "requirement:project_isolation" for r in payload["index"]["requirements"]
    )
    assert any(r["ref"] == "decision:scope_knowledge_reads" for r in payload["index"]["decisions"])
    assert all(
        row["reasons"] and row["read_more"] for rows in payload["index"].values() for row in rows
    )
    requirement = show_record(result, "requirement:project_isolation")
    assert requirement["location"]["file"] == ".forge/requirements/project_isolation.md"
    assert requirement["record"]["acceptance_criteria"]
    assert len(json.dumps(payload)) < 24_000
    assert "content" not in json.dumps(payload)


def test_task_matching_and_limits_are_explicit(repo: Path) -> None:
    """Lexical retrieval, deterministic ordering and budget truncation are observable."""
    result = crawl(repo)
    payload = discover(result, [], "project isolation", limit=3)
    assert payload["selection"]["returned"] == 3
    assert payload["selection"]["truncated"]
    assert payload["selection"]["task_matches"] > 0
    assert payload == discover(result, [], "project isolation", limit=3)
    assert any(
        "Lexical task match" in reason
        for rows in payload["index"].values()
        for row in rows
        for reason in row["reasons"]
    )
    expanded = discover(result, ["code:read_document"], limit=1, full=True)
    assert list(expanded["records"]) == ["code:read_document"]
    assert expanded["selection"]["truncated"]


def test_missing_scope_and_unmatched_task_are_not_fabricated(repo: Path) -> None:
    """No false relevant item or validity claim is manufactured for an unknown target."""
    result = crawl(repo)
    assert not discover(result, ["code:missing"])["context_valid"]
    payload = discover(result, [], "zzzznonexistent")
    assert payload["selection"]["returned"] == 0
    assert not any(payload["index"].values())


def test_unmodeled_explicit_file_is_a_pointer_not_an_invented_record(repo: Path) -> None:
    """Agents can discover a real file even when it has no model annotation."""
    (repo / "plain.txt").write_text("Customer source without a model annotation")
    payload = discover(crawl(repo), ["./plain.txt"])
    assert payload["context_valid"]
    assert payload["files"] == [
        {
            "path": "plain.txt",
            "items": [],
            "modeled": False,
            "reasons": ["Explicit source path: ./plain.txt"],
        }
    ]
    assert not any(payload["index"].values())


def test_unmapped_folder_truncation_is_reported(repo: Path) -> None:
    """A folder's omitted unmapped files cannot be presented as a complete index."""
    folder = repo / "unmapped"
    folder.mkdir()
    for index in range(4):
        (folder / f"file{index}.txt").write_text("Unmodeled source")
    payload = discover(crawl(repo), ["unmapped"], limit=2)
    assert len(payload["files"]) == 2
    assert payload["selection"]["truncated"]
    assert payload["selection"]["unmodeled_files_found"] == 4


# @forge:test_case
# id: coverage_packages_model_tests_test_discovery_test_missing_scop_804cf82f
# name: test_discovery.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:discover_model_context
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_missing_scope_and_unmatched_task_are_not_fabricated
# @forge:end
