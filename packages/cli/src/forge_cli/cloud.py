"""Provider-neutral worker lifecycle through a project deployment authority and SSH."""

import json
import os
import re
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
import webbrowser
from pathlib import Path
from typing import Any, BinaryIO

from forge_model.project_settings import project_record
from forge_model.source import Repository

from .cloud_image import build_image
from .common import (
    CliError,
    digest,
    home,
    read_object,
    redact,
    safe,
    validate_contract,
    write_private,
)
from .file_records import locked
from .services import NoRedirect

# @forge:component
# id: cli_cloud_launcher
# name: Cloud Worker Launcher
# description: Package a portable runtime and delegate worker lifecycle to client-owned deployment
#   authority scripts, preserving allocation identity and authenticated private SSH access.
# container: container:workbench_cli
# responsibilities:
# - Keep provider credentials and resource ownership in the customer's deployment authority.
# - Reuse known resources and reject uncertain creation, ownership changes and foreign endpoints.
# - Transfer committed project history separately and open Work through verified SSH forwarding.
# @forge:end


class WorkerStarting(CliError):
    """An allocated container has not opened its SSH listener yet."""


def configuration(root: Path) -> dict[str, Any]:
    """Read explicit nonsecret deployment intent without choosing a cloud account."""
    path = safe(root, ".forge/cloud.yaml")
    if not path.is_file():
        raise CliError(
            "Configure .forge/cloud.yaml with worker, scope and authority; "
            "see contracts/execution/cloud-worker.md"
        )
    value = read_object(path)
    allowed = {"version", "worker", "scope", "authority", "platform", "branch"}
    if set(value) - allowed or value.get("version") != 1:
        raise CliError("Unsupported cloud configuration; expected version 1 and known fields")
    if not isinstance(value.get("worker"), str) or not re.fullmatch(
        r"[a-z][a-z0-9-]{0,62}", value["worker"]
    ):
        raise CliError("Cloud worker must be a lowercase name of at most 63 characters")
    if not isinstance(value.get("scope"), str) or not value["scope"].strip():
        raise CliError("Cloud deployment authority requires an explicit account/context scope")
    if not isinstance(value.get("authority"), str):
        raise CliError("Cloud authority must name a project-owned script")
    authority = safe(root, value["authority"])
    if not authority.is_file() or not value["authority"].startswith(".forge/scripts/"):
        raise CliError("Cloud authority must be a file beneath .forge/scripts/")
    value.setdefault("platform", "linux/amd64")
    from .cloud_sync import tracking_branch

    tracking_branch(root)
    if value["platform"] not in {"linux/amd64", "linux/arm64"}:
        raise CliError("Cloud platform must be linux/amd64 or linux/arm64")
    return value


def call_authority(
    root: Path, cfg: dict[str, Any], packet: dict[str, Any], directory: Path
) -> dict[str, Any]:
    """Invoke trusted project deployment code and validate its bounded observation."""
    output = directory / "authority.json"
    errors = directory / "authority.log"
    with output.open("wb") as stdout, errors.open("wb") as stderr:
        output.chmod(0o600)
        errors.chmod(0o600)
        try:
            result = subprocess.run(
                ["bash", str(safe(root, cfg["authority"]))],
                cwd=root,
                input=json.dumps(packet).encode(),
                stdout=stdout,
                stderr=stderr,
                env={**os.environ, "FORGE_PYTHON": sys.executable},
                timeout=900,
                check=False,
            )
        except (OSError, subprocess.TimeoutExpired) as error:
            raise CliError(
                "Deployment authority did not complete; inspect its native state "
                "before retrying. Private authority.log is retained."
            ) from error
    if result.returncode:
        raise CliError(
            "Deployment authority failed; inspect its native state and private "
            "authority.log. No replacement worker was requested."
        )
    value = read_object(output)
    validate_contract(value, "cloud-worker")
    if (value["worker_id"], value["repository_id"]) != (
        packet["worker_id"],
        packet["repository_id"],
    ):
        raise CliError("Deployment authority returned another worker or repository")
    return value


def ssh_arguments(directory: Path, worker: dict[str, Any]) -> list[str]:
    """Pin the authority-provided host key and use only this worker's client key."""
    alias = (
        "forge-" + digest({"worker": worker["worker_id"], "resource": worker["resource_id"]})[:24]
    )
    known_hosts = directory / "known_hosts"
    known_hosts.write_text(f"{alias} {worker['ssh']['host_key']}\n")
    known_hosts.chmod(0o600)
    # OpenSSH parses this option as a whitespace-separated config value even
    # when subprocess receives it as one argv entry.
    hosts_option = str(known_hosts).replace("\\", "\\\\").replace('"', '\\"')
    return [
        "ssh",
        "-T",
        "-o",
        "BatchMode=yes",
        "-o",
        "IdentitiesOnly=yes",
        "-o",
        "StrictHostKeyChecking=yes",
        "-o",
        f"HostKeyAlias={alias}",
        "-o",
        f'UserKnownHostsFile="{hosts_option}"',
        "-o",
        "ForwardAgent=no",
        "-o",
        "ConnectTimeout=10",
        "-o",
        "ServerAliveInterval=30",
        "-o",
        "ServerAliveCountMax=3",
        "-i",
        str(directory / "id_ed25519"),
        "-p",
        str(worker["ssh"]["port"]),
    ]


def remote(
    directory: Path, worker: dict[str, Any], arguments: list[str], stream: BinaryIO | None = None
) -> dict[str, Any]:
    """Run only fixed worker onboarding operations over authenticated SSH."""
    command = [
        *ssh_arguments(directory, worker),
        f"forge@{worker['ssh']['host']}",
        shlex.join(
            [
                "env",
                "PYTHONPATH=/opt/forge/runtime/python",
                "python",
                "-sP",
                "-m",
                "forge_cli.cloud_worker",
                *arguments,
            ]
        ),
    ]
    try:
        result = subprocess.run(
            command, stdin=stream, capture_output=True, timeout=180, check=False
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        raise CliError("SSH worker onboarding failed; the allocated worker is retained") from error
    if result.returncode:
        message = redact(result.stderr.decode(errors="replace")[-1000:])
        if "Connection refused" in message:
            raise WorkerStarting("Worker SSH is still starting")
        raise CliError("SSH worker onboarding failed: " + message)
    try:
        value = json.loads(result.stdout)
    except (ValueError, UnicodeError) as error:
        raise CliError("Worker returned an invalid onboarding response") from error
    if not isinstance(value, dict) or (
        value.get("worker_id"),
        value.get("repository_id"),
        value.get("protocol"),
    ) != (worker["worker_id"], worker["repository_id"], 1):
        raise CliError("SSH endpoint is not the expected Forge worker")
    return value


def clean_revision(root: Path) -> str:
    """Require a clean committed source before initial remote onboarding."""
    revision = subprocess.run(
        ["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True, check=False
    )
    status = subprocess.run(
        ["git", "-C", str(root), "status", "--porcelain"],
        capture_output=True,
        text=True,
        check=False,
    )
    if revision.returncode or status.returncode or status.stdout.strip():
        raise CliError(
            "Commit the project before creating or onboarding its cloud worker; "
            "only committed Git history is transferred"
        )
    return revision.stdout.strip()


def onboard(root: Path, directory: Path, worker: dict[str, Any]) -> dict[str, Any]:
    """Seed an empty worker once; never replace existing tickets or agent changes."""
    observed = remote(directory, worker, ["probe"])
    if observed.get("seeded"):
        return observed
    revision = clean_revision(root)
    origin = subprocess.run(
        ["git", "-C", str(root), "remote", "get-url", "origin"],
        capture_output=True,
        text=True,
        check=False,
    ).stdout.strip()
    if not (
        re.fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9._/-]+", origin)
        or re.fullmatch(r"git@[A-Za-z0-9.-]+:[A-Za-z0-9._/-]+", origin)
    ):
        origin = ""
    with tempfile.TemporaryDirectory(prefix="bundle-", dir=directory) as temporary:
        bundle = Path(temporary) / "source.bundle"
        subprocess.run(
            ["git", "-C", str(root), "bundle", "create", str(bundle), "HEAD"],
            capture_output=True,
            timeout=120,
            check=True,
        )
        if bundle.stat().st_size > 512 * 1024 * 1024:
            raise CliError("Committed project history exceeds the 512 MiB onboarding limit")
        with bundle.open("rb") as stream:
            observed = remote(
                directory,
                worker,
                ["seed", revision, origin, configuration(root).get("branch", "main")],
                stream,
            )
            if not observed.get("seeded"):
                raise CliError("Worker did not acknowledge project onboarding")
    return observed


def healthy(port: int, repository: str, worker: str) -> bool:
    """Verify the remote project and worker through the actual browser transport."""
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        with opener.open(f"http://127.0.0.1:{port}/api/health", timeout=1) as response:
            raw = response.read(65537)
            if len(raw) > 65536:
                return False
            value = json.loads(raw)
        if not isinstance(value, dict):
            return False
    except (ValueError, OSError, urllib.error.URLError):
        return False
    return value.get("status", "ok") == "ok" and (
        value.get("service"),
        value.get("repository_id"),
        value.get("worker_id"),
    ) == (
        "forge-local",
        repository,
        worker,
    )


def tunnel(directory: Path, worker: dict[str, Any], port: int) -> tuple[int, int | None]:
    """Forward only a loopback socket and retain no dependency on the launching terminal."""
    arguments = [
        *ssh_arguments(directory, worker),
        "-N",
        "-o",
        "ExitOnForwardFailure=yes",
        "-L",
        f"127.0.0.1:{port}:/var/lib/forge/home/dashboard.sock"
        if worker.get("private_dashboard_socket")
        else f"127.0.0.1:{port}:127.0.0.1:4174",
        f"forge@{worker['ssh']['host']}",
    ]
    log_path = directory / "ssh.log"
    with log_path.open("wb") as log:
        log_path.chmod(0o600)
        process = subprocess.Popen(
            arguments, stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True
        )
    try:
        for _ in range(900):
            if process.poll() is not None:
                raise CliError(
                    "SSH forwarding failed; inspect private ssh.log. Worker is retained."
                )
            if healthy(port, worker["repository_id"], worker["worker_id"]):
                return port, process.pid
            time.sleep(0.1)
        raise CliError("Forwarded worker did not become ready; no browser was opened")
    except BaseException:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)
        raise


# @forge:code
# id: launch_cloud_worker
# name: Launch Cloud Worker
# description: Locate the client-owned resource and persist intent before provisioning;
#   restart rather than replace stopped workers, onboard once and open Work over pinned SSH.
# component: component:cli_cloud_launcher
# symbol: launch_cloud
# @forge:end
def launch_cloud(
    root: Path,
    port: int | None,
    no_browser: bool,
    build_only: bool = False,
    platform: str | None = None,
) -> dict[str, Any]:
    """Package or connect a worker without choosing a cloud provider or exposing its HTTP API."""
    if build_only:
        return {"mode": "cloud", "image": build_image(root, platform or "linux/amd64")}
    cfg = configuration(root)
    if platform and platform != cfg["platform"]:
        raise CliError("Configure cloud platform in .forge/cloud.yaml before provisioning")
    if shutil.which("ssh") is None or shutil.which("ssh-keygen") is None:
        raise CliError("OpenSSH client and ssh-keygen are required")
    repository = project_record(Repository(root))["repository_id"]
    key = digest({"worker": cfg["worker"], "scope": cfg["scope"], "repository": repository})
    directory = home() / "cloud" / key
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    intent = digest(
        {
            "configuration": cfg,
            "authority": safe(root, cfg["authority"]).read_text(),
            "repository": repository,
        }
    )
    with locked(directory):
        state_path = directory / "worker.json"
        state: dict[str, Any] = (
            read_object(state_path)
            if state_path.exists()
            else {"intent": intent, "request_id": str(uuid.uuid4()), "phase": "new"}
        )
        if state.get("intent") != intent:
            raise CliError(
                "Cloud configuration changed; reconcile the existing worker before "
                "changing its authority or allocation intent"
            )
        if port is not None and not healthy(port, repository, cfg["worker"]):
            with socket.socket() as available:
                try:
                    available.bind(("127.0.0.1", port))
                except OSError as error:
                    raise CliError("Local port is occupied; choose --port") from error
        private_key = directory / "id_ed25519"
        if not private_key.exists():
            subprocess.run(
                ["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(private_key)],
                capture_output=True,
                timeout=30,
                check=True,
            )
        packet = {
            "schema_version": "1.0.0",
            "action": "inspect",
            "worker_id": cfg["worker"],
            "repository_id": repository,
            "scope": cfg["scope"],
            "request_id": state["request_id"],
            "ssh_public_key": private_key.with_suffix(".pub").read_text().strip(),
            "image": state.get("image"),
        }
        worker = call_authority(root, cfg, packet, directory)
        if worker["state"] in {"pending", "unknown"}:
            raise CliError(
                "Worker allocation is pending or unknown; reconcile native deployment "
                "state before retrying. No replacement was requested."
            )
        if state.get("resource_id") and worker.get("resource_id") != state["resource_id"]:
            raise CliError(
                "The bound worker disappeared or changed identity; inspect the authority. "
                "No replacement was requested."
            )
        if worker["state"] == "absent":
            if state["phase"] == "provisioning":
                raise CliError(
                    "Previous provisioning outcome is uncertain; inspect the authority "
                    "request before clearing its private worker.json intent"
                )
            clean_revision(root)
            state["image"] = build_image(root, cfg["platform"])
            state["phase"] = "provisioning"
            write_private(state_path, state)
            worker = call_authority(
                root, cfg, {**packet, "action": "provision", "image": state["image"]}, directory
            )
        if worker.get("resource_id"):
            state["resource_id"] = worker["resource_id"]
            write_private(state_path, state)
        if worker["state"] == "stopped":
            worker = call_authority(
                root,
                cfg,
                {**packet, "action": "start", "resource_id": worker["resource_id"]},
                directory,
            )
            if worker.get("resource_id") != state.get("resource_id"):
                raise CliError("Starting the worker changed its resource identity")
        if worker["state"] != "running":
            raise CliError("Worker is not running yet; retry launch after checking the authority")
        # SSH readiness may lag a successful native deployment observation.
        for attempt in range(30):
            try:
                observed = onboard(root, directory, worker) or {}
                break
            except WorkerStarting:
                if attempt == 29:
                    raise
                time.sleep(1)
        local_port = int(port or state.get("local_port") or 0)
        worker["private_dashboard_socket"] = "private_dashboard_socket" in observed.get(
            "capabilities", []
        )
        pid = state.get("tunnel_pid")
        if not local_port or not healthy(local_port, repository, cfg["worker"]):
            if port is None:
                with socket.socket() as available:
                    available.bind(("127.0.0.1", 0))
                    local_port = available.getsockname()[1]
            local_port, pid = tunnel(directory, worker, local_port)
        state.update(phase="ready", local_port=local_port, tunnel_pid=pid)
        write_private(state_path, state)
        url = f"http://127.0.0.1:{local_port}/?page=Work"
        result = {
            "mode": "cloud",
            "url": url,
            "worker_id": cfg["worker"],
            "resource_id": worker["resource_id"],
            "tunnel_pid": pid,
            "image": state.get("image"),
            "state": "ready",
        }
    # Device authorization can outlive a terminal; release the allocation lock
    # before waiting so another client can still reopen Work on this same worker.
    if "github_device_login" in observed.get("capabilities", []):
        from .cloud_github import connect_github

        result["github"] = connect_github(local_port, no_browser)
    if "codex_device_login" in observed.get("capabilities", []):
        from .cloud_codex import connect_codex

        result["codex"] = connect_codex(local_port, no_browser)
    if not no_browser:
        webbrowser.open(url)
    return result
