"""Persistent container supervisor and authenticated, atomic project onboarding."""

import json
import os
import pwd
import re
import signal
import subprocess
import sys
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

from forge_model.project_settings import project_record
from forge_model.source import Repository

from .common import CliError, read_object, write_private
from .file_records import locked

DATA = Path("/var/lib/forge")
PROJECT = DATA / "work/project"


# @forge:code
# id: worker_executor_readiness
# name: Worker Executor Readiness
# description: Gate private worker readiness on this boot's completed task-runtime initialization,
#   so a client cannot mistake the HTTP listener alone for a usable execution worker.
# component: component:cli_cloud_launcher
# symbol: executor_ready
# @forge:end
def executor_ready() -> bool:
    """Keep private worker readiness false until this boot has prepared its task runtime."""
    if not os.environ.get("FORGE_DASHBOARD_SOCKET"):
        return True
    try:
        value = read_object(DATA / "executor-ready.json")
        return value.get("boot_id") == os.environ.get("FORGE_BOOT_ID") and bool(
            value.get("runtime")
        )
    except (ValueError, OSError):
        return False


def identity() -> dict[str, Any]:
    """Read the supervisor-owned identity, outside the agent-writable checkout."""
    return read_object(DATA / "identity.json")


def probe() -> dict[str, Any]:
    """Expose identity and whether onboarding finished without executing project code."""
    value = identity()
    if PROJECT.is_symlink():
        raise CliError("Worker project cannot be a symlink")
    seeded = (PROJECT / ".forge/settings.json").is_file()
    if seeded and project_record(Repository(PROJECT))["repository_id"] != value["repository_id"]:
        raise CliError("Worker checkout belongs to another repository")
    return {
        **value,
        "seeded": seeded,
        "capabilities": [
            "github_device_login",
            "codex_device_login",
            "private_dashboard_socket",
            "isolated_tasks",
        ],
    }


# @forge:code
# id: seed_cloud_worker_project
# name: Seed Cloud Worker Project
# description: Accept committed Git history over authenticated SSH into an empty owned volume,
#   validate repository/revision identity and publish atomically without replacing existing work.
# component: component:cli_cloud_launcher
# symbol: seed
# @forge:end
def seed(revision: str, origin: str = "", branch: str = "main") -> dict[str, Any]:
    """Import one bounded Git bundle, preserving an existing worker checkout."""
    if not re.fullmatch(r"[0-9a-f]{40,64}", revision):
        raise CliError("Invalid source revision")
    if branch.startswith("-"):
        raise CliError("Invalid tracking branch")
    subprocess.run(["git", "check-ref-format", "--branch", branch], check=True, capture_output=True)
    with locked(DATA / "work/seed-lock"):
        current = probe()
        if current["seeded"]:
            return current
        if PROJECT.exists():
            raise CliError("Worker has incomplete project data; inspect it before continuing")
        with tempfile.TemporaryDirectory(prefix="seed-", dir=DATA / "work") as temporary:
            directory = Path(temporary)
            bundle = directory / "source.bundle"
            size = 0
            with bundle.open("wb") as stream:
                while chunk := sys.stdin.buffer.read(1024 * 1024):
                    size += len(chunk)
                    if size > 512 * 1024 * 1024:
                        raise CliError("Project bundle exceeds 512 MiB")
                    stream.write(chunk)
            target = directory / "project"
            subprocess.run(
                ["git", "clone", "--no-hardlinks", str(bundle), str(target)],
                stdout=sys.stderr,
                stderr=sys.stderr,
                timeout=120,
                check=True,
            )
            subprocess.run(
                ["git", "-C", str(target), "checkout", "-B", branch, revision],
                stdout=sys.stderr,
                stderr=sys.stderr,
                timeout=30,
                check=True,
            )
            if project_record(Repository(target))["repository_id"] != current["repository_id"]:
                raise CliError("Source bundle belongs to another repository")
            for key, value in (
                ("user.name", "Forge worker"),
                ("user.email", "forge-worker@localhost"),
            ):
                subprocess.run(["git", "-C", str(target), "config", key, value], check=True)
            if origin:
                if not (
                    re.fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9._/-]+", origin)
                    or re.fullmatch(r"git@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+", origin)
                ):
                    raise CliError(
                        "Only credential-free HTTPS or SSH repository origins are accepted"
                    )
                subprocess.run(
                    ["git", "-C", str(target), "remote", "set-url", "origin", origin], check=True
                )
            else:
                subprocess.run(["git", "-C", str(target), "remote", "remove", "origin"], check=True)
            target.rename(PROJECT)
        return probe()


def owned_directory(path: Path, uid: int = 0, gid: int = 0, mode: int = 0o755) -> None:
    """Create a fixed supervisor directory without following a preexisting symlink."""
    if path.is_symlink():
        raise CliError("Worker storage cannot contain symlinked service directories")
    path.mkdir(parents=True, exist_ok=True)
    path.chmod(mode)
    os.chown(path, uid, gid)


# @forge:code
# id: supervise_cloud_worker
# name: Supervise Cloud Worker
# description: Serve SSH with persisted host keys, then run dashboard and maintenance as an
#   unprivileged user independently of client connections; retain data across container restarts.
# component: component:cli_cloud_launcher
# symbol: supervise
# @forge:end
def supervise() -> None:
    """Supervise the owned container, keeping the dashboard off public interfaces."""
    worker = os.environ.get("FORGE_WORKER_ID", "")
    repository = os.environ.get("FORGE_REPOSITORY_ID", "")
    public_key = os.environ.get("FORGE_SSH_PUBLIC_KEY", "")
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,62}", worker) or not repository:
        raise CliError("Deployment authority must supply worker and repository identity")
    if not re.fullmatch(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}( [^\r\n]*)?", public_key):
        raise CliError("Deployment authority must supply an Ed25519 SSH public key")
    user = pwd.getpwnam("forge")
    owned_directory(DATA)
    owned_directory(DATA / "ssh")
    owned_directory(DATA / "home", user.pw_uid, user.pw_gid, 0o700)
    owned_directory(DATA / "work", user.pw_uid, user.pw_gid, 0o700)
    identity_path = DATA / "identity.json"
    expected = {"worker_id": worker, "repository_id": repository, "protocol": 1}
    if identity_path.exists() and read_object(identity_path) != expected:
        raise CliError("Persistent volume belongs to another worker or repository")
    write_private(identity_path, expected)
    identity_path.chmod(0o644)
    key = DATA / "ssh/host_ed25519"
    if not key.exists():
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)], check=True)
    authorized = DATA / "ssh/authorized_keys"
    if authorized.is_symlink() or key.is_symlink():
        raise CliError("Worker SSH identity cannot be symlinked")
    authorized.write_text(public_key + "\n")
    authorized.chmod(0o644)
    config = DATA / "ssh/sshd_config"
    config.write_text(
        "Port 2222\nListenAddress 0.0.0.0\n"
        f"HostKey {key}\nAuthorizedKeysFile {authorized}\n"
        "PasswordAuthentication no\nKbdInteractiveAuthentication no\nUsePAM no\n"
        "PermitRootLogin no\nAllowUsers forge\nAllowAgentForwarding no\n"
        # Brackets keep OpenSSH's host parser from treating a leading slash as
        # an empty host. The permission still matches only this exact socket path.
        "AllowTcpForwarding local\n"
        "PermitOpen 127.0.0.1:4174 [/var/lib/forge/home/dashboard.sock]:*\nX11Forwarding no\n"
        "AllowStreamLocalForwarding local\n"
        "PidFile /run/sshd/forge.pid\nLogLevel ERROR\n"
    )
    children = [subprocess.Popen(["/usr/sbin/sshd", "-D", "-e", "-f", str(config)])]
    stopping = False

    def stop(_signal: int, _frame: Any) -> None:
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    env = {
        **os.environ,
        "HOME": str(DATA / "home"),
        "CODEX_HOME": str(DATA / "home/.codex"),
        "FORGE_CLOUD_WORKER_ID": worker,
        "FORGE_DASHBOARD_SOCKET": "/var/lib/forge/home/dashboard.sock",
        "FORGE_BOOT_ID": uuid.uuid4().hex,
    }
    started = False
    background_started = False
    try:
        while not stopping:
            if any(child.poll() is not None for child in children):
                raise CliError("Worker service exited; inspect deployment logs before restarting")
            if not started and (PROJECT / ".forge/settings.json").is_file():
                subprocess.run(
                    [
                        "runuser",
                        "-u",
                        "forge",
                        "--",
                        sys.executable,
                        "-I",
                        "-c",
                        "from pathlib import Path; from forge_cli.github_app import configure; "
                        "configure(Path('/var/lib/forge/work/project'))",
                    ],
                    env=env,
                    check=True,
                )
                subprocess.run(
                    [
                        "runuser",
                        "-u",
                        "forge",
                        "--",
                        sys.executable,
                        "-I",
                        "-c",
                        "from pathlib import Path; "
                        "from forge_cli.work import migrate_cloud_tickets; "
                        "migrate_cloud_tickets(Path('/var/lib/forge/work/project'))",
                    ],
                    env=env,
                    check=True,
                )
                write_private(DATA / "runtime-format.json", {"version": 2})
                for arguments in (["-m", "forge_cli.dashboard", str(PROJECT), "4174"],):
                    children.append(
                        subprocess.Popen(
                            ["runuser", "-u", "forge", "--", sys.executable, "-I", *arguments],
                            cwd=PROJECT,
                            env=env,
                        )
                    )
                started = True
                children.append(
                    subprocess.Popen(
                        [sys.executable, "-I", "-m", "forge_cli.cloud_executor"],
                        cwd=PROJECT,
                        env=env,
                    )
                )
            if started and not background_started and not (DATA / "maintenance.json").exists():
                for arguments in (
                    ["-m", "forge_cli", "--project", str(PROJECT), "maintenance", "run"],
                    ["-m", "forge_cli.cloud_sync", str(PROJECT)],
                ):
                    children.append(
                        subprocess.Popen(
                            ["runuser", "-u", "forge", "--", sys.executable, "-I", *arguments],
                            cwd=PROJECT,
                            env=env,
                        )
                    )
                background_started = True
            time.sleep(0.25)
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
        for child in children:
            try:
                child.wait(timeout=10)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()


def main() -> None:
    """Dispatch the container supervisor or its authenticated onboarding operations."""
    try:
        if sys.argv[1:] == ["probe"]:
            print(json.dumps(probe()))
        elif len(sys.argv) in {3, 4, 5} and sys.argv[1] == "seed":
            print(
                json.dumps(
                    seed(
                        sys.argv[2],
                        sys.argv[3] if len(sys.argv) >= 4 else "",
                        sys.argv[4] if len(sys.argv) == 5 else "main",
                    )
                )
            )
        elif not sys.argv[1:]:
            # A shared volume has one supervisor even when a custom authority overlaps starts.
            with locked(DATA / "supervisor"):
                supervise()
        else:
            raise CliError("Unknown worker operation")
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
