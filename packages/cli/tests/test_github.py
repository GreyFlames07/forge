"""Hosted launch resolves source branches without publishing or modifying Git state."""

import subprocess
from pathlib import Path

import pytest

from forge_cli.common import CliError
from forge_cli.github import dashboard_url
from forge_cli.main import main


def test_source_branch_url_preserves_git(root: Path) -> None:
    """Launch reads Git origin and branch without creating any managed files."""
    subprocess.run(
        ["git", "init", "-b", "feature/model", str(root)], check=True, capture_output=True
    )
    subprocess.run(
        ["git", "-C", str(root), "remote", "add", "origin", "git@github.com:example/notes.git"],
        check=True,
    )
    before = subprocess.check_output(["git", "-C", str(root), "status", "--porcelain"])
    assert (
        dashboard_url(root, "https://viewer.example")
        == "https://viewer.example/?provider=github&repository=example%2Fnotes&ref=feature%2Fmodel"
    )
    assert subprocess.check_output(["git", "-C", str(root), "status", "--porcelain"]) == before
    assert not (root / ".forge/publishing.json").exists()


def test_missing_github_origin_is_explicit(root: Path) -> None:
    """Hosted launch requires source identity rather than silently using another repository."""
    with pytest.raises(CliError, match="GitHub origin"):
        dashboard_url(root, "https://viewer.example")


def test_publishing_command_is_retired() -> None:
    """The removed publishing workflow cannot accidentally run."""
    with pytest.raises(SystemExit) as error:
        main(["publish", "setup"])
    assert error.value.code == 2
