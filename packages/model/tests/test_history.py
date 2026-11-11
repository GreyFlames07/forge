"""Git-backed history and freshness tests use isolated, real repositories."""

import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from forge_model import crawl

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/team_notes"


def git(root: Path, *args: str) -> str:
    """Run a checked Git command in the disposable test repository."""
    return subprocess.run(
        ["git", "-C", str(root), *args], check=True, capture_output=True, text=True
    ).stdout.strip()


def commit(root: Path, message: str) -> str:
    """Commit only fixture files with local test identity."""
    git(root, "add", ".")
    git(root, "commit", "-m", message)
    return git(root, "rev-parse", "HEAD")


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """Initialize the generic example with independent Git history."""
    shutil.copytree(
        EXAMPLE,
        tmp_path,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", "local"),
    )
    git(tmp_path, "init")
    git(tmp_path, "config", "user.name", "Model test")
    git(tmp_path, "config", "user.email", "model@example.invalid")
    (tmp_path / ".gitignore").write_text(".forge/local/\n")
    commit(tmp_path, "Initial model")
    return tmp_path


def replace_code(repo: Path) -> None:
    """Remove the original identity while preserving its historical decision."""
    path = repo / "src/notes.py"
    path.write_text(path.read_text().replace("# id: fetch_note\n", "# id: fetch_owned_note\n"))
    path = repo / ".forge/decisions.yaml"
    data = yaml.safe_load(path.read_text())
    data["decisions"].append(
        {
            "id": "new_read_strategy",
            "from": "requirement:tenant_isolation",
            "to": "code:fetch_owned_note",
            "description": "New implementation choice.",
            "supersedes": ["decision:scope_note_reads"],
        }
    )
    path.write_text(yaml.safe_dump(data, sort_keys=False))
    knowledge = repo / ".forge/knowledge/isolation.md"
    knowledge.write_text(
        knowledge.read_text().replace("decision:scope_note_reads", "decision:new_read_strategy")
    )
    flows = repo / ".forge/containers.yaml"
    flows.write_text(flows.read_text().replace("code:fetch_note", "code:fetch_owned_note"))
    commit(repo, "Replace source identity and supersede decision")


# @forge:test_case
# id: deleted_code_resolves_at_original_relationship_revision
# name: Deleted Code Resolves At Original Relationship Revision
# description: Exercise history integrity against the public model pipeline.
# symbol: test_deleted_code_resolves_at_original_relationship_revision
# verifies:
# - criterion: criterion:history_integrity
#   description: Checks the stated contract with a concrete fixture or isolated repository.
# @forge:end


def test_deleted_code_resolves_at_original_relationship_revision(repo: Path) -> None:
    """Superseded endpoints navigate history without retaining fake live code."""
    original = git(repo, "rev-parse", "HEAD")
    replace_code(repo)
    result = crawl(repo)
    assert not [f for f in result.findings if f.severity == "error"]
    assert any(
        h["owner"] == "decision:scope_note_reads"
        and h["target"] == "code:fetch_note"
        and h["revision"] == original
        for h in result.history
    )
    assert all(c["id"] != "fetch_note" for c in result.model["code"])


def test_target_existence_without_original_relationship_is_insufficient(repo: Path) -> None:
    """A changed historical rationale must not borrow proof from another version."""
    replace_code(repo)
    path = repo / ".forge/decisions.yaml"
    data = yaml.safe_load(path.read_text())
    data["decisions"][0]["description"] = "Different relationship reasoning never coexisted."
    path.write_text(yaml.safe_dump(data))
    result = crawl(repo)
    assert any(
        f.code == "historical_target_unavailable" and f.ref == "decision:scope_note_reads"
        for f in result.findings
    )
    assert not any(h["target"] == "code:fetch_note" for h in result.history)


def test_unavailable_history_does_not_hide_live_errors(repo: Path) -> None:
    """Missing history is a warning; broken current references still fail."""
    replace_code(repo)
    result = crawl(repo, history_limit=0)
    assert any(f.code == "historical_target_unavailable" for f in result.findings)
    path = repo / ".forge/decisions.yaml"
    data = yaml.safe_load(path.read_text())
    data["decisions"][-1]["to"] = "code:missing_now"
    path.write_text(yaml.safe_dump(data))
    assert any(f.code == "unresolved_reference" for f in crawl(repo).findings)


def test_review_freshness_ignores_unrelated_commits_but_detects_dirty_code(repo: Path) -> None:
    """Review is recorded explicitly and never implied by extraction."""
    reviewed = git(repo, "rev-parse", "HEAD")
    path = repo / "src/notes.py"
    path.write_text(
        path.read_text().replace(
            "# id: fetch_note\n", f"# id: fetch_note\n# reviewed_revision: {reviewed}\n"
        )
    )
    commit(repo, "Record code review")
    assert crawl(repo).freshness["code:fetch_note"] == "reviewed"
    (repo / "unrelated.txt").write_text("Unrelated change")
    commit(repo, "Unrelated file")
    assert crawl(repo).freshness["code:fetch_note"] == "reviewed"
    path.write_text(path.read_text() + "\n# Uncommitted implementation change\n")
    assert crawl(repo).freshness["code:fetch_note"] == "needs_review"


def test_history_from_nested_customer_directory(tmp_path: Path) -> None:
    """Git blob lookups include the project prefix inside a monorepo."""
    root = tmp_path / "customer"
    shutil.copytree(EXAMPLE, root, ignore=shutil.ignore_patterns("__pycache__", "local"))
    git(tmp_path, "init")
    git(tmp_path, "config", "user.name", "Model test")
    git(tmp_path, "config", "user.email", "model@example.invalid")
    original = commit(tmp_path, "Nested customer")
    replace_code(root)
    result = crawl(root)
    assert any(
        h["revision"] == original and h["target"] == "code:fetch_note" for h in result.history
    )


@pytest.mark.parametrize("timestamp_only", [True, False])
def test_upstream_requirement_change_flags_reviewed_code(repo: Path, timestamp_only: bool) -> None:
    """An unchanged implementation is stale after upstream decision input changes."""
    reviewed = git(repo, "rev-parse", "HEAD")
    code = repo / "src/notes.py"
    code.write_text(
        code.read_text().replace(
            "# id: fetch_note\n", f"# id: fetch_note\n# reviewed_revision: {reviewed}\n"
        )
    )
    commit(repo, "Record implementation review")
    assert crawl(repo).freshness["code:fetch_note"] == "reviewed"
    spec = repo / ".forge/specifications/note_access.md"
    if timestamp_only:
        spec.write_text(
            spec.read_text().replace(
                "id: tenant_isolation\n",
                'id: tenant_isolation\n  updated_at: "2026-10-28T12:00:00Z"\n',
            )
        )
    else:
        spec.write_text(
            spec.read_text().replace(
                "A member cannot read another organization's notes.",
                "A member cannot read another organization's notes, including archived notes.",
            )
        )
    commit(repo, "Record upstream requirement update")
    result = crawl(repo)
    assert not [f for f in result.findings if f.severity == "error"]
    assert result.freshness["code:fetch_note"] == "needs_review"
    if timestamp_only:
        assert any(
            f.code == "upstream_updated" and f.ref == "code:fetch_note" for f in result.findings
        )
    # An explicit review of the new source state can acknowledge the dependency.
    current = git(repo, "rev-parse", "HEAD")
    code.write_text(code.read_text().replace(reviewed, current))
    commit(repo, "Review implementation against updated requirement")
    assert crawl(repo).freshness["code:fetch_note"] == "reviewed"
