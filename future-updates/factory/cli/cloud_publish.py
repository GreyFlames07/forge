"""Publish an explicitly authorized isolated candidate using coordinator-only GitHub access."""

import json
import subprocess
from pathlib import Path
from typing import Any, Callable

from .common import CliError
from .file_records import write
from .github_auth import origin
from .work import WorkStore, local_store, ticket_digest


def _authorize(store: WorkStore, ticket: dict[str, Any], launch: dict[str, Any]) -> None:
    """Recheck saved intent before each irreversible publication handoff."""
    current = store.tickets.get(ticket["id"])
    row = store.launches.get(launch["id"])
    if (
        not current
        or not current["delivery"].get("open_pull_request")
        or ticket_digest(current) != ticket_digest(ticket)
        or not row
        or row.get("cancel_requested")
    ):
        raise CliError("Publication permission or ticket intent changed; inspect the candidate")
    if current["delivery"].get("pull_request"):
        raise CliError("Ticket already has a PR; reconcile it before another publication")


# @forge:code
# id: publish_cloud_ticket_candidate
# name: Publish Cloud Ticket Candidate
# description: Export committed task objects into fresh coordinator Git metadata, verify ancestry
#   and current authorization at each external handoff, then publish a feature branch and draft PR.
# component: component:cli_cloud_launcher
# symbol: publish
# @forge:end
def publish(
    candidate: Path,
    session: Path,
    launch: dict[str, Any],
    native: Callable[..., str],
    command: Callable[..., list[str]],
    coordinator: Callable[..., Any],
) -> None:
    """Publish once per durable intent; never push main or infer permission from agent text."""
    from .cloud_executor import PROJECT

    ticket = launch["ticket_data"]
    with coordinator():
        store = local_store(PROJECT)
        _authorize(store, ticket, launch)
        target = origin(PROJECT)
        if target is None:
            raise CliError("Draft PR publication currently requires a github.com repository")
        metadata = json.loads((session / "candidate.json").read_text())
        baseline, branch = metadata["baseline"], metadata["branch"]
        if not branch.startswith("codex/"):
            raise CliError("Publication requires a codex/ feature branch")
        intent = session / "publication.json"
        if intent.exists():
            raise CliError(
                "Publication already attempted; inspect native branch/PR before retrying"
            )
        write(intent, {"state": "preparing", "repository": target[1], "branch": branch})
    status = subprocess.run(
        command(candidate, ["git", "status", "--porcelain"]),
        capture_output=True,
        timeout=30,
        check=True,
    )
    if status.stdout.strip():
        raise CliError("Candidate has uncommitted changes; publication is blocked")
    with coordinator():
        bundle = (session / "candidate.bundle").open("wb")
    with bundle:
        subprocess.run(
            command(candidate, ["git", "bundle", "create", "-", "HEAD"]),
            stdout=bundle,
            stderr=subprocess.DEVNULL,
            timeout=120,
            check=True,
        )
    with coordinator():
        publication = session / "publication"
        publication.mkdir(mode=0o700)
    native(["git", "init", str(publication)])
    native(
        [
            "git",
            "-c",
            "core.hooksPath=/dev/null",
            "fetch",
            str(session / "candidate.bundle"),
            "HEAD",
        ],
        publication,
    )
    native(
        ["git", "-c", "core.hooksPath=/dev/null", "checkout", "-b", branch, "FETCH_HEAD"],
        publication,
    )
    native(["git", "merge-base", "--is-ancestor", baseline, "HEAD"], publication)
    head = native(["git", "rev-parse", "HEAD"], publication)
    if head == baseline:
        raise CliError("Candidate contains no new commit; no empty PR was opened")
    native(["git", "remote", "add", "origin", target[0]], publication)
    from .github_app import configure

    with coordinator():
        configure(publication)
    with coordinator():
        write(
            intent,
            {"state": "publishing", "repository": target[1], "branch": branch, "commit": head},
        )
    with coordinator():
        _authorize(store, ticket, launch)
    # No force push, user-controlled refspec, base mutation or automatic merge is available.
    native(
        ["git", "-c", "core.hooksPath=/dev/null", "push", "origin", f"HEAD:refs/heads/{branch}"],
        publication,
    )
    body = session / "pull-request.md"
    with coordinator():
        body.write_text(
            f"Resolves Forge Work ticket `{ticket['id']}`: {ticket['title']}.\n\n"
            f"The cloud agent prepared commit `{head}` in an isolated task.\n\n"
            "Review the diff and native test evidence before merging. Agent completion alone "
            "does not establish acceptance. Forge has not merged or deployed this candidate.\n"
        )
    with coordinator():
        _authorize(store, ticket, launch)
    pr = native(
        [
            "gh",
            "pr",
            "create",
            "--draft",
            "--repo",
            target[1],
            "--base",
            ticket["delivery"]["base_branch"],
            "--head",
            branch,
            "--title=" + ticket["title"],
            "--body-file",
            str(body),
        ],
        publication,
    )
    import re

    match = re.fullmatch(r"https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/pull/[0-9]+", pr)
    if not match:
        raise CliError(
            "GitHub did not return a PR identity; inspect native publication before retry"
        )
    with coordinator():
        write(
            intent,
            {
                "state": "published",
                "repository": target[1],
                "branch": branch,
                "commit": head,
                "pull_request": pr,
            },
        )
        store = local_store(PROJECT)
        current = next(r for r in store.listing()["tickets"] if r["ticket"]["id"] == ticket["id"])
        value = current["ticket"]
        # Delivery bookkeeping leaves acceptance intent and committed source unchanged.
        value["delivery"].update(working_branch=branch, pull_request=pr)
        store.save(value, current["revision"])
