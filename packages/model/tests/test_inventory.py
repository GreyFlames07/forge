"""Detect changes outside model roots through real Git and snapshot comparison."""

from pathlib import Path

from test_history import commit, git
from test_history import repo as repo

from forge_model import compare, crawl


# @forge:test_case
# description: Compare committed and working trees after out-of-root tooling additions,
#   edits, deletion, rename and untracked changes; ignored runtime state stays excluded.
# id: maintenance_repository_inventory
# name: Complete repository inventory
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:inventory_repository_changes
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_unmodeled_paths_and_renames_are_visible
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


# @forge:test_case
# id: coverage_packages_model_tests_test_inventory_test_unmodeled_sy_7fba12d4
# name: test_inventory.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:inventory_repository_changes
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_unmodeled_symlink_is_hashed_without_reading_target
# @forge:end


# @forge:test_case
# id: coverage_packages_model_tests_test_inventory
# name: test_inventory.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies:
# - criterion: criterion:repository_inventory
#   description: Assert the stated acceptance behaviour through the implementation.
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: criterion:repository_inventory
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# locator: file
# @forge:end
