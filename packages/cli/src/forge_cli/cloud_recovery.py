"""Authenticated cold-host recovery through the reference Docker authority."""

import hashlib
import json
import re
import socket
import subprocess
import tarfile
import tempfile
import time
import uuid
from pathlib import Path
from typing import Any

from forge_model.project_settings import project_record
from forge_model.source import Repository

from .cloud import WorkerStarting, configuration, healthy, remote, tunnel
from .cloud_docker import deploy, docker, load_image, lookup, observation
from .cloud_image import build_image
from .common import CliError, digest, home, read_object, write_private
from .file_records import locked


def archive_identity(path: Path) -> tuple[dict[str, Any], int]:
    """Read bounded regular-file metadata, never code or paths supplied by an archive."""
    values: dict[str, Any] = {}
    with tarfile.open(path) as archive:
        for member in archive:
            name = member.name.removeprefix("./")
            if name in {"identity.json", "runtime-format.json"}:
                if not member.isfile() or member.size > 65536 or name in values:
                    raise CliError("Invalid or duplicate recovery identity metadata")
                stream = archive.extractfile(member)
                assert stream is not None
                values[name] = json.load(stream)
    identity = values.get("identity.json", {})
    format_record = values.get("runtime-format.json", {})
    if not isinstance(format_record, dict):
        raise CliError("Invalid restored storage format")
    version = format_record.get("version", 1)
    if not isinstance(identity, dict) or type(version) is not int or version < 1:
        raise CliError("Invalid restored worker identity or storage format")
    return identity, version


def verify_volume(scope: str, name: str, worker: str, repository: str, operation: str) -> None:
    """Verify the exact operation-owned volume before any extraction or activation."""
    native = json.loads(docker(scope, "volume", "inspect", name))[0]
    labels = native.get("Labels") or {}
    if native.get("Name") != name or any(
        labels.get(key) != value
        for key, value in {
            "com.forge.worker": worker,
            "com.forge.repository": repository,
            "com.forge.recovery": operation,
        }.items()
    ):
        raise CliError("Recovery volume ownership changed; no data was overwritten")


def extract(scope: str, image: str, name: str, archive: Path) -> None:
    """Extract authenticated data only into this operation's newly created volume."""
    with archive.open("rb") as stream:
        result = subprocess.run(
            [
                "docker",
                "--context",
                scope,
                "run",
                "--rm",
                "--interactive",
                "--network",
                "none",
                "--entrypoint",
                "tar",
                "--mount",
                f"type=volume,src={name},dst=/restore",
                image,
                "-C",
                "/restore",
                "-xzf",
                "-",
            ],
            stdin=stream,
            capture_output=True,
            timeout=900,
            check=False,
        )
    if result.returncode:
        raise CliError("Native extraction failed; partial recovery volume retained: " + name)


def inspect_volume(scope: str, image: str, name: str) -> dict[str, Any]:
    """Inspect restored identity and queue offline before starting any worker services."""
    program = """import json,pathlib
from forge_cli.file_records import Records
p=pathlib.Path('/var/lib/forge');r=p/'work/project'
i=json.loads((p/'identity.json').read_text())
folder=r/'.forge/local/agent-sessions'
rows=Records(folder,'session').all() if folder.is_dir() else []
m=p/'maintenance.json'
from forge_model.project_settings import project_record
from forge_model.source import Repository
print(json.dumps({**i,'seeded':(r/'.forge/settings.json').is_file(),
'active_sessions':sum(x['state'] in ('queued','running','unknown') for x in rows),
'project_repository_id':project_record(Repository(r))['repository_id'],
'maintenance_operation':json.loads(m.read_text()).get('operation') if m.exists() else None}))
"""
    return json.loads(
        docker(
            scope,
            "run",
            "--rm",
            "--network",
            "none",
            "--read-only",
            "--entrypoint",
            "python",
            "--env",
            "PYTHONPATH=/opt/forge/runtime/python",
            "--mount",
            f"type=volume,src={name},dst=/var/lib/forge,readonly",
            image,
            "-sP",
            "-c",
            program,
        )
    )


def recovery_hold(scope: str, image: str, name: str, operation: str) -> None:
    """Hold restored automation offline until the authenticated endpoint is ready."""
    program = (
        "from pathlib import Path;from forge_cli.file_records import read,write;"
        "p=Path('/var/lib/forge/maintenance.json');"
        f"assert not p.exists() or read(p)['operation']=={operation!r};"
        f"write(p,{{'operation':{operation!r}}})"
    )
    docker(
        scope,
        "run",
        "--rm",
        "--network",
        "none",
        "--entrypoint",
        "python",
        "--mount",
        f"type=volume,src={name},dst=/var/lib/forge",
        image,
        "-I",
        "-c",
        program,
    )


def release_hold(scope: str, resource: str, operation: str) -> None:
    """Release only this recovery's hold; repeating a completed release is harmless."""
    program = (
        "from pathlib import Path;from forge_cli.file_records import read;"
        "p=Path('/var/lib/forge/maintenance.json');"
        f"assert not p.exists() or read(p)['operation']=={operation!r};"
        "p.unlink(missing_ok=True)"
    )
    docker(scope, "exec", resource, "python", "-I", "-c", program)


def connect(directory: Path, worker: dict[str, Any], repository: str) -> dict[str, Any]:
    """Verify restored source over pinned SSH and return a healthy private Work connection."""
    for attempt in range(30):
        try:
            observed = remote(directory, worker, ["probe"])
            break
        except WorkerStarting:
            if attempt == 29:
                raise
            time.sleep(1)
    if not observed.get("seeded") or (observed.get("repository_id"), observed.get("worker_id")) != (
        repository,
        worker["worker_id"],
    ):
        raise CliError("Restored SSH endpoint does not contain the expected repository")
    worker["private_dashboard_socket"] = "private_dashboard_socket" in observed.get(
        "capabilities", []
    )
    with socket.socket() as available:
        available.bind(("127.0.0.1", 0))
        port = available.getsockname()[1]
    port, pid = tunnel(directory, worker, port)
    if not healthy(port, repository, worker["worker_id"]):
        raise CliError("Restored Work endpoint failed identity/health verification")
    return {"url": f"http://127.0.0.1:{port}/?page=Work", "local_port": port, "tunnel_pid": pid}


# @forge:code
# id: activate_cold_worker_recovery
# name: Activate Cold Worker Recovery
# symbol: restore
# description: Authenticate a backup without an existing binding, restore into a fresh owned volume,
#   and activate only an absent Docker worker. Resume recorded activation without replaying
#   uncertain extraction; verify source over SSH and retain private client recovery state.
# component: component:cli_cloud_launcher
# @forge:end
def restore(
    root: Path, source: Path, key_file: Path, activate: bool = False, image: str | None = None
) -> dict[str, Any]:
    """Restore on a cold host, refusing existing workers and preserving uncertain outcomes."""
    from .cloud_ops import decrypt, key, validate_archive, volume

    cfg = configuration(root)
    repository = project_record(Repository(root))["repository_id"]
    directory = (
        home()
        / "cloud"
        / digest({"worker": cfg["worker"], "scope": cfg["scope"], "repository": repository})
    )
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    intent = digest(
        {
            "configuration": cfg,
            "authority": (root / cfg["authority"]).read_text(),
            "repository": repository,
        }
    )
    with (
        locked(directory),
        tempfile.TemporaryDirectory(prefix="restore-", dir=directory) as temporary,
    ):
        before = source.stat()
        with source.open("rb") as stream:
            fingerprint = hashlib.file_digest(stream, "sha256").hexdigest()
        archive = Path(temporary) / "volume.tar"
        metadata = decrypt(source, archive, key(key_file))
        after = source.stat()
        if (before.st_ino, before.st_size, before.st_mtime_ns) != (
            after.st_ino,
            after.st_size,
            after.st_mtime_ns,
        ):
            raise CliError("Backup changed during authentication; no recovery was started")
        if (metadata.get("worker_id"), metadata.get("repository_id")) != (
            cfg["worker"],
            repository,
        ):
            raise CliError("Backup belongs to another worker or repository")
        validate_archive(archive)
        identity, storage = archive_identity(archive)
        if type(identity.get("protocol")) is not int or (
            identity.get("worker_id"),
            identity.get("repository_id"),
            identity.get("protocol"),
        ) != (
            cfg["worker"],
            repository,
            1,
        ):
            raise CliError("Archived worker identity does not match the authenticated backup")
        receipt = directory / "recovery-operation.json"
        operation = read_object(receipt) if receipt.exists() else None
        selected = (
            operation.get("image", "")
            if image == "current" and operation
            else build_image(root, cfg["platform"])["id"]
            if image == "current"
            else image or metadata.get("image", "")
        )
        if not isinstance(selected, str) or not re.fullmatch(r"sha256:[a-f0-9]{64}", selected):
            raise CliError("Recovery requires an available immutable sha256 worker image")
        if operation and (
            operation.get("backup"),
            operation.get("intent"),
            operation.get("image"),
            operation.get("activate"),
        ) != (fingerprint, intent, selected, activate):
            raise CliError("A different recovery needs reconciliation before starting another")
        if operation and (
            not re.fullmatch(r"[a-f0-9]{32}", str(operation.get("id", "")))
            or not re.fullmatch(
                re.escape("forge-" + cfg["worker"] + "-restore-") + r"[a-f0-9]{12}",
                str(operation.get("volume", "")),
            )
            or operation.get("phase") not in {"extracting", "restored", "activating", "connected"}
        ):
            raise CliError("Invalid private recovery receipt; reconcile before proceeding")
        if operation and operation.get("phase") == "extracting":
            raise CliError(
                "Extraction outcome is uncertain; inspect retained volume " + operation["volume"]
            )
        packet = {
            "schema_version": "1.0.0",
            "worker_id": cfg["worker"],
            "repository_id": repository,
            "scope": cfg["scope"],
            "action": "inspect",
        }
        existing = lookup(cfg["scope"], "forge-" + cfg["worker"], packet)
        if activate and existing is not None:
            if (
                operation
                and operation.get("resource_id")
                and existing["Id"] != operation["resource_id"]
            ):
                raise CliError("Recorded recovery resource changed; receipt retained")
            if (
                not operation
                or operation.get("phase") not in {"activating", "connected"}
                or volume(existing) != operation.get("volume")
                or existing["Image"] != selected
            ):
                raise CliError(
                    "Worker name is occupied; recovery never replaces an existing worker"
                )
        try:
            load_image(cfg["scope"], {"id": selected})
        except (CliError, OSError, subprocess.SubprocessError) as error:
            raise CliError(
                "Recovery image unavailable; load the pinned image or pass --image current"
            ) from error
        target = json.loads(docker(cfg["scope"], "image", "inspect", selected))[0]
        labels = target["Config"].get("Labels") or {}
        if f"{target['Os']}/{target['Architecture']}" != cfg["platform"] or not int(
            labels.get("com.forge.storage-read-min", "1")
        ) <= storage <= int(labels.get("com.forge.storage-read-max", "1")):
            raise CliError("Recovery image is incompatible with the backup platform or storage")
        if activate and labels.get("com.forge.recovery-hold") != "1":
            raise CliError(
                "Recovery activation requires an image supporting the startup hold; "
                "pass --image with a compatible current image"
            )
        saved_path = directory / "worker.json"
        old = read_object(saved_path) if saved_path.exists() else None
        if activate and old and old.get("intent") != intent:
            raise CliError("Existing client allocation intent changed; reconcile before recovery")
        if operation is None:
            operation = {
                "id": uuid.uuid4().hex,
                "backup": fingerprint,
                "intent": intent,
                "image": selected,
                "activate": activate,
                "phase": "extracting",
                "volume": "forge-" + cfg["worker"] + "-restore-" + uuid.uuid4().hex[:12],
            }
            write_private(receipt, operation)
            docker(
                cfg["scope"],
                "volume",
                "create",
                "--label",
                "com.forge.worker=" + cfg["worker"],
                "--label",
                "com.forge.repository=" + repository,
                "--label",
                "com.forge.recovery=" + operation["id"],
                operation["volume"],
            )
            verify_volume(
                cfg["scope"], operation["volume"], cfg["worker"], repository, operation["id"]
            )
            extract(cfg["scope"], selected, operation["volume"], archive)
            operation["phase"] = "restored"
            write_private(receipt, operation)
        verify_volume(cfg["scope"], operation["volume"], cfg["worker"], repository, operation["id"])
        observed = inspect_volume(cfg["scope"], selected, operation["volume"])
        if (
            (observed.get("worker_id"), observed.get("repository_id"))
            != (cfg["worker"], repository)
            or observed.get("project_repository_id") != repository
            or not observed.get("seeded")
            or (operation["phase"] != "connected" and observed.get("active_sessions") != 0)
            or observed.get("maintenance_operation") not in {None, operation["id"]}
        ):
            raise CliError(
                "Restored volume has foreign identity, missing source or unresolved work; "
                "retained for reconciliation"
            )
        result: dict[str, Any] = {
            "restored_volume": operation["volume"],
            "worker_id": cfg["worker"],
            "activated": False,
            "image": selected,
            "backup_image": metadata.get("image"),
            "current_resource_unchanged": existing["Id"] if existing else None,
        }
        if activate:
            if operation["phase"] != "connected":
                recovery_hold(cfg["scope"], selected, operation["volume"], operation["id"])
            private = directory / "id_ed25519"
            if private.is_symlink() or private.with_suffix(".pub").is_symlink():
                raise CliError("Recovery SSH keys cannot be symlinks")
            if not private.exists():
                subprocess.run(
                    ["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(private)],
                    capture_output=True,
                    timeout=30,
                    check=True,
                )
            packet.update(
                action="provision",
                image={"id": selected},
                data_volume=operation["volume"],
                ssh_public_key=private.with_suffix(".pub").read_text().strip(),
                request_id=operation["id"],
            )
            if operation["phase"] != "connected":
                operation["phase"] = "activating"
                write_private(receipt, operation)
            if existing is None:
                worker = deploy(packet)
            else:
                if operation.get("resource_id") and operation["resource_id"] != existing["Id"]:
                    raise CliError("Recorded recovery resource changed; receipt retained")
                worker = observation(cfg["scope"], packet, existing)
                if worker["state"] == "stopped":
                    worker = deploy({**packet, "action": "start", "resource_id": existing["Id"]})
            actual = lookup(cfg["scope"], "forge-" + cfg["worker"], packet)
            if (
                actual is None
                or actual["Id"] != worker.get("resource_id")
                or actual["Image"] != selected
                or volume(actual) != operation["volume"]
            ):
                raise CliError(
                    "Recovered allocation identity is uncertain; recovery receipt retained"
                )
            operation["resource_id"] = actual["Id"]
            write_private(receipt, operation)
            connection = connect(directory, worker, repository)
            state = {
                "intent": intent,
                "request_id": operation["id"],
                "phase": "ready",
                "resource_id": actual["Id"],
                "image": {"id": selected, "platform": cfg["platform"]},
                "local_port": connection["local_port"],
                "tunnel_pid": connection["tunnel_pid"],
            }
            if labels.get("com.forge.runtime"):
                state["image"].update(
                    runtime_digest=labels["com.forge.runtime"],
                    reference="forge-worker:" + labels["com.forge.runtime"][:24],
                )
            if (
                old
                and not (
                    directory / ("worker-before-recovery-" + operation["id"] + ".json")
                ).exists()
            ):
                write_private(
                    directory / ("worker-before-recovery-" + operation["id"] + ".json"), old
                )
            write_private(saved_path, state)
            operation.update(phase="connected", resource_id=actual["Id"])
            write_private(receipt, operation)
            release_hold(cfg["scope"], actual["Id"], operation["id"])
            result.update(
                activated=True,
                resource_id=actual["Id"],
                url=connection["url"],
                reconnect="forge launch cloud",
            )
        receipt.rename(directory / ("recovery-operation-" + operation["id"] + ".json"))
        return result
