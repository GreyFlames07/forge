"""Detect changes outside model roots through real Git and snapshot comparison."""

from pathlib import Path

from test_history import commit, git
from test_history import repo as repo

from forge_model import compare, crawl


# @forge:test_case
# id: maintenance_repository_inventory
# name: Complete repository inventory
# description: Compare committed and working trees after out-of-root tooling additions,
#   edits, deletion, rename and untracked changes; ignored runtime state stays excluded.
# verifies:
# - criterion: criterion:maintenance_changed_path_inventory
#   description: Build and policy paths remain visible independently of annotation roots.
# @forge:end
def test_unmodeled_paths_and_renames_are_visible(repo: Path) -> None:
    (repo / "Makefile").write_text("check:\n\ttrue\n")
    (repo / "old.txt").write_text("keep")
    revision = commit(repo, "tooling")
    before = crawl(repo, revision=revision)
    assert before.source["files"] == crawl(repo).source["files"]
    (repo / "Makefile").write_text("check:\n\tfalse\n")
    (repo / "old.txt").rename(repo / "new.txt")
    (repo / ".github/workflows").mkdir(parents=True)
    (repo / ".github/workflows/check.yml").write_text("name: check\n")
    (repo / ".forge/local").mkdir(exist_ok=True)
    (repo / ".forge/local/ignored.json").write_text("{}")
    delta = compare(before, crawl(repo))
    expected = {"Makefile", "old.txt", "new.txt", ".github/workflows/check.yml"}
    assert set(delta["changed_files"]) == expected
    assert set(delta["unmapped_changed_files"]) == expected
    assert git(repo, "rev-parse", "HEAD") == revision


def test_unmodeled_symlink_is_hashed_without_reading_target(repo: Path, tmp_path: Path) -> None:
    outside = tmp_path.parent / (tmp_path.name + "-outside.txt")
    outside.write_text("private")
    (repo / "link").symlink_to(outside)
    before = crawl(repo).source["files"]["link"]
    outside.write_text("changed private contents")
    assert crawl(repo).source["files"]["link"] == before
