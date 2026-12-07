"""Explicit Docker-authority health, encrypted recovery and retained runtime replacement."""

import json
import os
import secrets
import struct
import subprocess
import tarfile
import tempfile
import uuid
from pathlib import Path, PurePosixPath
from typing import Any

from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from forge_model.project_settings import project_record
from forge_model.source import Repository

from .cloud import configuration
from .cloud_docker import deploy, docker, load_image, lookup
from .common import CliError, digest, home, read_object, write_private
from .file_records import locked

MAGIC = b"FORGEBK1"


def binding(root: Path) -> tuple[dict[str, Any], Path, dict[str, Any], dict[str, Any]]:
    """Resolve only an already-bound owned Docker resource; never provision during operations."""
    cfg = configuration(root)
    repository = project_record(Repository(root))["repository_id"]
    directory = (
        home()
        / "cloud"
        / digest({"worker": cfg["worker"], "scope": cfg["scope"], "repository": repository})
    )
    state = read_object(directory / "worker.json")
    packet = {
        "schema_version": "1.0.0",
        "worker_id": cfg["worker"],
        "repository_id": repository,
        "scope": cfg["scope"],
        "request_id": str(uuid.uuid4()),
        "action": "inspect",
        "ssh_public_key": (directory / "id_ed25519.pub").read_text().strip(),
        "image": state.get("image"),
    }
    resource = lookup(cfg["scope"], "forge-" + cfg["worker"], packet)
    if resource is None or resource["Id"] != state.get("resource_id"):
        raise CliError("The bound Docker worker is missing or changed; reconcile native state")
    expected = digest(
        {
            "configuration": cfg,
            "authority": (root / cfg["authority"]).read_text(),
            "repository": repository,
        }
    )
    if state.get("intent") != expected:
        raise CliError("Cloud allocation intent changed; reconcile it before worker operations")
    durable = json.loads(docker(cfg["scope"], "volume", "inspect", volume(resource)))[0]
    labels = durable.get("Labels") or {}
    if (labels.get("com.forge.worker"), labels.get("com.forge.repository")) != (
        cfg["worker"],
        repository,
    ):
        raise CliError("Worker volume belongs to another owner")
    return cfg, directory, state, resource


def volume(resource: dict[str, Any]) -> str:
    """Select exactly the owned durable mount, never a host bind or another volume."""
    matches = [
        m["Name"]
        for m in resource["Mounts"]
        if m["Type"] == "volume" and m["Destination"] == "/var/lib/forge"
    ]
    if len(matches) != 1:
        raise CliError("Worker must have exactly one durable data volume")
    return str(matches[0])


def state_probe(cfg: dict[str, Any], resource: dict[str, Any]) -> dict[str, Any]:
    """Read public worker state over its private socket without exposing native secrets."""
    program = """import http.client,json,socket,pathlib
from forge_cli.file_records import Records
class Connection(http.client.HTTPConnection):
 def connect(self):
  p='/var/lib/forge/home/dashboard.sock'
  if pathlib.Path(p).exists():
   self.sock=socket.socket(socket.AF_UNIX);self.sock.settimeout(30);self.sock.connect(p)
  else: super().connect()
def get(path):
 c=Connection('127.0.0.1',4174,timeout=30);c.request('GET',path);r=c.getresponse()
 assert r.status==200
 d=json.load(r);c.close();return d
assert get('/api/health')['status']=='ok', 'Worker is still starting'
d=get('/api/forge/work')
s=Records(pathlib.Path('/var/lib/forge/work/project/.forge/local/agent-sessions'),'session')
a=sum(x['state'] in ('queued','running','unknown') for x in s.all())
print(json.dumps({**{k:d.get(k) for k in ('checkout','agents','launches')},'active_sessions':a}))
"""
    return json.loads(docker(cfg["scope"], "exec", resource["Id"], "python", "-c", program))


def idle(cfg: dict[str, Any], resource: dict[str, Any]) -> None:
    """Reject maintenance while task ownership is active, unresolved or unobservable."""
    if resource["State"]["Running"]:
        program = (
            "from pathlib import Path;from forge_cli.file_records import Records;"
            "s=Records(Path('/var/lib/forge/work/project/.forge/local/agent-sessions'),'session');"
            "print(sum(x['state'] in ('queued','running','unknown') for x in s.all()))"
        )
        active = int(docker(cfg["scope"], "exec", resource["Id"], "python", "-c", program))
        if active:
            raise CliError(
                "Resolve or cancel active/unknown agent sessions before worker maintenance"
            )


def quiesce(cfg: dict[str, Any], resource: dict[str, Any]) -> str:
    """Atomically pause new jobs before inspecting the complete queue and stopping services."""
    operation = uuid.uuid4().hex
    program = f"""from pathlib import Path
from forge_cli.checkout import checkout_guard
from forge_cli.file_records import Records,locked,write
r=Path('/var/lib/forge/work/project');m=Path('/var/lib/forge/maintenance.json')
with checkout_guard(r):
 with locked(r/'.forge/local/work'):
  assert not m.exists(), 'Worker already quiesced'
  rows=Records(r/'.forge/local/agent-sessions','session').all()
  assert not any(x['state'] in ('queued','running','unknown') for x in rows), 'Active jobs'
  write(m,{{'operation':{operation!r}}})
"""
    docker(cfg["scope"], "exec", resource["Id"], "python", "-c", program)
    return operation


def resume(cfg: dict[str, Any], resource_id: str, operation: str) -> None:
    """Release only the exact owned maintenance intent after its runtime is running again."""
    program = (
        "from pathlib import Path;from forge_cli.file_records import read;"
        "p=Path('/var/lib/forge/maintenance.json');"
        f"assert read(p)['operation']=={operation!r};p.unlink()"
    )
    docker(cfg["scope"], "exec", resource_id, "python", "-c", program)


def doctor(root: Path) -> dict[str, Any]:
    """Report native availability and limits, distinguishing a workstation from remote hosting."""
    cfg, _, _, resource = binding(root)
    contexts = json.loads(docker(cfg["scope"], "context", "inspect", cfg["scope"]))
    endpoint = contexts[0]["Endpoints"]["docker"]["Host"]
    result = {
        "worker": cfg["worker"],
        "resource_id": resource["Id"],
        "running": resource["State"]["Running"],
        "image": resource["Image"],
        "volume": volume(resource),
        "remote_host": not endpoint.startswith(("unix:", "npipe:")),
        "limits": {k: resource["HostConfig"].get(k) for k in ("Memory", "NanoCpus", "PidsLimit")},
    }
    if result["running"]:
        result["work"] = state_probe(cfg, resource)
    return result


def key(path: Path) -> bytes:
    """Read an external 256-bit recovery key without returning it in diagnostics."""
    if path.is_symlink() or path.stat().st_mode & 0o077:
        raise CliError("Recovery key must be a private regular file (mode 0600)")
    value = path.read_bytes()
    if len(value) != 32:
        raise CliError("Recovery key must contain exactly 32 random bytes")
    return value


# @forge:code
# id: backup_cloud_worker
# name: Backup Cloud Worker
# description: Quiesce an owned idle worker and stream its durable volume into authenticated
#   encryption using an external key; restart its original runtime even after backup failure.
# component: component:cli_cloud_launcher
# symbol: backup
# @forge:end
def backup(root: Path, output: Path, key_file: Path) -> dict[str, Any]:
    """Create a consistent encrypted backup; refuse overwrite and retain external key ownership."""
    secret = key(key_file)
    cfg, directory, _, resource = binding(root)
    with locked(directory):
        # Recheck after taking the same allocation/maintenance lease as launch.
        cfg, _, _, resource = binding(root)
        idle(cfg, resource)
        metadata = {
            "worker_id": cfg["worker"],
            "repository_id": resource["Config"]["Labels"]["com.forge.repository"],
            "image": resource["Image"],
            "volume": volume(resource),
        }
        header = json.dumps(metadata, sort_keys=True).encode()
        nonce = secrets.token_bytes(12)
        encryptor = Cipher(algorithms.AES(secret), modes.GCM(nonce)).encryptor()
        encryptor.authenticate_additional_data(header)
        was_running = resource["State"]["Running"]
        process = None
        operation = None
        # A failed backup leaves a visibly incomplete private file; it is never a valid restore.
        with output.open("xb") as stream:
            os.chmod(output, 0o600)
            stream.write(MAGIC + struct.pack("!I", len(header)) + header + nonce)
            try:
                if was_running:
                    operation = quiesce(cfg, resource)
                    docker(cfg["scope"], "stop", "--time", "30", resource["Id"])
                process = subprocess.Popen(
                    [
                        "docker",
                        "--context",
                        cfg["scope"],
                        "run",
                        "--rm",
                        "--network",
                        "none",
                        "--read-only",
                        "--entrypoint",
                        "tar",
                        "--mount",
                        f"type=volume,src={volume(resource)},dst=/source,readonly",
                        resource["Image"],
                        "--exclude=./maintenance.json",
                        "-C",
                        "/source",
                        "-czf",
                        "-",
                        ".",
                    ],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                )
                assert process.stdout is not None
                while chunk := process.stdout.read(1024 * 1024):
                    stream.write(encryptor.update(chunk))
                if process.wait(timeout=30):
                    raise CliError(
                        "Native volume backup failed; incomplete output must not be used"
                    )
                stream.write(encryptor.finalize() + encryptor.tag)
                stream.flush()
                os.fsync(stream.fileno())
            finally:
                if process and process.poll() is None:
                    process.kill()
                    process.wait()
                if process and process.stdout:
                    process.stdout.close()
                if process and process.stderr:
                    process.stderr.close()
                if was_running:
                    docker(cfg["scope"], "start", resource["Id"])
                    if operation:
                        resume(cfg, resource["Id"], operation)
        return {
            "backup": str(output),
            "encrypted": True,
            "worker_id": cfg["worker"],
            "resource_id": resource["Id"],
            "image": resource["Image"],
        }


def decrypt(source: Path, destination: Path, secret: bytes) -> dict[str, Any]:
    """Authenticate a complete archive before allowing any extraction or resource creation."""
    from cryptography.exceptions import InvalidTag

    with source.open("rb") as stream:
        if stream.read(8) != MAGIC:
            raise CliError("Unsupported worker backup")
        encoded_size = stream.read(4)
        if len(encoded_size) != 4:
            raise CliError("Incomplete worker backup header")
        size = struct.unpack("!I", encoded_size)[0]
        if not 1 <= size <= 65536:
            raise CliError("Invalid worker backup header")
        header = stream.read(size)
        nonce = stream.read(12)
        remaining = source.stat().st_size - stream.tell() - 16
        if remaining < 0 or len(nonce) != 12:
            raise CliError("Incomplete worker backup")
        stream.seek(-16, 2)
        tag = stream.read(16)
        stream.seek(12 + size + 12)
        decryptor = Cipher(algorithms.AES(secret), modes.GCM(nonce, tag)).decryptor()
        decryptor.authenticate_additional_data(header)
        try:
            with destination.open("xb") as output:
                os.chmod(destination, 0o600)
                while remaining:
                    chunk = stream.read(min(1024 * 1024, remaining))
                    if not chunk:
                        raise CliError("Incomplete encrypted archive")
                    output.write(decryptor.update(chunk))
                    remaining -= len(chunk)
                output.write(decryptor.finalize())
        except InvalidTag as error:
            raise CliError("Backup authentication failed; wrong key or altered archive") from error
    return dict(json.loads(header))


def validate_archive(path: Path) -> None:
    """Reject traversal and entries through archive links before root-owned extraction."""
    with tarfile.open(path) as archive:
        links: set[str] = set()
        for member in archive:
            name = PurePosixPath(member.name)
            if (
                name.is_absolute()
                or ".." in name.parts
                or any(str(p) in links for p in name.parents)
            ):
                raise CliError("Unsafe archive member path")
            if member.islnk():
                target = PurePosixPath(member.linkname)
                if target.is_absolute() or ".." in target.parts:
                    raise CliError("Unsafe archive hardlink")
            if member.issym():
                links.add(str(name))


def restore(root: Path, source: Path, key_file: Path) -> dict[str, Any]:
    """Restore only into a new labelled volume; never overwrite or activate a running worker."""
    cfg, directory, _, resource = binding(root)
    with (
        locked(directory),
        tempfile.TemporaryDirectory(prefix="restore-", dir=directory) as temporary,
    ):
        archive = Path(temporary) / "volume.tar"
        metadata = decrypt(source, archive, key(key_file))
        labels = resource["Config"]["Labels"]
        if (metadata.get("worker_id"), metadata.get("repository_id")) != (
            cfg["worker"],
            labels["com.forge.repository"],
        ):
            raise CliError("Backup belongs to another worker or repository")
        validate_archive(archive)
        name = "forge-" + cfg["worker"] + "-restore-" + uuid.uuid4().hex[:12]
        docker(
            cfg["scope"],
            "volume",
            "create",
            "--label",
            "com.forge.worker=" + cfg["worker"],
            "--label",
            "com.forge.repository=" + metadata["repository_id"],
            name,
        )
        with archive.open("rb") as stream:
            result = subprocess.run(
                [
                    "docker",
                    "--context",
                    cfg["scope"],
                    "run",
                    "--rm",
                    "--interactive",
                    "--network",
                    "none",
                    "--entrypoint",
                    "tar",
                    "--mount",
                    f"type=volume,src={name},dst=/restore",
                    resource["Image"],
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
            raise CliError("Restore failed; new volume retained for inspection: " + name)
        return {
            "restored_volume": name,
            "worker_id": cfg["worker"],
            "activated": False,
            "image": metadata["image"],
            "current_resource_unchanged": resource["Id"],
        }


def replace(root: Path, image: str | None, rollback: bool = False) -> dict[str, Any]:
    """Replace an idle runtime, retaining exact resources and failing closed on uncertainty."""
    import re

    cfg, directory, state, resource = binding(root)
    with locked(directory):
        cfg, _, state, resource = binding(root)
        idle(cfg, resource)
        previous = state.get("previous_runtime")
        old = None
        if rollback:
            if not previous:
                raise CliError("No retained runtime is available for rollback")
            old = json.loads(docker(cfg["scope"], "inspect", previous["resource_id"]))[0]
            if (
                old["Image"] != previous["image"]
                or volume(old) != previous["volume"]
                or old["State"]["Running"]
                or any(
                    old["Config"].get("Labels", {}).get(k)
                    != resource["Config"].get("Labels", {}).get(k)
                    for k in ("com.forge.worker", "com.forge.repository")
                )
            ):
                raise CliError("Retained runtime changed; inspect native state before rollback")
        else:
            if not image or not re.fullmatch(r"sha256:[0-9a-f]{64}", image):
                raise CliError("Upgrade requires a locally available immutable sha256 image ID")
            # Validate and transfer the image before stopping anything.
            load_image(cfg["scope"], {"id": image})
        target_image = old["Image"] if old is not None else image
        target_metadata = json.loads(docker(cfg["scope"], "image", "inspect", str(target_image)))[0]
        labels = target_metadata["Config"].get("Labels") or {}
        current_format = (
            int(
                docker(
                    cfg["scope"],
                    "exec",
                    resource["Id"],
                    "python",
                    "-c",
                    "import json,pathlib;p=pathlib.Path('/var/lib/forge/runtime-format.json');"
                    "print(json.loads(p.read_text())['version'] if p.exists() else 1)",
                )
            )
            if resource["State"]["Running"]
            else 2
        )
        if (
            not int(labels.get("com.forge.storage-read-min", "1"))
            <= current_format
            <= int(labels.get("com.forge.storage-read-max", "1"))
        ):
            raise CliError(
                "Runtime cannot read current worker storage; restore a compatible backup instead"
            )
        receipt = directory / "runtime-operation.json"
        if receipt.exists():
            raise CliError(
                "A runtime operation needs reconciliation; inspect runtime-operation.json"
            )
        operation = quiesce(cfg, resource) if resource["State"]["Running"] else None
        original = resource["Name"].lstrip("/")
        retained = original + "-retained-" + uuid.uuid4().hex[:12]
        write_private(
            receipt,
            {
                "action": "rollback" if rollback else "upgrade",
                "resource_id": resource["Id"],
                "image": image,
                "retained_name": retained,
                "maintenance_intent": operation,
            },
        )
        if resource["State"]["Running"]:
            docker(cfg["scope"], "stop", "--time", "30", resource["Id"])
        docker(cfg["scope"], "rename", resource["Id"], retained)
        if old is not None:
            docker(cfg["scope"], "rename", old["Id"], original)
            docker(cfg["scope"], "start", old["Id"])
            updated, image = old["Id"], old["Image"]
        else:
            owner_labels = resource["Config"]["Labels"]
            observation = deploy(
                {
                    "schema_version": "1.0.0",
                    "worker_id": cfg["worker"],
                    "repository_id": owner_labels["com.forge.repository"],
                    "scope": cfg["scope"],
                    "action": "provision",
                    "image": {"id": image},
                    "data_volume": volume(resource),
                    "ssh_public_key": (directory / "id_ed25519.pub").read_text().strip(),
                }
            )
            updated = observation["resource_id"]
        state.update(
            resource_id=updated,
            image={
                "id": image,
                "platform": f"{target_metadata['Os']}/{target_metadata['Architecture']}",
                **(
                    {
                        "runtime_digest": labels["com.forge.runtime"],
                        "reference": "forge-worker:" + labels["com.forge.runtime"][:24],
                    }
                    if labels.get("com.forge.runtime")
                    else {}
                ),
            },
            previous_runtime={
                "resource_id": resource["Id"],
                "image": resource["Image"],
                "volume": volume(resource),
                "name": retained,
            },
        )
        write_private(directory / "worker.json", state)
        import time

        deadline = time.monotonic() + 90
        while True:
            try:
                state_probe(cfg, {"Id": updated})
                break
            except (ValueError, OSError):
                if time.monotonic() >= deadline:
                    raise CliError(
                        "Replacement runtime is unhealthy; "
                        "inspect retained runtime and operation intent"
                    )
                time.sleep(1)
        if operation:
            resume(cfg, updated, operation)
        receipt.rename(directory / ("runtime-operation-" + uuid.uuid4().hex + ".json"))
        return {
            "resource_id": updated,
            "image": image,
            "retained_resource": resource["Id"],
            "volume": volume(resource),
            "reconnect": "forge launch cloud",
        }


def configure_github_app(
    root: Path, app_id: str, installation_id: str, private_key: Path
) -> dict[str, Any]:
    """Install an operator-supplied App identity into coordinator-only persistent storage."""
    import base64

    from .github_auth import origin

    if not app_id.isdigit() or not installation_id.isdigit():
        raise CliError("GitHub App and installation IDs must be numeric")
    target = origin(root)
    if target is None:
        raise CliError("GitHub App configuration requires a github.com origin")
    if (
        private_key.is_symlink()
        or not private_key.is_file()
        or private_key.stat().st_mode & 0o077
        or private_key.stat().st_size > 16384
    ):
        raise CliError("App private key must be a private regular PEM file (mode 0600)")
    from cryptography.hazmat.primitives.asymmetric.rsa import RSAPrivateKey
    from cryptography.hazmat.primitives.serialization import load_pem_private_key

    secret = private_key.read_bytes()
    parsed = load_pem_private_key(secret, password=None)
    if not isinstance(parsed, RSAPrivateKey) or parsed.key_size < 2048:
        raise CliError("GitHub App requires an RSA private key of at least 2048 bits")
    cfg, directory, _, resource = binding(root)
    with locked(directory):
        idle(cfg, resource)
        packet = {
            "config": {
                "app_id": app_id,
                "installation_id": installation_id,
                "repository": target[1],
            },
            "key": base64.b64encode(secret).decode(),
        }
        program = (
            "import base64,json,os,pathlib,sys;from forge_cli.file_records import write;"
            "d=pathlib.Path('/var/lib/forge/config');assert not d.is_symlink();"
            "d.mkdir(exist_ok=True);d.chmod(0o755);v=json.load(sys.stdin);"
            "p=d/'github-app.pem';assert not p.is_symlink();"
            "t=d/'github-app-new.pem';f=os.open(t,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600);"
            "os.write(f,base64.b64decode(v['key']));os.fsync(f);os.close(f);"
            "os.chown(t,1000,1000);t.replace(p);write(d/'github-app.json',v['config']);"
            "os.chown(d/'github-app.json',1000,1000)"
        )
        result = subprocess.run(
            [
                "docker",
                "--context",
                cfg["scope"],
                "exec",
                "-i",
                resource["Id"],
                "python",
                "-c",
                program,
            ],
            input=json.dumps(packet).encode(),
            capture_output=True,
            timeout=30,
            check=False,
        )
        if result.returncode:
            raise CliError("GitHub App secret installation failed; inspect private native state")
        verify = (
            "from pathlib import Path;from forge_cli.github_app import configure;"
            "from forge_cli.github_auth import GitHubAuth;"
            "r=Path('/var/lib/forge/work/project');configure(r);"
            "assert GitHubAuth(r).check()['state']=='authenticated'"
        )
        docker(
            cfg["scope"],
            "exec",
            "--user",
            "forge",
            "--env",
            "FORGE_CLOUD_WORKER_ID=" + cfg["worker"],
            resource["Id"],
            "python",
            "-c",
            verify,
        )
    return {
        "configured": True,
        "repository": target[1],
        "authentication": "github_app",
        "permissions": ["contents:write", "pull_requests:write"],
        "credentials_transferred_to_tasks": False,
    }
