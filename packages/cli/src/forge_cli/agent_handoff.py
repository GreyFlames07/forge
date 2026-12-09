"""Small existing-CLI handoff; no agent loop, provider credentials or remote shell."""

import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Callable

from .agent_context import candidate_context, load_packet, require_dispatch
from .checkout import checkout_guard
from .common import CliError, safe
from .project import resources
from .views import context
from .work import local_store

MAX_SESSION_SECONDS = 1800
MAX_SESSION_BYTES = 32 * 1024 * 1024
_consumers: dict[Path, threading.Thread] = {}
_consumer_lock = threading.Lock()


class AgentCancelled(CliError):
    """An operator requested cancellation of this exact owned session."""


def native_command(agent: str) -> list[str]:
    """Select only a supported installed coding CLI, preserving native permissions."""
    if agent not in {"codex", "claude"}:
        raise ValueError("Choose Codex or Claude")
    executable = shutil.which(agent)
    if executable is None:
        raise ValueError("Selected coding-agent CLI is not installed")
    return (
        [executable, "exec", "--json", "-"]
        if agent == "codex"
        else [executable, "-p", "--output-format", "stream-json", "--verbose"]
    )


def invoke_native(
    root: Path,
    agent: str,
    prompt: str,
    directory: Path,
    timeout: int,
    heartbeat: Callable[[], Any],
) -> None:
    """Protect the shared checkout while a native agent owns an isolated candidate."""
    with checkout_guard(root, blocking=True) as lock_fd:
        _invoke_native(root, agent, prompt, directory, timeout, heartbeat, lock_fd)


def _invoke_native(
    root: Path,
    agent: str,
    prompt: str,
    directory: Path,
    timeout: int,
    heartbeat: Callable[[], Any],
    lock_fd: int,
) -> None:
    """Supervise a bounded native CLI and retain its private prompt and raw output."""
    from .execution import stop

    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    prompt_path = directory / "prompt.md"
    prompt_path.write_text(prompt)
    prompt_path.chmod(0o600)
    # Native login stays in its credential store. Do not forward ambient provider
    # tokens to an unattended agent. Approved project scripts own credential access.
    allowed = {
        "PATH",
        "HOME",
        "TMPDIR",
        "LANG",
        "LC_ALL",
        "TERM",
        "SHELL",
        "CODEX_HOME",
        "XDG_CONFIG_HOME",
        "XDG_CACHE_HOME",
    }
    env = {key: value for key, value in os.environ.items() if key in allowed}
    env["FORGE_PYTHON"] = sys.executable
    with prompt_path.open("rb") as input_stream, (directory / "session.jsonl").open("wb") as log:
        os.chmod(directory / "session.jsonl", 0o600)
        child = subprocess.Popen(
            native_command(agent),
            cwd=root,
            env=env,
            stdin=input_stream,
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
            pass_fds=(lock_fd,),
        )
        deadline = time.monotonic() + timeout
        try:
            while child.poll() is None:
                heartbeat()
                if (directory / "session.jsonl").stat().st_size > MAX_SESSION_BYTES:
                    raise CliError(
                        "Coding agent exceeded its output limit; retained log needs review"
                    )
                if time.monotonic() >= deadline:
                    raise CliError(
                        "Coding agent exceeded its configured deadline; changes retained"
                    )
                time.sleep(0.2)
            if child.returncode:
                raise ValueError("Coding agent failed; inspect its private native session")
        finally:
            if child.poll() is None:
                stop(child)


def run_agent(root: Path, launch: dict[str, Any], report: Callable[[str, str], Any]) -> None:
    """Run the user's installed CLI and retain native session output locally."""
    try:
        with checkout_guard(root) as lock_fd:
            if os.environ.get("FORGE_CLOUD_WORKER_ID"):
                candidate = safe(root, ".forge/local/agent-worktrees/" + launch["id"])
                branch = "forge/work-" + launch["id"]
                candidate.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                try:
                    subprocess.run(
                        [
                            "git",
                            "-C",
                            str(root),
                            "worktree",
                            "add",
                            "-b",
                            branch,
                            str(candidate),
                            "HEAD",
                        ],
                        check=True,
                        capture_output=True,
                        timeout=60,
                    )
                    store = local_store(candidate)
                    row = next(
                        (
                            r
                            for r in store.listing()["tickets"]
                            if r["ticket"]["id"] == launch["ticket_data"]["id"]
                        ),
                        None,
                    )
                    store.save(launch["ticket_data"], row["revision"] if row else 0)
                except (ValueError, OSError, subprocess.SubprocessError):
                    report(
                        "failed",
                        "Could not create the isolated task worktree; existing work is retained",
                    )
                    return

                def task_report(state: str, detail: str) -> Any:
                    return report(state, detail + "; task branch " + branch)

                _run_agent(candidate, launch, task_report, lock_fd, owner=root)
            else:
                _run_agent(root, launch, report, lock_fd)
    except BlockingIOError:
        report("failed", "Another coding agent already owns this checkout")


def _run_agent(
    root: Path,
    launch: dict[str, Any],
    report: Callable[[str, str], Any],
    lock_fd: int,
    owner: Path | None = None,
) -> None:
    """Keep the checkout lock open in both supervisor and native agent process."""
    ticket = launch["ticket_data"]
    store = local_store(owner or root)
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
    directory = safe(owner or root, ".forge/local/agent-sessions/" + launch["id"])
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    process = None
    try:
        flows = [
            flow for check in ticket["verification"].values() for flow in check.get("flows", [])
        ]
        scoped, _ = context(
            root,
            ticket["model_refs"],
            ticket["description"],
            "build",
            "json",
            required_flows=flows,
            origin="ticket",
        )
        packet = load_packet(scoped)
        require_dispatch(packet, directory / "context.json")
        skill = Path(__file__).resolve().parents[4] / "skills/forge-ticket/SKILL.md"
        if not skill.exists():
            skill = resources() / "skills/forge-ticket/SKILL.md"
        prompt = skill.read_text() + "\n\nTicket data:\n" + json.dumps(ticket) + "\n\n" + scoped
        (directory / "prompt.md").write_text(prompt)
        (directory / "prompt.md").chmod(0o600)

        def heartbeat() -> None:
            row = store.launches.get(launch["id"])
            if row and row.get("cancel_requested"):
                raise AgentCancelled("Cancelled by operator; task changes and logs retained")
            report("running", "Agent running; native output is stored locally")

        _invoke_native(
            root, launch["agent"], prompt, directory, MAX_SESSION_SECONDS, heartbeat, lock_fd
        )
        detail = "Agent exited; review its changes and verification evidence"
        final_context = candidate_context(
            root, ticket["model_refs"], flows, "ticket", directory / "candidate-context.json"
        )
        if final_context["blockers"]:
            detail += (
                f"; {len(final_context['blockers'])} unresolved context obligations; "
                "acceptance remains blocked"
            )
        report("completed", detail)
    except AgentCancelled as exc:
        report("cancelled", str(exc))
    except CliError as exc:
        report("failed", str(exc))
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
    """Start one consumer per project; queued requests survive a dashboard restart."""
    if os.environ.get("FORGE_CLOUD_WORKER_ID"):
        # The root-owned executor consumes cloud jobs across its UID/filesystem boundary.
        return
    with _consumer_lock:
        if root in _consumers and _consumers[root].is_alive():
            return
        store = local_store(root)

        def consume() -> None:
            while item := store.claim("local", "local"):
                run_agent(
                    root,
                    item,
                    lambda state, detail: store.report(item["id"], "local", "local", state, detail),
                )

        thread = threading.Thread(target=consume, daemon=True)
        _consumers[root] = thread
        thread.start()


# @forge:code
# id: connect_ticket_agent
# name: Connect Ticket Agent
# description: Hand repository tickets to native coding CLIs under a shared checkout lease;
#   cloud sessions retain separate task branches/worktrees and logs on the worker.
# component: component:project_work
# @forge:end
