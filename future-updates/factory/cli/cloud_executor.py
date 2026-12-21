"""Root-owned task supervisor with a separate unprivileged execution identity."""

import hashlib
import json
import os
import re
import resource
import shutil
import signal
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from .agent_context import load_packet, require_dispatch
from .agent_handoff import MAX_SESSION_BYTES, MAX_SESSION_SECONDS
from .checkout import checkout_guard
from .common import CliError, safe
from .execution import stop
from .file_records import read, write
from .project import resources
from .work import local_store, validate_ticket

DATA = Path("/var/lib/forge")
JAIL = DATA / "executor"
PROJECT = DATA / "work/project"
AGENT_UID = 1001
STOPPING = False


@contextmanager
def coordinator() -> Iterator[None]:
    """Access coordinator records with their owner's effective identity, never as root."""
    os.setegid(1000)
    os.seteuid(1000)
    try:
        yield
    finally:
        os.seteuid(0)
        os.setegid(0)


def _finish_refresh(plan: dict[str, Any], journal: Path) -> None:
    """Finish only a root-recorded runtime swap, preserving every writable task directory."""
    names = (plan.get("stage", ""), plan.get("previous", ""))
    if not all(re.fullmatch(r"executor-(?:stage|previous)-[a-f0-9]{32}", n) for n in names):
        raise CliError("Invalid executor refresh journal")
    stage, previous = (DATA / n for n in names)
    if any(p.is_symlink() for p in (stage, previous, JAIL)):
        raise CliError("Executor runtime directories cannot be symlinks")
    protected = ("work", "home", "tmp", "coding-login-source.json")
    if not plan.get("ready"):
        # Before ready is durably recorded, the staging tree contains only image assets.
        if stage.exists():
            if any((stage / n).exists() for n in ("work", "home")):
                raise CliError("Unexpected task data in an incomplete runtime stage")
            shutil.rmtree(stage)
        journal.unlink()
        return
    committed = (JAIL / ".runtime-id").is_file() and (
        JAIL / ".runtime-id"
    ).read_text().strip() == plan["runtime"]
    if not committed:
        if JAIL.exists():
            if previous.exists():
                raise CliError("Ambiguous executor runtime swap; inspect retained directories")
            JAIL.rename(previous)
        if previous.exists():
            for name in protected:
                source, destination = previous / name, stage / name
                if source.is_symlink():
                    raise CliError("Writable executor directories cannot be symlinks")
                if source.exists():
                    if name == "tmp" and destination.exists():
                        # The image tmp is empty; retained task temp files are never erased.
                        destination.rmdir()
                    if destination.exists():
                        raise CliError(
                            "Conflicting retained executor data; inspect before resuming"
                        )
                    source.rename(destination)
        stage.rename(JAIL)
    if previous.exists():
        if any((previous / name).exists() for name in protected):
            raise CliError("Retained task data prevents old runtime cleanup")
        shutil.rmtree(previous)  # Only immutable image assets remain after the directory transfers.
    journal.unlink()


# @forge:code
# id: refresh_isolated_runtime
# name: Refresh Isolated Runtime
# description: Refresh the task storage layout identity under a recoverable filesystem journal
#   while preserving task source and native credentials; executables run from the immutable image.
# component: component:cli_cloud_launcher
# symbol: refresh_runtime
# @forge:end
def refresh_runtime(source: Path) -> None:
    """Recover interrupted swaps before refreshing code; task data never comes from an image."""
    import uuid

    desired = (source / ".runtime-id").read_text().strip()
    if not re.fullmatch(r"[a-f0-9]{64}", desired):
        raise CliError("Worker image has no valid task runtime identity")
    journal = DATA / "executor-refresh.json"
    if journal.exists():
        _finish_refresh(read(journal), journal)
    current = JAIL / ".runtime-id"
    if current.is_file() and current.read_text().strip() == desired:
        return
    plan: dict[str, Any] = {
        "stage": "executor-stage-" + uuid.uuid4().hex,
        "previous": "executor-previous-" + uuid.uuid4().hex,
        "runtime": desired,
        "ready": False,
    }
    write(journal, plan)
    shutil.copytree(source, DATA / plan["stage"], symlinks=True)
    plan["ready"] = True
    write(journal, plan)
    _finish_refresh(plan, journal)


def initialize() -> None:
    """Initialize the root-owned execution boundary before accepting any task."""
    if os.geteuid() != 0 or JAIL.is_symlink():
        raise CliError("Task supervisor requires its root-owned worker jail")
    if JAIL.exists() and (JAIL.stat().st_uid != 0 or JAIL.stat().st_mode & 0o022):
        raise CliError("Task jail ownership or permissions are unsafe")
    subprocess.run(["pkill", "-KILL", "-u", str(AGENT_UID)], check=False, capture_output=True)
    refresh_runtime(Path("/opt/forge/task-root"))
    for name in ("work", "home"):
        path = JAIL / name
        if path.is_symlink():
            raise CliError("Task jail directories cannot be symlinks")
        path.mkdir(exist_ok=True)
        path.chmod(0o711)


def command(candidate: Path, arguments: list[str]) -> list[str]:
    """Select only a retained task directory before dropping all task privileges."""
    candidate.relative_to(JAIL / "work")
    return [
        sys.executable,
        "-I",
        "-m",
        "forge_cli.cloud_executor",
        "child",
        str(candidate),
        *arguments,
    ]


def child(arguments: list[str]) -> None:
    """Drop identities and escalation; coordinator data remains private under filesystem DAC."""
    import ctypes

    if os.geteuid() != 0 or len(arguments) < 2:
        raise CliError("Invalid task child invocation")
    cwd, *argv = arguments
    if not cwd.startswith(str(JAIL / "work") + "/") or ".." in Path(cwd).parts:
        raise CliError("Invalid task working directory")
    os.chdir(cwd)
    os.setgroups([])
    os.setgid(AGENT_UID)
    os.setuid(AGENT_UID)
    if ctypes.CDLL(None, use_errno=True).prctl(38, 1, 0, 0, 0) != 0:  # PR_SET_NO_NEW_PRIVS
        raise CliError("Could not disable task privilege escalation")
    resource.setrlimit(resource.RLIMIT_NOFILE, (1024, 1024))
    resource.setrlimit(resource.RLIMIT_NPROC, (256, 256))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024 * 1024, 1024 * 1024 * 1024))
    env = {
        "PATH": "/usr/local/bin:/usr/bin:/bin",
        "HOME": str(JAIL / "home/agent"),
        "CODEX_HOME": str(JAIL / "home/agent/.codex"),
        "LANG": "C.UTF-8",
        "FORGE_PYTHON": "/usr/local/bin/python",
        "FORGE_TASK_ROOT": cwd,
    }
    os.execvpe(argv[0], argv, env)


def native(arguments: list[str], cwd: Path | None = None) -> str:
    """Run coordinator Git/provider commands with only coordinator permissions."""
    env = {**os.environ, "HOME": str(DATA / "home")}
    if arguments[0] == "gh":
        from .github_app import configuration, token

        with coordinator():
            if configuration(PROJECT):
                env["GH_TOKEN"] = token(PROJECT)
    result = subprocess.run(
        ["runuser", "-u", "forge", "--", *arguments],
        cwd=cwd,
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    if result.returncode:
        raise CliError("Coordinator operation failed; inspect retained session and native access")
    return result.stdout.strip()


def prepare(launch: dict[str, Any], session: Path) -> Path:
    """Clone the trusted baseline without shared Git metadata, then transfer task ownership."""
    ticket = launch["ticket_data"]
    validate_ticket(ticket)
    if native(["git", "status", "--porcelain"], PROJECT):
        raise CliError("Reconcile uncommitted worker source before starting a task")
    if (
        native(["git", "rev-parse", "--abbrev-ref", "HEAD"], PROJECT)
        != ticket["delivery"]["base_branch"]
    ):
        raise CliError("Ticket base branch must match the worker's current tracking checkout")
    # This UID belongs exclusively to task execution. Reap descendants which created
    # their own process groups before granting another task access to the shared jail.
    subprocess.run(["pkill", "-KILL", "-u", str(AGENT_UID)], check=False, capture_output=True)
    candidate = JAIL / "work" / launch["id"]
    if candidate.exists() or candidate.is_symlink():
        raise CliError("Task already has retained source; it will not be replayed")
    candidate.mkdir(mode=0o700)
    os.chown(candidate, 1000, 1000)
    native(
        [
            "git",
            "-c",
            "core.hooksPath=/dev/null",
            "clone",
            "--no-local",
            "--no-checkout",
            str(PROJECT),
            str(candidate),
        ]
    )
    branch = ticket["delivery"].get("working_branch") or "codex/work-" + launch["id"]
    if not branch.startswith("codex/"):
        raise CliError("Cloud task branches must use the codex/ feature prefix")
    native(["git", "check-ref-format", "--branch", branch])
    revision = native(["git", "rev-parse", "HEAD"], PROJECT)
    native(["git", "-c", "core.hooksPath=/dev/null", "checkout", "-b", branch, revision], candidate)
    native(["git", "config", "user.name", "Forge worker"], candidate)
    native(["git", "config", "user.email", "forge-worker@localhost"], candidate)
    native(["git", "remote", "remove", "origin"], candidate)
    # Only the coding provider's native login is available inside the task. No GitHub home,
    # SSH identity, coordinator control socket, deployment credentials or Docker socket exists.
    home = JAIL / "home/agent"
    home.mkdir(exist_ok=True, mode=0o700)
    os.chown(home, AGENT_UID, AGENT_UID)
    authdir = home / ".codex"
    if authdir.is_symlink():
        raise CliError("Task Codex directory cannot be a symlink")
    source = DATA / "home/.codex/auth.json"
    if source.is_symlink() or not source.is_file() or source.stat().st_size > 65536:
        raise CliError("Sign in to Codex on this worker before starting a ticket")
    fingerprint = hashlib.sha256(source.read_bytes()).hexdigest()
    provenance = JAIL / "coding-login-source.json"
    previous = json.loads(provenance.read_text()) if provenance.exists() else {}
    if not authdir.exists() or previous.get("digest") != fingerprint:
        if authdir.exists():
            authdir.rename(home / ("codex-retained-" + launch["id"]))
        authdir.mkdir(mode=0o700)
        shutil.copyfile(source, authdir / "auth.json")
        os.chmod(authdir / "auth.json", 0o600)
        for path in [authdir, authdir / "auth.json"]:
            os.chown(path, AGENT_UID, AGENT_UID)
        write(provenance, {"digest": fingerprint})
    elif (authdir / "auth.json").is_symlink():
        raise CliError("Task coding credentials cannot use a symlink")
    # Preserve native refresh-token rotation in the task's dedicated home between runs.
    scoped = native(
        [
            sys.executable,
            "-I",
            "-m",
            "forge_cli",
            "--project",
            str(candidate),
            "agent",
            "context",
            "--mode",
            "build",
            "--format",
            "json",
            *[arg for ref in ticket["model_refs"] for arg in ("--scope", ref)],
        ],
        cwd=PROJECT,
    )
    with coordinator():
        require_dispatch(load_packet(scoped), session / "context.json")
        skill = resources() / "skills/forge-ticket/SKILL.md"
        if not skill.exists():
            skill = Path(__file__).resolve().parents[4] / "skills/forge-ticket/SKILL.md"
        task_scoped = scoped
        prompt = (
            skill.read_text() + "\n\nTicket data:\n" + json.dumps(ticket) + "\n\n" + task_scoped
        )
        prompt += (
            "\n\nThis is an isolated worker task. "
            "GitHub credentials are intentionally unavailable. "
            "Prepare code, tests and a commit here. The coordinator publishes the candidate "
            "and opens a draft PR only when the ticket delivery permission authorizes it. "
            "Do not claim a PR or deployed test unless observed.\n"
        )
        write(
            session / "candidate.json",
            {
                "branch": branch,
                "baseline": revision,
                "path": str(candidate),
                "boundary": "uid1001-private-coordinator",
            },
        )
        (session / "prompt.md").write_text(prompt)
        store = local_store(candidate)
        store.save(ticket, 0)
        owner = local_store(PROJECT)
        current = next(r for r in owner.listing()["tickets"] if r["ticket"]["id"] == ticket["id"])
        current["ticket"]["delivery"]["working_branch"] = branch
        owner.save(current["ticket"], current["revision"])
    for path in [candidate, *candidate.rglob("*")]:
        os.chown(path, AGENT_UID, AGENT_UID, follow_symlinks=False)
    return candidate


# @forge:code
# id: supervise_isolated_ticket
# name: Supervise Isolated Ticket
# description: Claim durable cloud jobs, clone source into a root-owned jail and run native Codex
#   as a separate UID without coordinator credentials or API access; retain bounded evidence.
# component: component:cli_cloud_launcher
# symbol: execute
# @forge:end
def execute(launch: dict[str, Any]) -> None:
    """Run one bounded task; terminal state never implies acceptance or publication success."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", str(launch.get("id", ""))):
        raise CliError("Invalid task identity")
    with coordinator():
        store = local_store(PROJECT)
        session = safe(PROJECT, ".forge/local/agent-sessions/" + launch["id"])
        session.mkdir(parents=True, exist_ok=True, mode=0o700)

    def report(state: str, detail: str) -> None:
        with coordinator():
            store.report(launch["id"], "local", "local", state, detail)

    process = None
    try:
        if launch["agent"] != "codex":
            raise CliError("The isolated cloud executor currently supports Codex only")
        candidate = prepare(launch, session)
        logpath = session / "session.jsonl"
        with coordinator():
            log = logpath.open("wb")
            prompt = (session / "prompt.md").open("rb")
        with log, prompt:
            process = subprocess.Popen(
                command(
                    candidate, ["codex", "exec", "--json", "--sandbox", "danger-full-access", "-"]
                ),
                stdin=prompt,
                stdout=log,
                stderr=subprocess.STDOUT,
                start_new_session=True,
            )
            deadline = time.monotonic() + MAX_SESSION_SECONDS
            while process.poll() is None:
                if STOPPING:
                    raise CliError("Worker stopped during task; candidate retained without replay")
                with coordinator():
                    row = store.launches.get(launch["id"])
                if row.get("cancel_requested"):
                    stop(process)
                    report("cancelled", "Cancelled; isolated source and logs retained")
                    return
                if time.monotonic() >= deadline or logpath.stat().st_size > MAX_SESSION_BYTES:
                    raise CliError("Task exceeded its time/output limit; source and logs retained")
                report(
                    "running", "Codex running in isolated task; coordinator credentials unavailable"
                )
                time.sleep(1)
        if process.returncode:
            raise CliError("Isolated Codex exited with a failure; inspect session output")
        if launch["ticket_data"]["delivery"].get("open_pull_request"):
            from .cloud_publish import publish

            publish(candidate, session, launch, native, command, coordinator)
        report("completed", "Agent exited; candidate, PR and acceptance evidence need review")
    except (ValueError, OSError, KeyError, subprocess.SubprocessError) as error:
        report(
            "failed",
            str(error)
            if isinstance(error, CliError)
            else "Task failed; isolated source and private session retained for inspection",
        )
    finally:
        if process:
            stop(process)
        subprocess.run(["pkill", "-KILL", "-u", str(AGENT_UID)], check=False, capture_output=True)


def main() -> None:
    """Supervise one active task and recover orphaned claims without automatic replay."""
    if sys.argv[1:2] == ["child"]:
        child(sys.argv[2:])
        return

    def shutdown(_signal: int, _frame: Any) -> None:
        global STOPPING
        STOPPING = True

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    # The shared lease remains inherited by native children on the old path. An abandoned
    # claim is failed only after exclusive ownership is available; it is never replayed.
    with checkout_guard(PROJECT, blocking=True):
        initialize()
        with coordinator():
            store = local_store(PROJECT)
            for row in store.launches.all():
                if (row["actor"], row["connector"], row["state"]) == ("local", "local", "running"):
                    store.report(
                        row["id"],
                        "local",
                        "local",
                        "failed",
                        "Executor restarted; inspect retained candidate before retrying",
                    )
    ready = DATA / "executor-ready.json"
    write(
        ready,
        {
            "boot_id": os.environ.get("FORGE_BOOT_ID"),
            "runtime": (JAIL / ".runtime-id").read_text().strip(),
        },
    )
    ready.chmod(0o644)
    while not STOPPING:
        if (DATA / "maintenance.json").exists():
            time.sleep(0.5)
            continue
        with coordinator():
            queued = any(
                (row["actor"], row["connector"], row["state"]) == ("local", "local", "queued")
                for row in local_store(PROJECT).launches.all()
            )
        if not queued:
            time.sleep(0.5)
            continue
        with checkout_guard(PROJECT, blocking=True):
            with coordinator():
                launch = (
                    None
                    if (DATA / "maintenance.json").exists()
                    else local_store(PROJECT).claim("local", "local")
                )
            if launch:
                execute(launch)
        time.sleep(0.5)


if __name__ == "__main__":
    main()
