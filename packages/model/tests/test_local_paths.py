"""Local source access must preserve path boundaries without Git subprocesses."""

from pathlib import Path

import pytest

from forge_model.source import ModelInputError, Repository


# @forge:test_case
# component: component:model_engine
# description: Disable Git access, read an ordinary project file, and reject traversal,
#   absolute paths and symlinks without launching a repository command per path.
# id: local_repository_paths_without_git
# name: Local repository paths without Git
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:read_repository
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_local_paths_do_not_require_git
# @forge:end
def test_local_paths_do_not_require_git(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    def unexpected_git(*args: object) -> str:
        raise AssertionError("Local path access must not spawn Git")

    monkeypatch.setattr(Repository, "git", unexpected_git)
    (tmp_path / "source.py").write_text("customer source")
    repository = Repository(tmp_path)
    assert repository.read("source.py") == "customer source"
    assert repository.safe_path("missing/next.py") == tmp_path / "missing/next.py"
    assert repository.read_hashes["source.py"]
    for path in ("../outside", "/outside", "C:/outside", "dir\\outside"):
        with pytest.raises(ModelInputError):
            repository.safe_path(path)
    (tmp_path / "linked").symlink_to(tmp_path / "source.py")
    with pytest.raises(ModelInputError):
        repository.read("linked")
