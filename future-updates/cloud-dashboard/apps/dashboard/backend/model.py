"""Read one GitHub branch revision as data and compile it with the shared engine."""

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

MAX_RESPONSE = 32 * 1024 * 1024


# @forge:component
# id: cloud_model_reader
# name: Cloud Model Reader
# description: Resolve a GitHub branch and compile bounded repository files without executing them.
# container: container:dashboard_backend
# responsibilities:
# - Authorize every read and maintain the current branch model with bounded private caches.
# - Read one immutable revision and return the same engine representation as the local server.
# @forge:end
class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Reject redirects rather than forwarding caller credentials."""

    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


def download(url: str, token: str = "", limit: int = MAX_RESPONSE) -> bytes:
    """Fetch bounded GitHub bytes; never follow arbitrary redirects."""
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Forge-Dashboard",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    opener = urllib.request.build_opener(NoRedirect())
    try:
        response = opener.open(urllib.request.Request(url, headers=headers), timeout=20)
    except urllib.error.HTTPError:
        raise ValueError(
            "GitHub denied access or the repository/branch is unavailable."
        ) from None
    with response:
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Repository download exceeds the supported size.")
    return data


# @forge:code
# id: read_github_branch
# name: Read GitHub Branch
# description: Authorize a branch head and update its cached model from changed Git blobs.
# component: component:cloud_model_reader
# @forge:end
def load_model(
    repository: str, branch: str, token: str = "", head_only: bool = False
) -> dict[str, Any]:
    """Return the current branch model with explicit immutable source provenance."""
    if (
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+", repository)
        or repository.split("/")[1] in {".", ".."}
        or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9/_.-]{0,254}", branch)
        or ".." in branch
        or "//" in branch
        or branch.endswith("/")
    ):
        raise ValueError("Choose a GitHub OWNER/REPO and source branch.")
    if len(token) > 4096 or any(ord(char) < 32 for char in token):
        raise ValueError("Invalid GitHub credential.")
    base = "https://api.github.com/repos/" + repository
    record = json.loads(
        download(
            base + "/branches/" + urllib.parse.quote(branch, safe=""),
            token,
            2 * 1024 * 1024,
        )
    )
    revision = record.get("commit", {}).get("sha")
    if not isinstance(revision, str) or not re.fullmatch(r"[a-f0-9]{40,64}", revision):
        raise ValueError("GitHub returned an invalid revision.")
    if head_only:
        return {"revision": revision}
    from model_cache import update_model

    return update_model(repository, branch, revision, token, download)


if __name__ == "__main__":
    try:
        value = json.loads(sys.stdin.buffer.read(8193))
        print(
            json.dumps(
                load_model(
                    value["repository"],
                    value["branch"],
                    value.get("token", ""),
                    value.get("head_only", False),
                )
            )
        )
    except (OSError, ValueError, KeyError, TypeError):
        # Never emit archive URLs, credentials, repository contents or stack traces.
        print(
            json.dumps(
                {
                    "error": "Could not read this branch. Check GitHub access and model files."
                }
            )
        )
        sys.exit(1)
