"""Ticket files on a GitHub branch, with GitHub's blob-SHA compare-and-swap."""

import base64
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from typing import Any

from forge_cli.file_records import Records, identity
from forge_cli.work import validate_ticket
from model import NoRedirect


# @forge:code
# id: store_branch_tickets
# name: Store Branch Tickets
# description: Read ticket files at an immutable GitHub branch head and save
#   with blob-based conflict detection.
# component: component:cloud_model_reader
# @forge:end
class GitHubTickets:
    """Read committed ticket files and create one branch commit per saved ticket."""

    def __init__(self, repository: str, branch: str, token: str, download: Callable[..., bytes]):
        if (
            not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9/_.-]{0,254}", branch)
            or ".." in branch
            or "//" in branch
            or branch.endswith("/")
        ):
            raise ValueError("Invalid ticket branch")
        self.base = "https://api.github.com/repos/" + repository
        self.branch = branch
        self.token = token
        self.download = download
        self.seen: dict[str, str | None] = {}
        self.cache: Records | None = None

    def _tree(self) -> list[dict[str, Any]]:
        head = json.loads(
            self.download(
                self.base + "/branches/" + urllib.parse.quote(self.branch, safe=""),
                self.token,
                2 * 1024 * 1024,
            )
        )
        sha = head.get("commit", {}).get("sha", "")
        if not re.fullmatch(r"[a-f0-9]{40,64}", sha):
            raise ValueError("Invalid branch head")
        # Walk only the two relevant directories at one immutable head, avoiding
        # a recursive download of an entire repository for every dashboard refresh.
        for name in (".forge", "tickets"):
            tree = self._read_tree(sha)
            entry = next((item for item in tree if item["path"] == name), None)
            if entry is None:
                return []
            if entry.get("type") != "tree" or not re.fullmatch(
                r"[a-f0-9]{40,64}", entry.get("sha", "")
            ):
                raise ValueError("Invalid ticket directory in branch")
            sha = entry["sha"]
        result = []
        for item in self._read_tree(sha):
            match = re.fullmatch(r"([A-Za-z0-9_-]{1,160})\.json", item["path"])
            if match:
                if item.get("type") != "blob" or item.get("mode") not in {
                    "100644",
                    "100755",
                }:
                    raise ValueError("Invalid ticket file in branch")
                result.append({"id": match.group(1), "sha": item["sha"]})
        return result

    def _read_tree(self, sha: str) -> list[dict[str, Any]]:
        tree = json.loads(
            self.download(self.base + "/git/trees/" + sha, self.token, 16 * 1024 * 1024)
        )
        if tree.get("truncated"):
            raise ValueError("Repository tree truncated; cannot safely list tickets")
        return tree["tree"]

    def _blob(self, item: dict[str, Any]) -> dict[str, Any]:
        sha = item["sha"]
        if not re.fullmatch(r"[a-f0-9]{40,64}", sha):
            raise ValueError("Invalid ticket blob")
        ticket = self.cache.get(sha) if self.cache else None
        cached = ticket is not None
        if ticket is None:
            blob = json.loads(
                self.download(self.base + "/git/blobs/" + sha, self.token, 2 * 1024 * 1024)
            )
            if blob.get("encoding") != "base64":
                raise ValueError("Invalid ticket encoding")
            ticket = json.loads(base64.b64decode(blob["content"], validate=False))
        validate_ticket(ticket)
        if ticket["id"] != item["id"]:
            raise ValueError("Ticket filename must match its id")
        if self.cache and not cached:
            self.cache.put(sha, ticket)
        self.seen[item["id"]] = sha
        return ticket

    def get(self, key: str) -> dict[str, Any] | None:
        """Read the requested branch head and retain its SHA for an atomic save."""
        identity(key)
        item = next((item for item in self._tree() if item["id"] == key), None)
        self.seen[key] = item["sha"] if item else None
        return self._blob(item) if item else None

    def all(self) -> list[dict[str, Any]]:
        """Read files from one immutable tree snapshot."""
        return [self._blob(item) for item in self._tree()]

    def put(self, key: str, value: Any) -> None:
        """Save using the previously read blob SHA; GitHub rejects concurrent changes."""
        identity(key)
        if key not in self.seen:
            raise ValueError("Read the ticket before saving")
        payload = {
            "message": "Update Forge ticket " + key,
            "branch": self.branch,
            "content": base64.b64encode(
                (json.dumps(value, indent=2, sort_keys=True) + "\n").encode()
            ).decode(),
        }
        if self.seen[key] is not None:
            payload["sha"] = self.seen[key]
        request = urllib.request.Request(
            self.base + "/contents/.forge/tickets/" + key + ".json",
            method="PUT",
            data=json.dumps(payload).encode(),
            headers={
                "Authorization": "Bearer " + self.token,
                "Accept": "application/vnd.github+json",
                "Content-Type": "application/json",
                "User-Agent": "Forge-Dashboard",
            },
        )
        try:
            with urllib.request.build_opener(NoRedirect()).open(request, timeout=20) as response:
                response.read(2 * 1024 * 1024)
        except (urllib.error.HTTPError, urllib.error.URLError):
            raise ValueError("Ticket save failed or changed on GitHub; refresh and retry") from None
