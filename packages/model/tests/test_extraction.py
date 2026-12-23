"""Input boundaries and source-owned extraction correctness."""

import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from forge_model import crawl
from forge_model.source import ModelInputError, Repository, parse_yaml

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


def test_excluded_dependency_directories_are_not_walked(tmp_path: Path) -> None:
    """Report one excluded subtree without enumerating dependencies or following links."""
    source = tmp_path / "src"
    source.mkdir()
    (source / "app.py").write_text("# authored source\n")
    dependencies = source / "node_modules/dependency"
    dependencies.mkdir(parents=True)
    (dependencies / "large.py").write_text("# excluded source\n")
    (source / "linked").symlink_to(dependencies, target_is_directory=True)
    repository = Repository(tmp_path)
    assert repository.paths("src", ["**/node_modules/**"]) == [
        "src/app.py",
        "src/linked",
        "src/node_modules/",
    ]
    # A file-specific exclusion must not prune its siblings' directory.
    assert "src/app.py" in repository.paths("src", ["**/app.py"])


@pytest.fixture
def project(tmp_path: Path) -> Path:
    """Copy only the authored example, not generated artifacts."""
    shutil.copytree(
        EXAMPLE, tmp_path, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "local")
    )
    return tmp_path


@pytest.mark.parametrize(
    "text",
    [
        "id: one\nid: two",
        "x: &a []\ny: *a",
        "x: !!python/object/apply:os.system [echo injected]",
        "x: .nan",
    ],
)
def test_unsafe_or_ambiguous_yaml_is_rejected(text: str) -> None:
    """No alias expansion, duplicate keys, unsafe constructors or non-JSON numbers."""
    with pytest.raises(ModelInputError):
        parse_yaml(text)


def test_timestamp_is_not_implicitly_converted() -> None:
    """YAML and JSON schema agree about serialized timestamp type."""
    assert parse_yaml("reviewed_at: 2026-10-28T12:00:00Z")["reviewed_at"] == "2026-10-28T12:00:00Z"


def test_annotation_in_python_string_is_not_extracted(project: Path) -> None:
    """Strings containing apparent annotations are data, not model comments."""
    path = project / "src/knowledge.py"
    path.write_text(
        path.read_text() + '\ntext = """\n# @forge:code\n# id: pretend\n# @forge:end\n"""\n'
    )
    assert all(c["id"] != "pretend" for c in crawl(project).model["code"])


# @forge:test_case
# description: Exercise no execution against the public model pipeline.
# id: source_is_not_executed
# name: Source Is Not Executed
# symbol: test_source_is_not_executed
# verifies:
# - criterion: criterion:no_execution
#   description: Checks the stated contract with a concrete fixture or isolated repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:no_execution
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end


def test_source_is_not_executed(project: Path) -> None:
    """Extraction never imports customer modules."""
    path = project / "src/knowledge.py"
    path.write_text(path.read_text() + '\nraise RuntimeError("must not execute")\n')
    assert not [f for f in crawl(project).findings if f.severity == "error"]


def test_strict_verification_pinpoints_unmodeled_owned_source(project: Path) -> None:
    """New runtime files cannot disappear from verification by omitting their annotations."""
    (project / "src/unmapped.py").write_text("raise RuntimeError('never execute source')\n")
    result = crawl(project, verification_strict=True)
    assert any(
        f.code == "verification_unmodeled_source"
        and f.source == "src/unmapped.py"
        and f.severity == "error"
        for f in result.findings
    )


def test_missing_symbol_is_reported(project: Path) -> None:
    """Code links must identify actual Python symbols."""
    path = project / "src/knowledge.py"
    path.write_text(path.read_text().replace("# symbol: read_document", "# symbol: nonexistent"))
    assert any(
        f.code == "input" and "Missing Python symbol" in f.message for f in crawl(project).findings
    )


# @forge:test_case
# description: Exercise bounded paths against the public model pipeline.
# id: symlink_source_cannot_escape_repository
# name: Symlink Source Cannot Escape Repository
# symbol: test_symlink_source_cannot_escape_repository
# verifies:
# - criterion: criterion:bounded_paths
#   description: Checks the stated contract with a concrete fixture or isolated repository.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:read_repository
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:bounded_paths
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end


def test_symlink_source_cannot_escape_repository(
    project: Path, tmp_path_factory: pytest.TempPathFactory
) -> None:
    """Reading a source-root symlink cannot ingest files outside the repository."""
    external = tmp_path_factory.mktemp("external") / "private.py"
    external.write_text("private = True")
    (project / "src/leak.py").symlink_to(external)
    assert any(f.code == "input" and "Symlink" in f.message for f in crawl(project).findings)


def test_traversal_root_is_rejected(project: Path) -> None:
    """Declared source roots are repository-relative, not arbitrary filesystem access."""
    path = project / ".forge/containers.yaml"
    path.write_text(path.read_text().replace("- src", "- ../outside"))
    assert any(f.severity == "error" for f in crawl(project).findings)


def test_unterminated_annotation_is_actionable(project: Path) -> None:
    """Malformed annotations report their file rather than disappearing."""
    (project / "src/bad.py").write_text("# @forge:code\n# id: unfinished\n")
    assert any(
        f.source == "src/bad.py" and "Unterminated" in f.message for f in crawl(project).findings
    )


def test_cli_writes_only_generated_files(project: Path) -> None:
    """Generated indexes are useful without editing authored requirements."""
    spec = project / ".forge/specifications/knowledge_access.md"
    original = spec.read_bytes()
    command = [sys.executable, "-m", "forge_model", str(project), "--write"]
    run = subprocess.run(command, capture_output=True, text=True)
    assert run.returncode == 0, run.stdout
    assert spec.read_bytes() == original
    assert (project / ".forge/local/indexes/references.json").is_file()
    assert (project / ".forge/local/indexes/history.json").is_file()


def test_unknown_frontmatter_field_fails(project: Path) -> None:
    """Misspelled core fields must not be mistaken for extensions."""
    path = project / ".forge/specifications/knowledge_access.md"
    path.write_text(path.read_text().replace("requirements:", "requiremnts:"))
    assert any(f.code == "input" for f in crawl(project).findings)


def test_ignored_authored_drafts_remain_untouched(project: Path) -> None:
    """Apply crawler exclusions consistently to authored drafts and source annotations."""
    import yaml

    config = project / ".forge/crawler.yaml"
    value = yaml.safe_load(config.read_text())
    value["ignore_patterns"].append(".forge/knowledge/private-draft.md")
    config.write_text(yaml.safe_dump(value))
    draft = project / ".forge/knowledge/private-draft.md"
    content = "Unfinished customer-owned draft without model frontmatter.\n"
    draft.write_text(content)
    snapshot = crawl(project)
    assert not [finding for finding in snapshot.findings if finding.severity == "error"]
    assert any(
        finding.source == ".forge/knowledge/private-draft.md" and finding.code == "excluded"
        for finding in snapshot.findings
    )
    assert draft.read_text() == content


# @forge:test_case
# id: coverage_packages_model_tests_test_extraction_test_missing_symbol_is_reported
# name: test_extraction.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:crawl_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_missing_symbol_is_reported
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_extraction_test_unknown_fro_3ce7ae68
# name: test_extraction.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:extract_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_unknown_frontmatter_field_fails
# @forge:end
