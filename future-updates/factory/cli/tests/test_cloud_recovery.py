"""Authenticated encrypted recovery and archive extraction boundary regressions."""

import io
import json
import secrets
import struct
import tarfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

from forge_cli.cloud_ops import MAGIC, decrypt, key, validate_archive
from forge_cli.common import CliError


def encrypted(path: Path, secret: bytes, content: bytes) -> None:
    """Create a format-compatible fixture with real authenticated encryption."""
    header = json.dumps({"worker_id": "fixture", "repository_id": "fixture"}).encode()
    nonce = secrets.token_bytes(12)
    encryptor = Cipher(algorithms.AES(secret), modes.GCM(nonce)).encryptor()
    encryptor.authenticate_additional_data(header)
    path.write_bytes(
        MAGIC
        + struct.pack("!I", len(header))
        + header
        + nonce
        + encryptor.update(content)
        + encryptor.finalize()
        + encryptor.tag
    )


# @forge:test_case
# id: authenticated_worker_recovery
# symbol: test_backup_authenticates_contents_and_metadata_before_extraction
# name: Authenticated Worker Recovery
# description: Encrypt real fixture bytes and verify exact readback, rejection of altered
#   ciphertext/wrong keys and unsafe archive extraction paths before resource creation.
# verifies:
# - criterion: criterion:cloud_worker_recovery
#   description: Backups authenticate identity and contents before extraction into a fresh volume.
# @forge:end
def test_backup_authenticates_contents_and_metadata_before_extraction(tmp_path: Path) -> None:
    secret = secrets.token_bytes(32)
    backup = tmp_path / "backup"
    encrypted(backup, secret, b"private fixture contents")
    output = tmp_path / "plain"
    assert decrypt(backup, output, secret)["worker_id"] == "fixture"
    assert output.read_bytes() == b"private fixture contents"
    assert output.stat().st_mode & 0o077 == 0
    with pytest.raises(CliError, match="authentication failed"):
        decrypt(backup, tmp_path / "wrong-key", secrets.token_bytes(32))
    raw = bytearray(backup.read_bytes())
    raw[-20] ^= 1
    backup.write_bytes(raw)
    with pytest.raises(CliError, match="authentication failed"):
        decrypt(backup, tmp_path / "altered", secret)


@pytest.mark.parametrize("name", ["../escape", "/absolute", "source/../../escape"])
def test_archive_paths_cannot_escape_fresh_restore_volume(tmp_path: Path, name: str) -> None:
    path = tmp_path / "unsafe.tar"
    with tarfile.open(path, "w") as archive:
        member = tarfile.TarInfo(name)
        member.size = 4
        archive.addfile(member, io.BytesIO(b"data"))
    with pytest.raises(CliError, match="Unsafe archive"):
        validate_archive(path)


def test_archive_cannot_write_through_an_earlier_symlink(tmp_path: Path) -> None:
    path = tmp_path / "unsafe.tar"
    with tarfile.open(path, "w") as archive:
        link = tarfile.TarInfo("source")
        link.type = tarfile.SYMTYPE
        link.linkname = "/outside"
        archive.addfile(link)
        archive.addfile(tarfile.TarInfo("source/escape"))
    with pytest.raises(CliError, match="Unsafe archive"):
        validate_archive(path)


def test_recovery_key_permissions_and_length_are_enforced(tmp_path: Path) -> None:
    path = tmp_path / "key"
    path.write_bytes(secrets.token_bytes(32))
    path.chmod(0o644)
    with pytest.raises(CliError, match="private"):
        key(path)
    path.chmod(0o600)
    assert len(key(path)) == 32
    path.write_bytes(b"weak")
    with pytest.raises(CliError, match="32"):
        key(path)


# @forge:test_case
# id: worker_upgrade_metadata_identity
# name: Worker Upgrade Metadata Identity
# symbol: test_upgrade_records_target_image_metadata
# description: Substitute Docker authority responses while exercising durable client records;
#   record the selected runtime digest rather than the retained container's prior digest.
# verifies:
# - criterion: criterion:cloud_worker_recovery
#   description: Upgrade bookkeeping identifies the actual selected immutable runtime.
# @forge:end
def test_upgrade_records_target_image_metadata(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from forge_cli import cloud_ops
    from forge_cli.common import read_object

    selected = "sha256:" + "b" * 64
    old_runtime, target_runtime = "a" * 64, "c" * 64
    cfg = {"worker": "fixture", "scope": "fixture-context"}
    directory = tmp_path / "client"
    directory.mkdir()
    (directory / "id_ed25519.pub").write_text("public-fixture-only")
    state = {"resource_id": "old", "image": {"id": "sha256:" + "d" * 64}}
    resource = {
        "Id": "old",
        "Name": "/forge-fixture",
        "Image": state["image"]["id"],
        "State": {"Running": True},
        "Config": {
            "Labels": {
                "com.forge.worker": "fixture",
                "com.forge.repository": "repo",
                "com.forge.runtime": old_runtime,
            }
        },
        "Mounts": [{"Type": "volume", "Name": "owned-volume", "Destination": "/var/lib/forge"}],
    }
    metadata = {
        "Os": "linux",
        "Architecture": "arm64",
        "Config": {
            "Labels": {"com.forge.runtime": target_runtime, "com.forge.storage-read-max": "2"}
        },
    }
    monkeypatch.setattr(cloud_ops, "binding", lambda root: (cfg, directory, state, resource))
    monkeypatch.setattr(cloud_ops, "idle", lambda *args: None)
    monkeypatch.setattr(cloud_ops, "load_image", lambda *args: None)
    monkeypatch.setattr(cloud_ops, "quiesce", lambda *args: "owned-operation")
    monkeypatch.setattr(cloud_ops, "resume", lambda *args: None)
    monkeypatch.setattr(cloud_ops, "state_probe", lambda *args: {})

    def docker(scope: str, *args: str) -> str:
        if args[:2] == ("image", "inspect"):
            return json.dumps([metadata])
        if args[0] == "exec":
            return "2"
        assert args[0] in {"stop", "rename"}
        return ""

    def deploy(packet: dict) -> dict:
        assert packet["image"]["id"] == selected
        assert packet["data_volume"] == "owned-volume"
        return {"resource_id": "new"}

    monkeypatch.setattr(cloud_ops, "docker", docker)
    monkeypatch.setattr(cloud_ops, "deploy", deploy)
    cloud_ops.replace(tmp_path, selected)
    saved = read_object(directory / "worker.json")
    assert saved["image"] == {
        "id": selected,
        "platform": "linux/arm64",
        "runtime_digest": target_runtime,
        "reference": "forge-worker:" + target_runtime[:24],
    }
    assert saved["previous_runtime"]["image"] == resource["Image"]


@pytest.mark.parametrize("unsafe", ["symlink", "replaced", "safe"])
def test_archive_hardlinks_only_reference_prior_regular_files(tmp_path: Path, unsafe: str) -> None:
    """Hardlinks may preserve data, but cannot resolve through archive symlinks."""
    path = tmp_path / "hardlinks.tar"
    with tarfile.open(path, "w") as archive:
        if unsafe == "replaced":
            archive.addfile(tarfile.TarInfo("target"))
        target = tarfile.TarInfo("target")
        target.type = tarfile.SYMTYPE if unsafe != "safe" else tarfile.REGTYPE
        if unsafe != "safe":
            target.linkname = "/outside"
        archive.addfile(target)
        alias = tarfile.TarInfo("alias")
        alias.type = tarfile.LNKTYPE
        alias.linkname = "target"
        archive.addfile(alias)
    if unsafe != "safe":
        with pytest.raises(CliError, match="hardlink"):
            validate_archive(path)
    else:
        validate_archive(path)


def test_archive_rejects_special_files(tmp_path: Path) -> None:
    """Cold recovery never materializes devices or FIFOs from an archive."""
    path = tmp_path / "device.tar"
    with tarfile.open(path, "w") as archive:
        member = tarfile.TarInfo("device")
        member.type = tarfile.CHRTYPE
        member.devmajor = 1
        member.devminor = 3
        archive.addfile(member)
    with pytest.raises(CliError, match="special"):
        validate_archive(path)
