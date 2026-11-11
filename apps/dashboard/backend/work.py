"""Authenticated cloud ticket operations; never execute customer code on the server."""

import hashlib
import json
import os
import re
import sys
import urllib.parse
from pathlib import Path
from typing import Any

from forge_cli.file_records import Records, locked, write
from forge_cli.work import WorkStore, dispatch
from github_tickets import GitHubTickets
from model import download


# @forge:code
# id: authorize_cloud_work
# name: Authorize Cloud Work
# description: Authorize repository work and scope launches to the authenticated account.
# component: component:cloud_model_reader
# @forge:end
def handle(value: dict[str, Any]) -> dict[str, Any]:
    """Authorize access before opening repository state, including cached tickets."""
    repository, token = value["repository"], value["token"]
    if (
        not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+", repository)
        or not token
    ):
        raise ValueError("Choose a repository and sign in to GitHub")
    download("https://api.github.com/repos/" + repository, token, 2 * 1024 * 1024)
    user = json.loads(download("https://api.github.com/user", token, 1024 * 1024))
    action = value.get("action", "list")
    if action not in {"list", "github"}:
        permission = json.loads(
            download(
                "https://api.github.com/repos/"
                + repository
                + "/collaborators/"
                + urllib.parse.quote(user["login"], safe="")
                + "/permission",
                token,
                1024 * 1024,
            )
        )
        if permission.get("permission") not in {"write", "admin"}:
            raise ValueError("Repository write access is required to manage work")
    branch = value.get("ref", "main")
    tickets = GitHubTickets(repository, branch, token, download)
    actor = str(user["id"])
    directory = Path(
        os.environ.get("FORGE_DATA_DIR", str(Path.home() / ".forge-cloud"))
    )
    key = hashlib.sha256((repository.lower() + "\0" + branch).encode()).hexdigest()
    store = WorkStore(
        directory / ("work-" + key), legacy=directory / ("work-" + key + ".sqlite")
    )
    tickets.cache = Records(store.path / "ticket-blobs")
    # Preserve prior server-side work before switching the ticket source. The
    # operator first copies existing ticket files to the selected Git branch.
    old_key = hashlib.sha256(repository.lower().encode()).hexdigest()
    old_path = directory / ("work-" + old_key)
    old_db = directory / ("work-" + old_key + ".sqlite")
    if old_path.exists() or old_db.exists():
        old = WorkStore(old_path, legacy=old_db)
        marker = old_path / "github-ticket-migration.json"
        with locked(old_path):
            if not marker.exists():
                previous = old.tickets.all()
                if any(tickets.get(item["id"]) != item for item in previous):
                    raise ValueError(
                        "Copy existing cloud ticket files to the selected GitHub branch "
                        "before migration"
                    )
                sessions = old.launches.all()
                if any(item["state"] in {"queued", "running"} for item in sessions):
                    raise ValueError(
                        "Finish cloud agent sessions before migrating ticket storage"
                    )
                with locked(store.path):
                    for item in sessions:
                        store.launches.preserve(item["id"], item)
                    for item in old.requests.all():
                        store.requests.preserve(item["id"], item)
                    for item in old.proofs.all():
                        store.proofs.preserve(item["id"], item)
                    for item in old.connectors.all():
                        store.connectors.preserve(
                            hashlib.sha256(item["id"].encode()).hexdigest(), item
                        )
                    write(marker, {"branch": branch, "version": 1})
    store.tickets = tickets  # type: ignore[assignment]
    if action == "github":
        number = value.get("number")
        if not isinstance(number, int) or number < 1:
            raise ValueError("Choose a pull request number")
        base = "https://api.github.com/repos/" + repository
        pull = json.loads(
            download(base + "/pulls/" + str(number), token, 2 * 1024 * 1024)
        )
        sha = pull["head"]["sha"]
        checks = json.loads(
            download(
                base + "/commits/" + sha + "/check-runs?per_page=100",
                token,
                4 * 1024 * 1024,
            )
        )
        statuses = json.loads(
            download(base + "/commits/" + sha + "/status", token, 2 * 1024 * 1024)
        )
        return {
            "url": pull["html_url"],
            "state": pull["state"],
            "merged": pull["merged"],
            "head": sha,
            "checks": [
                {
                    "name": c["name"],
                    "status": c["status"],
                    "conclusion": c["conclusion"],
                    "url": c["html_url"],
                }
                for c in checks["check_runs"]
            ],
            "checks_truncated": checks["total_count"] > len(checks["check_runs"]),
            "status": statuses["state"],
        }
    return dispatch(store, value, actor)


if __name__ == "__main__":
    try:
        value = json.loads(sys.stdin.buffer.read(131073))
        print(json.dumps(handle(value)))
    except (OSError, ValueError, KeyError, TypeError) as exc:
        if str(exc) in {
            "Copy existing cloud ticket files to the selected GitHub branch before migration",
            "Finish cloud agent sessions before migrating ticket storage",
        }:
            print(json.dumps({"error": str(exc)}))
            sys.exit(1)
        print(
            json.dumps(
                {
                    "error": (
                        "Work request failed. Check GitHub permissions, ticket fields "
                        "and revision; refresh before retrying."
                    )
                }
            )
        )
        sys.exit(1)
