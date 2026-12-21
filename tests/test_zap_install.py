"""Scanner provisioning integrity and extraction boundaries with controlled archive bytes."""

import hashlib
import importlib.util
import io
import tarfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


def test_pinned_scanner_verifies_bytes_before_extraction(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A correct archive installs; changed bytes and parent traversal never produce a launcher."""
    spec = importlib.util.spec_from_file_location("zap_install", ROOT / "scripts/install_zap.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    source = tmp_path / "source.tar.gz"
    with tarfile.open(source, "w:gz") as archive:
        data = b"#!/bin/sh\nexit 0\n"
        member = tarfile.TarInfo(f"ZAP_{module.VERSION}/zap.sh")
        member.mode = 0o755
        member.size = len(data)
        archive.addfile(member, io.BytesIO(data))
    monkeypatch.setattr(module, "URL", source.as_uri())
    monkeypatch.setattr(module, "SHA256", hashlib.sha256(source.read_bytes()).hexdigest())
    installed = module.install(tmp_path / "valid")
    assert installed.read_bytes() == data
    assert not (tmp_path / "valid/download.tar.gz").exists()
    monkeypatch.setattr(module, "SHA256", "0" * 64)
    with pytest.raises(ValueError, match="checksum"):
        module.install(tmp_path / "corrupt")
    assert not list((tmp_path / "corrupt").rglob("zap.sh"))
    with tarfile.open(source, "w:gz") as archive:
        member = tarfile.TarInfo("../outside.keep")
        member.size = 1
        archive.addfile(member, io.BytesIO(b"x"))
    monkeypatch.setattr(module, "SHA256", hashlib.sha256(source.read_bytes()).hexdigest())
    with pytest.raises(tarfile.FilterError):
        module.install(tmp_path / "unsafe")
    assert not (tmp_path / "outside.keep").exists()


# @forge:test_case
# id: ci_scanner_install_integrity
# name: CI scanner provisioning boundaries
# description: Install controlled archived bytes with the pinned digest contract, reject
#   a wrong digest before extraction and reject parent traversal through the standard
#   tar data filter.
# symbol: test_pinned_scanner_verifies_bytes_before_extraction
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:install_ci_zap
#   types:
#   - unit.happy
#   - unit.negative
#   description: Verify byte integrity, expected launcher presence, archive cleanup and
#     traversal rejection without substituting live scan acceptance.
# @forge:end
