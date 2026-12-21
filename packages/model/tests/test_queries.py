"""Trace, comparison, maintenance and migration contracts through API and CLI."""

import json
import subprocess
import sys
from copy import deepcopy
from pathlib import Path

import pytest
from test_history import commit, git
from test_history import repo as repo

from forge_model import compare, crawl, migrate_snapshot, reviews, trace
from forge_model.maintenance import maintain
from forge_model.schema import schema_errors
from forge_model.snapshots import load_snapshot
from forge_model.source import ModelInputError


def cli(root: Path, *args: str) -> subprocess.CompletedProcess[str]:
    """Run the installed entry module against a disposable repository."""
    return subprocess.run(
        [sys.executable, "-m", "forge_model", *args, "--root", str(root)],
        text=True,
        capture_output=True,
    )


# @forge:test_case
# description: Confirm bidirectional query paths expose authored relationship explanations.
# id: trace_explains_paths
# name: Trace Explains Paths
# symbol: test_trace_roundtrip_explains_decision_and_test_paths
# verifies:
# - criterion: criterion:model_queries
#   description: Follow requirement to code through a decision, and criterion to its
#     tests.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:trace_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:model_queries
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_trace_roundtrip_explains_decision_and_test_paths(repo: Path) -> None:
    result = crawl(repo)
    forward = trace(
        result, "requirement:project_isolation", "downstream", target="code:read_document"
    )
    path = forward["paths"]["downstream"][0]["path"]
    assert path[0]["upstream"] == "requirement:project_isolation"
    assert path[-1]["downstream"] == "code:read_document"
    reverse = trace(
        result, "code:read_document", "upstream", target="requirement:project_isolation"
    )
    assert reverse["paths"]["upstream"]
    criterion = trace(result, "criterion:allow_owned_document", "downstream")
    assert any(p["ref"].startswith("test_case:") for p in criterion["paths"]["downstream"])
    assert trace(result, "system:forge_workspace", max_depth=1)["truncated"]
    assert forward == trace(
        result, "requirement:project_isolation", "downstream", target="code:read_document"
    )


def test_unknown_trace_is_actionable(repo: Path) -> None:
    run = cli(repo, "trace", "code:missing")
    assert run.returncode == 2
    assert "missing" in json.loads(run.stdout)["error"]


def test_revision_comparison_does_not_checkout_or_ignore_dirty_changes(repo: Path) -> None:
    revision = git(repo, "rev-parse", "HEAD")
    before = crawl(repo, revision=revision)
    path = repo / "src/knowledge.py"
    path.write_text(path.read_text() + "\n# Changed implementation with unchanged annotations\n")
    after = crawl(repo)
    delta = compare(before, after)
    assert "src/knowledge.py" in delta["changed_files"]
    assert any(
        row["ref"] == "code:read_document" and row["source_changed"] for row in delta["changes"]
    )
    assert delta["impact_basis"] == "inferred_from_model"
    assert before.model == after.model
    assert git(repo, "rev-parse", "HEAD") == revision
    assert "Changed implementation" in path.read_text()
    assert cli(repo, "compare", "--base", revision, "--fail-on-change").returncode == 1
    assert cli(repo, "compare", "--base", "does-not-exist").returncode == 2


def test_removed_item_impacts_surviving_dependants(repo: Path) -> None:
    before = crawl(repo)
    after = deepcopy(before)
    after.model["code"] = [r for r in after.model["code"] if r["id"] != "read_document"]
    delta = compare(before, after)
    assert any(
        r["ref"] == "code:read_document" and r["change"] == "removed" for r in delta["changes"]
    )
    assert any("code:read_document" in r["because"] for r in delta["affected"])


def test_comparison_rejects_other_repository(repo: Path) -> None:
    before = crawl(repo)
    after = deepcopy(before)
    after.model["project"]["repository_id"] = "other"
    with pytest.raises(ModelInputError, match="identities"):
        compare(before, after)


def test_review_gate_and_snapshot_queries(repo: Path, tmp_path: Path) -> None:
    result = crawl(repo)
    snapshot = tmp_path / "snapshot.json"
    snapshot.write_text(result.to_json())
    assert not schema_errors(result.to_dict(), "snapshot")
    assert reviews(load_snapshot(snapshot))["unresolved"] > 0
    run = cli(repo, "reviews", "--snapshot", str(snapshot), "--check")
    assert run.returncode == 1
    run = cli(repo, "trace", "code:read_document", "--snapshot", str(snapshot))
    assert run.returncode == 0, run.stdout


@pytest.mark.parametrize(
    "ref",
    [
        "code:read_document",
        "requirement:project_isolation",
        "criterion:allow_owned_document",
        "container:application",
        "flow:read_note/step:read",
    ],
)
def test_update_preview_then_write_preserves_semantics(repo: Path, ref: str) -> None:
    before = crawl(repo)
    preview = maintain(repo, ref, "update", "Updated contract wording", "test-agent")
    assert "updated_at" in preview["diff"]
    assert crawl(repo).source == before.source
    output = maintain(
        repo,
        ref,
        "update",
        "Updated contract wording",
        "test-agent",
        True,
        preview["expected_digest"],
    )
    assert output["written"]
    after = crawl(repo)
    assert not [f for f in after.findings if f.severity == "error"]
    assert after.source["input_digest"] != before.source["input_digest"]


# @forge:test_case
# description: Persist an exact-revision review with a rationale for no change.
# id: explicit_model_review
# name: Explicit Model Review
# symbol: test_no_change_review_acknowledges_exact_revision
# verifies:
# - criterion: criterion:model_maintenance
#   description: Confirm explicit review survives committing its metadata.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:model_maintenance
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_no_change_review_acknowledges_exact_revision(repo: Path) -> None:
    preview = maintain(
        repo,
        "code:read_document",
        "no_change",
        "Existing JSON already checks project identity",
        "reviewer",
    )
    maintain(
        repo,
        "code:read_document",
        "no_change",
        "Existing JSON already checks project identity",
        "reviewer",
        True,
        preview["expected_digest"],
    )
    commit(repo, "Record explicit no-change review")
    result = crawl(repo)
    assert result.freshness["code:read_document"] == "reviewed"
    record = next(r for r in result.model["code"] if r["id"] == "read_document")
    assert record["extensions"]["org.forge.maintenance"]["reason"]


def test_maintenance_rejects_stale_digest_and_dirty_reviews(repo: Path) -> None:
    preview = maintain(repo, "code:read_document", "update", "Changed behavior", "agent")
    path = repo / "src/knowledge.py"
    path.write_text(path.read_text() + "\n# Concurrent change\n")
    with pytest.raises(ModelInputError, match="Input changed"):
        maintain(
            repo,
            "code:read_document",
            "update",
            "Changed behavior",
            "agent",
            True,
            preview["expected_digest"],
        )
    with pytest.raises(ModelInputError, match="Commit"):
        maintain(repo, "code:read_document", "review", "Checked behavior", "reviewer")


# @forge:test_case
# description: Preserve authored data and links while upgrading snapshot format.
# id: migrate_snapshot_without_loss
# name: Migrate Snapshot Without Loss
# symbol: test_migration_preserves_authored_data_and_does_not_invent_file_hashes
# verifies:
# - criterion: criterion:snapshot_compatibility
#   description: Upgrade 1.0 snapshots with null fingerprints and reject unknown versions.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:migrate_model_snapshot
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:snapshot_compatibility
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_migration_preserves_authored_data_and_does_not_invent_file_hashes(repo: Path) -> None:
    original = crawl(repo).to_dict()
    original["schema_version"] = "1.0.0"
    original["source"].pop("files")
    original["model"]["system"]["extensions"] = {"com.example.custom": {"nested": [1, "x"]}}
    migrated = migrate_snapshot(original)
    assert migrated["source"]["files"] is None
    assert migrated["model"] == original["model"]
    assert migrated["links"] == original["links"]
    assert migrated["history"] == original["history"]
    assert migrated["schema_version"] == "1.1.0"
    assert migrate_snapshot(migrated) == migrated
    bad = deepcopy(original)
    bad["schema_version"] = "9.0.0"
    with pytest.raises(ModelInputError, match="Unsupported"):
        migrate_snapshot(bad)
    bad = deepcopy(original)
    bad["model"]["system"]["id"] = "bad-id"
    with pytest.raises(ModelInputError, match="Invalid"):
        migrate_snapshot(bad)


def test_migration_cli_never_overwrites_input(repo: Path, tmp_path: Path) -> None:
    old = crawl(repo).to_dict()
    old["schema_version"] = "1.0.0"
    old["source"].pop("files")
    path = tmp_path / "old.json"
    path.write_text(json.dumps(old))
    run = subprocess.run(
        [sys.executable, "-m", "forge_model", "migrate", str(path), "--output", str(path)],
        capture_output=True,
        text=True,
    )
    assert run.returncode == 2
    assert json.loads(path.read_text()) == old


def test_review_is_invalidated_by_a_later_implementation_change(repo: Path) -> None:
    """A persisted no-change review cannot mask subsequent implementation edits."""
    preview = maintain(repo, "code:read_document", "review", "Checked query", "reviewer")
    maintain(
        repo,
        "code:read_document",
        "review",
        "Checked query",
        "reviewer",
        True,
        preview["expected_digest"],
    )
    commit(repo, "Record review")
    assert crawl(repo).freshness["code:read_document"] == "reviewed"
    path = repo / "src/knowledge.py"
    path.write_text(path.read_text().replace('return str(record["body"])', 'return "changed"'))
    commit(repo, "Change implementation")
    result = crawl(repo)
    assert result.freshness["code:read_document"] == "needs_review"
    assert any(row["ref"] == "code:read_document" for row in reviews(result)["items"])


def test_nested_maintenance_preserves_unrelated_extensions_and_markdown(repo: Path) -> None:
    """Recording a criterion update preserves its prose and unknown extension payloads."""
    path = repo / ".forge/specifications/knowledge_access.md"
    text = path.read_text().replace(
        "id: allow_owned_document\n",
        "id: allow_owned_document\n    extensions:\n"
        "      com.example.extra:\n        untouched: [1, two]\n",
    )
    path.write_text(text)
    original_body = text.split("\n---\n", 1)[1]
    preview = maintain(
        repo, "criterion:allow_owned_document", "update", "Reconciled wording", "agent"
    )
    maintain(
        repo,
        "criterion:allow_owned_document",
        "update",
        "Reconciled wording",
        "agent",
        True,
        preview["expected_digest"],
    )
    result = crawl(repo)
    from forge_model.queries import records

    criterion = records(result)["criterion:allow_owned_document"]
    assert criterion["extensions"]["com.example.extra"] == {"untouched": [1, "two"]}
    assert path.read_text().split("\n---\n", 1)[1] == original_body


def test_migrated_snapshot_comparison_discloses_missing_source_evidence(
    repo: Path, tmp_path: Path
) -> None:
    """No file hashes is unknown source impact, not evidence of no changes."""
    current = crawl(repo)
    old = current.to_dict()
    old["schema_version"] = "1.0.0"
    old["source"].pop("files")
    migrated = tmp_path / "migrated.json"
    migrated.write_text(json.dumps(migrate_snapshot(old)))
    assert compare(load_snapshot(migrated), current)["source_comparison"] == "unavailable"


def test_retired_records_do_not_participate_in_live_trace(repo: Path) -> None:
    """Superseded decision endpoints remain history, not active influence edges."""
    from test_history import replace_code

    replace_code(repo)
    result = crawl(repo)
    with pytest.raises(ModelInputError, match="retired"):
        trace(result, "decision:scope_knowledge_reads")
    traced = trace(result, "code:fetch_owned_document", "upstream")
    assert all(
        row["ref"] != "decision:scope_knowledge_reads" for row in traced["paths"]["upstream"]
    )


def test_dependency_cycles_terminate_and_never_return_the_origin(repo: Path) -> None:
    """Legitimate circular influences are finite navigation, not recursive failures."""
    result = crawl(repo)
    result.links.extend(
        [
            {
                "from": "component:knowledge_repository",
                "to": "code:read_document",
                "relation": "uses_type",
            },
            {
                "from": "code:read_document",
                "to": "component:knowledge_repository",
                "relation": "uses_type",
            },
        ]
    )
    report = trace(result, "code:read_document")
    for rows in report["paths"].values():
        assert all(row["ref"] != "code:read_document" for row in rows)
        assert len({row["ref"] for row in rows}) == len(rows)


def test_scoped_review_queue_only_contains_selected_dependants(repo: Path) -> None:
    """A selected leaf can be reviewed without unrelated model onboarding work."""
    result = crawl(repo)
    report = reviews(result, scope="code:read_document")
    assert report["scope"] == "code:read_document"
    assert "code:read_document" in {row["ref"] for row in report["items"]}
    assert "system:forge_workspace" not in {row["ref"] for row in report["items"]}
    run = cli(repo, "reviews", "--ref", "code:read_document", "--check")
    assert run.returncode == 1
    assert json.loads(run.stdout)["scope"] == "code:read_document"


def test_snapshot_cannot_hide_dependencies_with_a_stale_link_index(
    repo: Path, tmp_path: Path
) -> None:
    """Queries reject structurally valid snapshots with missing derived relationships."""
    value = crawl(repo).to_dict()
    value["links"] = []
    path = tmp_path / "inconsistent.json"
    path.write_text(json.dumps(value))
    with pytest.raises(ModelInputError, match="relationships"):
        load_snapshot(path)


# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_revision_compa_2b8bd289
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:compare_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_revision_comparison_does_not_checkout_or_ignore_dirty_changes
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_comparison_rej_1835c780
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:compare_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_comparison_rejects_other_repository
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_unknown_trace_is_actionable
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:trace_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_unknown_trace_is_actionable
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_update_preview_8b5e3f09
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:maintain_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_update_preview_then_write_preserves_semantics
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_maintenance_re_6f9d768a
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:maintain_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_maintenance_rejects_stale_digest_and_dirty_reviews
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_queries_test_snapshot_canno_4d1daf24
# name: test_queries.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:migrate_model_snapshot
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_snapshot_cannot_hide_dependencies_with_a_stale_link_index
# @forge:end
