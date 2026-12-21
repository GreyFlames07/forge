"""Read native repository controls; local actor strings are never approvals."""

import fnmatch
import json
import subprocess
from pathlib import Path
from typing import Any
from urllib.parse import quote

from forge_model.source import Repository

from .checks import inventory
from .common import CliError


def github(root: Path, endpoint: str) -> Any:
    """Read GitHub through the user's native authenticated CLI without exposing tokens."""
    result = subprocess.run(
        ["gh", "api", endpoint], cwd=root, capture_output=True, text=True, timeout=30, check=False
    )
    if result.returncode:
        raise CliError("Repository controls are unavailable; check native CLI access")
    return json.loads(result.stdout)


def assess_protection(value: dict[str, Any]) -> list[str]:
    """Require real code-owner review, stale-review dismissal and status checks."""
    reviews = value.get("required_pull_request_reviews") or {}
    checks = value.get("required_status_checks") or {}
    failures = []
    if not reviews.get("require_code_owner_reviews"):
        failures.append("Code-owner review is not required")
    if not reviews.get("dismiss_stale_reviews"):
        failures.append("Approval is not invalidated by later commits")
    if reviews.get("required_approving_review_count", 0) < 1:
        failures.append("Maintainer approval is not required")
    if not checks.get("contexts") and not checks.get("checks"):
        failures.append("Required CI checks are not configured")
    if not checks.get("strict"):
        failures.append("Required checks do not require an up-to-date candidate")
    return failures


def approved(reviews: list[dict[str, Any]], head: str, owners: set[str], author: str) -> bool:
    """Use each maintainer's latest authenticated disposition for the exact candidate."""
    latest: dict[str, dict[str, Any]] = {}
    for review in sorted(reviews, key=lambda item: item.get("submitted_at") or ""):
        user = review.get("user", {}).get("login", "")
        if user in owners and user != author and review.get("state") != "COMMENTED":
            latest[user] = review
    return any(r.get("state") == "APPROVED" and r.get("commit_id") == head for r in latest.values())


# @forge:code
# id: verify_native_review_controls
# name: Verify native review controls
# description: Inspect authenticated branch and PR review state, fail closed when controls
#   are unavailable, and distinguish local check success from maintainer acceptance.
# component: component:cli_interface
# symbol: inspect_controls
# @forge:end
def inspect_controls(root: Path, pr: int | None = None) -> dict[str, Any]:
    """Inspect configured native GitHub protections; never change repository settings."""
    try:
        result = subprocess.run(
            ["gh", "repo", "view", "--json", "nameWithOwner,defaultBranchRef"],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=30,
            check=True,
        )
        repo = json.loads(result.stdout)
        name = repo["nameWithOwner"]
        branch = repo["defaultBranchRef"]["name"]
        failures = assess_protection(
            github(root, "repos/" + name + "/branches/" + quote(branch, safe="") + "/protection")
        )
        value: dict[str, Any] = {
            "state": "verified" if not failures else "blocked",
            "repository": name,
            "branch": branch,
            "findings": failures,
        }
        if pr is not None:
            pull = github(root, f"repos/{name}/pulls/{pr}")
            head, base = pull["head"]["sha"], pull["base"]["sha"]
            if (
                not Repository(root)
                .git("rev-parse", "--verify", "--end-of-options", head + "^{commit}")
                .strip()
            ):
                raise CliError("Current candidate is not available for trusted review comparison")
            policy = inventory(root, base)
            paths = Repository(root).git("diff", "--name-only", "-z", base, head, "--").split("\0")
            protected = [
                p
                for p in paths
                if p
                and any(
                    fnmatch.fnmatch(p, pattern) for pattern in policy.get("protected_paths", [])
                )
            ]
            rows = []
            page = 1
            while True:
                reviews = github(root, f"repos/{name}/pulls/{pr}/reviews?per_page=100&page={page}")
                rows.extend(reviews)
                if len(reviews) < 100:
                    break
                page += 1
                if page > 20:
                    raise CliError("Review history exceeds the supported inspection bound")
            owner = name.split("/", 1)[0]
            value.update(
                {
                    "head": head,
                    "protected_changes": protected,
                    "maintainer_approved": approved(
                        rows, head, set(policy.get("maintainers", [owner])), pull["user"]["login"]
                    ),
                }
            )
            if not value["maintainer_approved"]:
                value["state"] = "blocked"
                value["findings"].append("Candidate needs maintainer review of this exact revision")
        return value
    except (ValueError, OSError, KeyError, subprocess.SubprocessError):
        return {
            "state": "unverified",
            "findings": ["Native repository controls could not be verified"],
        }
