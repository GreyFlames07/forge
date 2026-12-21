"""Cold-host recovery uses authenticated archives and explicit, replay-safe activation."""

import io
import json
import secrets
import tarfile
from pathlib import Path
from typing import Any

import pytest

from forge_cli import cloud_recovery
from forge_cli.common import CliError, read_object

IMAGE = "sha256:" + "a" * 64


def backup(tmp_path: Path, worker: str = "fixture", repository: str = "repo") -> tuple[Path, Path]:
    """Create a real encrypted, minimal worker archive with a private external key."""
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w:gz") as archive:
        for name, value in {
            "identity.json": {"worker_id": worker, "repository_id": repository, "protocol": 1},
            "runtime-format.json": {"version": 2},
        }.items():
            data = json.dumps(value).encode()
            item = tarfile.TarInfo("./" + name)
            item.size = len(data)
            archive.addfile(item, io.BytesIO(data))
    # The helper authenticates a generic header. Match this test's native worker identity.
    import struct

    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    from forge_cli.cloud_ops import MAGIC

    secret = secrets.token_bytes(32)
    key = tmp_path / "recovery.key"
    key.write_bytes(secret)
    key.chmod(0o600)
    header = json.dumps({"worker_id": worker, "repository_id": repository, "image": IMAGE}).encode()
    nonce = secrets.token_bytes(12)
    cipher = Cipher(algorithms.AES(secret), modes.GCM(nonce)).encryptor()
    cipher.authenticate_additional_data(header)
    source = tmp_path / "worker.enc"
    source.write_bytes(
        MAGIC
        + struct.pack("!I", len(header))
        + header
        + nonce
        + cipher.update(raw.getvalue())
        + cipher.finalize()
        + cipher.tag
    )
    return source, key


def authority(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    """Substitute only infrastructure/SSH, retaining real encrypted files and receipts."""
    cfg = {
        "worker": "fixture",
        "scope": "desktop-linux",
        "platform": "linux/arm64",
        "authority": ".forge/scripts/worker.sh",
    }
    script = tmp_path / cfg["authority"]
    script.parent.mkdir(parents=True)
    script.write_text("native Docker authority fixture")
    monkeypatch.setattr(cloud_recovery, "configuration", lambda root: cfg)
    monkeypatch.setattr(cloud_recovery, "project_record", lambda repo: {"repository_id": "repo"})
    monkeypatch.setattr(cloud_recovery, "home", lambda: tmp_path / "client")
    monkeypatch.setattr(cloud_recovery, "load_image", lambda *args: None)

    def build(*args: Any) -> dict[str, str]:
        state["builds"] += 1
        return {"id": IMAGE}

    monkeypatch.setattr(cloud_recovery, "build_image", build)
    state: dict[str, Any] = {"resource": None, "creates": 0, "deploys": 0, "builds": 0}

    def docker(scope: str, *args: str) -> str:
        if args[:2] == ("image", "inspect"):
            return json.dumps(
                [
                    {
                        "Os": "linux",
                        "Architecture": "arm64",
                        "Config": {
                            "Labels": {
                                "com.forge.storage-read-min": "1",
                                "com.forge.storage-read-max": "2",
                                "com.forge.runtime": "b" * 64,
                                "com.forge.recovery-hold": "1",
                            }
                        },
                    }
                ]
            )
        if args[:2] == ("volume", "create"):
            state["creates"] += 1
            state["volume"] = args[-1]
            state["labels"] = dict(
                args[i + 1].split("=", 1) for i, arg in enumerate(args) if arg == "--label"
            )
            return args[-1]
        if args[:2] == ("volume", "inspect"):
            return json.dumps([{"Name": state["volume"], "Labels": state["labels"]}])
        pytest.fail("Unexpected infrastructure call: " + repr(args))

    def deploy(packet: dict[str, Any]) -> dict[str, Any]:
        state["deploys"] += 1
        state["resource"] = {
            "Id": "recovered",
            "Image": IMAGE,
            "Mounts": [
                {"Type": "volume", "Name": packet["data_volume"], "Destination": "/var/lib/forge"}
            ],
        }
        return {
            "state": "running",
            "resource_id": "recovered",
            "worker_id": "fixture",
            "repository_id": "repo",
        }

    monkeypatch.setattr(cloud_recovery, "docker", docker)
    monkeypatch.setattr(cloud_recovery, "lookup", lambda *args: state["resource"])
    monkeypatch.setattr(cloud_recovery, "deploy", deploy)
    monkeypatch.setattr(cloud_recovery, "extract", lambda *args: None)
    monkeypatch.setattr(cloud_recovery, "recovery_hold", lambda *args: None)
    monkeypatch.setattr(cloud_recovery, "release_hold", lambda *args: None)
    monkeypatch.setattr(
        cloud_recovery,
        "observation",
        lambda *args: {
            "state": "running",
            "resource_id": "recovered",
            "worker_id": "fixture",
            "repository_id": "repo",
        },
    )
    monkeypatch.setattr(
        cloud_recovery,
        "inspect_volume",
        lambda *args: {
            "worker_id": "fixture",
            "repository_id": "repo",
            "seeded": True,
            "project_repository_id": "repo",
            "active_sessions": 0,
        },
    )
    monkeypatch.setattr(
        cloud_recovery,
        "connect",
        lambda *args: {
            "url": "http://127.0.0.1:12345/?page=Work",
            "local_port": 12345,
            "tunnel_pid": 42,
        },
    )
    return state


# @forge:test_case
# id: cold_worker_recovery_activation
# name: Cold Worker Recovery Activation
# symbol: test_cold_activation_and_resume_preserve_one_restored_volume
# description: Use real authenticated archives and durable receipts with substituted Docker/SSH;
#   resume known activation without duplicating a volume or replacing an existing worker.
# verifies:
# - criterion: criterion:cloud_worker_recovery
#   description: Recover without old worker/client state, reject occupied targets and resume safely.
# @forge:end
@pytest.mark.parametrize("interrupted", [False, True])
@pytest.mark.parametrize("choice", [None, "current"])
def test_cold_activation_and_resume_preserve_one_restored_volume(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, interrupted: bool, choice: str | None
) -> None:
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path)
    if interrupted:
        original = cloud_recovery.connect
        monkeypatch.setattr(
            cloud_recovery,
            "connect",
            lambda *args: (_ for _ in ()).throw(CliError("SSH interrupted")),
        )
        with pytest.raises(CliError, match="SSH interrupted"):
            cloud_recovery.restore(tmp_path, source, key, activate=True, image=choice)
        monkeypatch.setattr(cloud_recovery, "connect", original)
    result = cloud_recovery.restore(tmp_path, source, key, activate=True, image=choice)
    assert state["builds"] == (1 if choice == "current" else 0)
    assert result["activated"] and result["resource_id"] == "recovered"
    assert state["creates"] == state["deploys"] == 1
    record = next((tmp_path / "client/cloud").glob("*/worker.json"))
    saved = read_object(record)
    assert saved["phase"] == "ready" and saved["resource_id"] == "recovered"
    assert saved["image"]["runtime_digest"] == "b" * 64
    assert record.stat().st_mode & 0o077 == 0
    assert saved["local_port"] == 12345
    assert not (record.parent / "recovery-operation.json").exists()


@pytest.mark.parametrize(
    "failure", ["wrong_key", "wrong_identity", "occupied", "incompatible_image"]
)
def test_cold_recovery_rejects_before_resource_creation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, failure: str
) -> None:
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path, repository="foreign" if failure == "wrong_identity" else "repo")
    if failure == "wrong_key":
        key.write_bytes(secrets.token_bytes(32))
    if failure == "occupied":
        state["resource"] = {"Id": "existing"}
    if failure == "incompatible_image":
        monkeypatch.setattr(
            cloud_recovery,
            "docker",
            lambda *args: json.dumps(
                [
                    {
                        "Os": "linux",
                        "Architecture": "arm64",
                        "Config": {"Labels": {"com.forge.storage-read-max": "1"}},
                    }
                ]
            ),
        )
    with pytest.raises(CliError):
        cloud_recovery.restore(tmp_path, source, key, activate=True)
    assert state["creates"] == state["deploys"] == 0


def test_uncertain_extraction_is_not_replayed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path)
    monkeypatch.setattr(
        cloud_recovery,
        "extract",
        lambda *args: (_ for _ in ()).throw(CliError("Native extraction interrupted")),
    )
    with pytest.raises(CliError, match="extraction interrupted"):
        cloud_recovery.restore(tmp_path, source, key, activate=True)
    with pytest.raises(CliError, match="uncertain"):
        cloud_recovery.restore(tmp_path, source, key, activate=True)
    assert state["creates"] == 1 and state["deploys"] == 0


def test_restore_without_activation_needs_no_existing_binding(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Offline restore never provisions a worker or installs a connection record."""
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path)
    result = cloud_recovery.restore(tmp_path, source, key)
    assert not result["activated"] and result["current_resource_unchanged"] is None
    assert state["creates"] == 1 and state["deploys"] == 0
    assert not list((tmp_path / "client").rglob("worker.json"))


@pytest.mark.parametrize("invalid", ["queued", "foreign_project", "foreign_volume"])
def test_restored_state_is_verified_before_activation(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, invalid: str
) -> None:
    """Authenticated bytes alone cannot authorize queued jobs or foreign state."""
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path)
    original = cloud_recovery.inspect_volume

    def inspect(*args: Any) -> dict[str, Any]:
        value = original(*args)
        if invalid == "queued":
            value["active_sessions"] = 1
        if invalid == "foreign_project":
            value["project_repository_id"] = "foreign"
        return value

    monkeypatch.setattr(cloud_recovery, "inspect_volume", inspect)
    if invalid == "foreign_volume":
        native = cloud_recovery.docker

        def docker(scope: str, *args: str) -> str:
            value = native(scope, *args)
            if args[:2] == ("volume", "inspect"):
                rows = json.loads(value)
                rows[0]["Labels"]["com.forge.recovery"] = "foreign"
                return json.dumps(rows)
            return value

        monkeypatch.setattr(cloud_recovery, "docker", docker)
    with pytest.raises(CliError):
        cloud_recovery.restore(tmp_path, source, key, activate=True)
    assert state["deploys"] == 0


def test_current_runtime_is_packaged_only_after_backup_authentication(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A cold client can package its installed runtime without the old image cache."""
    state = authority(tmp_path, monkeypatch)
    source, key = backup(tmp_path)
    built = []

    def build(root: Path, platform: str) -> dict[str, str]:
        built.append(platform)
        return {"id": IMAGE}

    monkeypatch.setattr(cloud_recovery, "build_image", build)
    wrong = tmp_path / "wrong.key"
    wrong.write_bytes(secrets.token_bytes(32))
    wrong.chmod(0o600)
    with pytest.raises(CliError):
        cloud_recovery.restore(tmp_path, source, wrong, True, "current")
    assert not built and state["creates"] == 0
    result = cloud_recovery.restore(tmp_path, source, key, True, "current")
    assert result["activated"] and built == ["linux/arm64"]
