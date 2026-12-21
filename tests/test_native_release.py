"""Publication accepts exactly the four verified native bundles and their manifests."""

import hashlib
import importlib.util
from pathlib import Path

import pytest

SPEC = importlib.util.spec_from_file_location(
    "verify_native_release",
    Path(__file__).resolve().parents[1] / "scripts/verify_native_release.py",
)
assert SPEC and SPEC.loader
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


def native_files(root: Path) -> None:
    """Provide controlled bytes for publication integrity, not native runtime acceptance."""
    root.mkdir()
    for platform in release.PLATFORMS:
        archive = root / f"forge-4.0.4-{platform}.tar.gz"
        archive.write_bytes(b"controlled native artifact: " + platform.encode())
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        (root / f"{platform}.txt").write_text(f"4.0.4\n{archive.name}\n{digest}\n")


def test_complete_native_assets(tmp_path: Path) -> None:
    """Accept all eight correctly named, checksummed files in stable order."""
    root = tmp_path / "release"
    native_files(root)
    files = release.validate_native_release(root, "v4.0.4")
    assert len(files) == 8
    assert [path.name for path in files] == sorted(path.name for path in root.iterdir())


@pytest.mark.parametrize(
    "fault", ["missing", "extra", "checksum", "version", "filename", "oversized", "symlink"]
)
def test_reject_native_publication_faults(tmp_path: Path, fault: str) -> None:
    """Reject partial, mixed, tampered or evidence-contaminated asset collections."""
    root = tmp_path / "release"
    native_files(root)
    manifest = root / "darwin-arm64.txt"
    archive = root / "forge-4.0.4-darwin-arm64.tar.gz"
    if fault == "missing":
        manifest.unlink()
    elif fault == "extra":
        (root / "test-report.json").write_text("must never publish test evidence")
    elif fault == "checksum":
        archive.write_bytes(b"changed after verification")
    elif fault == "version":
        manifest.write_text(manifest.read_text().replace("4.0.4", "4.0.3"))
    elif fault == "filename":
        manifest.write_text(manifest.read_text().replace(archive.name, "../outside.tar.gz"))
    elif fault == "oversized":
        manifest.write_text("x" * 4097)
    else:
        outside = tmp_path / "outside"
        archive.rename(outside)
        archive.symlink_to(outside)
    with pytest.raises(ValueError):
        release.validate_native_release(root, "v4.0.4")


@pytest.mark.parametrize("tag", ["4.0.4", "v4.0", "v4.0.4-rc.1", "../v4.0.4"])
def test_reject_nonstable_tags(tmp_path: Path, tag: str) -> None:
    """Require a canonical stable tag rather than publishing prerelease or path-like identities."""
    root = tmp_path / "release"
    native_files(root)
    with pytest.raises(ValueError, match="stable"):
        release.validate_native_release(root, tag)


# @forge:test_case
# id: native_publication_integrity
# name: Native publication asset boundaries
# description: Validate controlled platform artifacts and reject missing, extra, mismatched,
#   oversized, redirected and modified files before any GitHub publication. Actual native
#   runtime acceptance is owned separately by the four-platform install workflow.
# locator: file
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:verify_native_release
#   types: [unit.happy, unit.negative]
#   description: Enforce the exact publication set, tag identity and actual byte checksums.
# @forge:end
