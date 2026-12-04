"""Open hosted dashboards directly on the current GitHub source branch."""

import re
import urllib.parse
from pathlib import Path

from forge_model.source import Repository

from .common import CliError
from .services import validate_url


# @forge:code
# id: locate_github_dashboard
# name: Locate GitHub Dashboard
# description: Build a source-branch viewer URL without writing or publishing Git data.
# component: component:cli_dashboard
# @forge:end
def dashboard_url(root: Path, base: str) -> str:
    """Resolve the GitHub origin and current branch for a hosted viewer."""
    repo = Repository(root)
    origin = repo.git("remote", "get-url", "origin").strip()
    match = re.fullmatch(
        r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)([A-Za-z0-9-]+/[A-Za-z0-9_.-]+)",
        origin,
    )
    branch = repo.git("symbolic-ref", "--quiet", "--short", "HEAD").strip()
    if not match or not branch:
        raise CliError("Hosted viewing requires a GitHub origin and a checked-out branch")
    base = validate_url(base)
    return (
        base.rstrip("/")
        + "/?"
        + urllib.parse.urlencode(
            {
                "provider": "github",
                "repository": match[1].removesuffix(".git"),
                "ref": branch,
            }
        )
    )
