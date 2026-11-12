"""Small existing-CLI handoff; no agent loop, provider credentials or remote shell."""

import fcntl
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .common import safe
from .project import resources
from .views import context
from .work import local_store


def run_agent(root: Path, launch: dict[str, Any], report: Callable[[str, str], Any]) -> None:
    """Run the user's installed CLI and retain native session output locally."""
    lock_path = safe(root, ".forge/local/agent-checkout.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with lock_path.open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            report("failed", "Another coding agent already owns this checkout")
            return
        _run_agent(root, launch, report, lock.fileno())


def _run_agent(
    root: Path, launch: dict[str, Any], report: Callable[[str, str], Any], lock_fd: int
) -> None:
    """Keep the checkout lock open in both supervisor and native agent process."""
    ticket = launch["ticket_data"]
    store = local_store(root)
    existing = next(
        (row for row in store.listing()["tickets"] if row["ticket"]["id"] == ticket["id"]), None
    )
    if existing and existing["ticket"] != ticket:
        report("failed", "Local ticket changed since launch; reconcile before retrying")
        return
    store.save(ticket, existing["revision"] if existing else 0)
    executable = shutil.which(launch["agent"])
    if executable is None:
        report("failed", "Selected coding-agent CLI is not installed")
        return
    directory = safe(root, ".forge/local/agent-sessions/" + launch["id"])
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    process = None
    try:
        scoped, invalid = context(
            root, ticket["model_refs"], ticket["description"], "build", "markdown"
        )
        skill = Path(__file__).resolve().parents[4] / "skills/forge-ticket/SKILL.md"
        if not skill.exists():
            skill = resources() / "skills/forge-ticket/SKILL.md"
        prompt = skill.read_text() + "\n\nTicket data:\n" + json.dumps(ticket) + "\n\n" + scoped
        if invalid:
            prompt += (
                "\nThe model has validation findings. "
                "Address relevant findings and disclose unresolved ones.\n"
            )
        (directory / "prompt.md").write_text(prompt)
        (directory / "prompt.md").chmod(0o600)
        args = (
            [executable, "exec", "--json", "-"]
            if launch["agent"] == "codex"
            else [executable, "-p", "--output-format", "stream-json", "--verbose"]
        )
        with (directory / "session.jsonl").open("wb") as log:
            (directory / "session.jsonl").chmod(0o600)
            process = subprocess.Popen(
                args,
                cwd=root,
                env={**os.environ, "FORGE_PYTHON": sys.executable},
                stdin=subprocess.PIPE,
                stdout=log,
                stderr=subprocess.STDOUT,
                pass_fds=(lock_fd,),
            )
            assert process.stdin is not None
            process.stdin.write(prompt.encode())
            process.stdin.close()
            while process.poll() is None:
                report("running", "Agent running; native output is stored locally")
                time.sleep(5)
        detail = (
            "Agent exited; review its changes and verification evidence"
            if process.returncode == 0
            else f"Agent exited with status {process.returncode}; inspect its local session log"
        )
        report("completed" if process.returncode == 0 else "failed", detail)
    except (OSError, ValueError, subprocess.SubprocessError):
        if process and process.poll() is None:
            process.terminate()
            process.wait(timeout=10)
        report(
            "failed",
            "Agent could not complete; check model references, CLI authentication and permissions",
        )
    finally:
        for path in directory.iterdir():
            if path.is_file():
                path.chmod(0o600)


def start_local(root: Path) -> None:
    """Consume one explicit local request in a background supervisor thread."""
    store = local_store(root)
    launch = store.claim("local", "local")
    if not launch:
        return

    def consume(first: dict[str, Any]) -> None:
        current: dict[str, Any] | None = first
        while current:
            item = current
            run_agent(
                root,
                item,
                lambda state, detail: store.report(item["id"], "local", "local", state, detail),
            )
            current = store.claim("local", "local")

    threading.Thread(target=consume, args=(launch,), daemon=True).start()


# @forge:code
# id: connect_ticket_agent
# name: Connect Ticket Agent
# description: Hand authenticated repository tickets to an existing local coding CLI.
# component: component:project_work
# @forge:end
