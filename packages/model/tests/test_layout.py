"""Split-file authoring and lossless migration through actual model tooling."""

from pathlib import Path

import pytest
import yaml
from test_history import git
from test_history import repo as repo

from forge_model import crawl, trace
from forge_model.layout import migrate_layout
from forge_model.maintenance import maintain
from forge_model.source import ModelInputError
from forge_model.types import Result


# @forge:test_case
# description: Exercise individual-file storage and bounded reading through native
#   model tooling.
# id: atomic_layout_roundtrip
# name: Atomic Layout Roundtrip
# symbol: test_layout_migration_preserves_model_and_locations
# verifies:
# - criterion: criterion:individual_files_preserve_model
#   description: Assert the stated contract against an isolated real repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:migrate_authored_layout
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:read_atomic_model_files
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:individual_files_preserve_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_layout_migration_preserves_model_and_locations(repo: Path) -> None:
    """Preview without writes, migrate with a digest and preserve source and design identities."""
    before = crawl(repo)
    original = (repo / ".forge/containers.yaml").read_bytes()
    preview = migrate_layout(repo)
    assert (repo / ".forge/containers.yaml").read_bytes() == original
    assert not (repo / ".forge/containers").exists()
    applied = migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    assert applied["written"]
    after = crawl(repo)
    assert after.model == before.model
    assert not [f for f in after.findings if f.severity == "error"]
    assert not (repo / ".forge/containers.yaml").exists()
    assert after.locations["container:application"]["file"] == ".forge/containers/application.yaml"
    assert after.locations["requirement:project_isolation"]["file"].startswith(
        ".forge/requirements/"
    )
    assert after.locations["decision:scope_knowledge_reads"]["file"].endswith(".md")
    assert (repo / applied["backup"] / "containers.yaml").read_bytes() == original
    assert migrate_layout(repo)["changes"] == []
    assert trace(after, "requirement:project_isolation")["paths"]["downstream"]
    # Maintenance updates the individual requirement and criterion, not its referring specification.
    source = repo / after.locations["requirement:project_isolation"]["file"]
    spec = repo / after.locations["specification:knowledge_access"]["file"]
    spec_bytes = spec.read_bytes()
    maintenance = maintain(
        repo, "criterion:allow_owned_document", "update", "Clarified design", "test"
    )
    maintain(
        repo,
        "criterion:allow_owned_document",
        "update",
        "Clarified design",
        "test",
        write=True,
        expected_digest=maintenance["expected_digest"],
    )
    assert "updated_at" in source.read_text()
    assert spec.read_bytes() == spec_bytes


# @forge:test_case
# description: Exercise individual-file storage and bounded reading through native
#   model tooling.
# id: atomic_layout_safety
# name: Atomic Layout Safety
# symbol: test_migration_rejects_collisions_and_stale_input
# verifies:
# - criterion: criterion:layout_migration_safety
#   description: Assert the stated contract against an isolated real repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:migrate_authored_layout
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:layout_migration_safety
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
def test_migration_rejects_collisions_and_stale_input(repo: Path) -> None:
    """Never overwrite a new-layout destination or apply a stale preview."""
    preview = migrate_layout(repo)
    (repo / "unrelated.txt").write_text("A new customer draft")
    with pytest.raises(ModelInputError, match="Input changed"):
        migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    (repo / "unrelated.txt").unlink()
    target = repo / ".forge/containers/application.yaml"
    target.parent.mkdir()
    container = dict(crawl(repo).model["container"][0])
    container.update(id="customer_owned", source_roots=[])
    content = yaml.safe_dump({"schema_version": "1.0.0", "container": container})
    target.write_text(content)
    with pytest.raises(ModelInputError, match="destination already exists"):
        migrate_layout(repo)
    assert target.read_text() == content


def test_split_files_resolve_old_git_history(repo: Path) -> None:
    """Historical reads still use the aggregate layout after current records move."""
    baseline = git(repo, "rev-parse", "HEAD")
    before = crawl(repo, revision=baseline)
    preview = migrate_layout(repo)
    migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    assert crawl(repo).model == before.model
    assert crawl(repo, revision=baseline).model == before.model


def test_missing_requirement_reference_and_duplicate_ownership_fail(repo: Path) -> None:
    """A manifest cannot silently drop a missing requirement or invent floating records."""
    preview = migrate_layout(repo)
    migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    path = repo / ".forge/requirements/project_isolation.md"
    original = path.read_bytes()
    path.unlink()
    assert any(f.severity == "error" for f in crawl(repo).findings)
    path.write_bytes(original)
    assert not [f for f in crawl(repo).findings if f.severity == "error"]
    duplicate = repo / ".forge/specifications/duplicate.md"
    duplicate.write_text(
        "---\nid: duplicate\nname: Duplicate owner\n"
        "applies_to: [system:forge_workspace]\n"
        "requirements: [requirement:project_isolation]\n---\n"
    )
    assert any(f.code == "duplicate_id" for f in crawl(repo).findings)


def test_application_failure_restores_exact_original_bytes(
    repo: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A validation failure after writes restores original modes and CRLF source bytes."""
    from forge_model import layout

    central = repo / ".forge/containers.yaml"
    central.write_bytes(central.read_bytes().replace(b"\n", b"\r\n"))
    central.chmod(0o600)
    original = central.read_bytes()
    before = crawl(repo)
    preview = migrate_layout(repo)
    actual_crawl = layout.crawl
    calls = 0

    def failing_crawl(root: Path) -> "Result":
        nonlocal calls
        calls += 1
        if calls == 3:
            raise ModelInputError("Injected post-write validation failure")
        return actual_crawl(root)

    monkeypatch.setattr(layout, "crawl", failing_crawl)
    with pytest.raises(ModelInputError, match="post-write"):
        migrate_layout(repo, write=True, expected_digest=preview["expected_digest"])
    assert central.read_bytes() == original
    assert central.stat().st_mode & 0o777 == 0o600
    assert not list((repo / ".forge/containers").glob("*.yaml"))
    assert crawl(repo).model == before.model


@pytest.mark.parametrize(
    "ref",
    [
        "container:application",
        "decision:scope_knowledge_reads",
        "specification:knowledge_access",
        "flow:read_note/step:read",
    ],
)
def test_metadata_maintenance_preserves_each_atomic_authority(repo: Path, ref: str) -> None:
    """Metadata edits retain YAML envelopes, referenced requirements and Markdown reasoning."""
    from forge_model.engine import semantic_record

    plan = migrate_layout(repo)
    migrate_layout(repo, write=True, expected_digest=plan["expected_digest"])
    before = crawl(repo)
    preview = maintain(repo, ref, "update", "Checked authored source", "test")
    maintain(
        repo,
        ref,
        "update",
        "Checked authored source",
        "test",
        write=True,
        expected_digest=preview["expected_digest"],
    )
    after = crawl(repo)
    assert not [f for f in after.findings if f.severity == "error"]
    assert semantic_record(after.model) == semantic_record(before.model)


# @forge:test_case
# id: coverage_packages_model_tests_test_layout_test_missing_require_395f6dff
# name: test_layout.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:read_atomic_model_files
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_missing_requirement_reference_and_duplicate_ownership_fail
# @forge:end
