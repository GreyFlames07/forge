"""Collect internal verification wheels and checksums without public download claims."""

import argparse
import hashlib
import json
import re
import shutil
import zipfile
from pathlib import Path


def prepare(root: Path, destination: Path, repository: str, tag: str) -> dict[str, object]:
    """Create release artifacts; never publish them or overwrite a release directory."""
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+", repository):
        raise ValueError("Invalid release repository")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", tag):
        raise ValueError("Invalid release tag")
    wheels = []
    for package in ("model", "cli"):
        found = list((root / "packages" / package / "dist").glob("*.whl"))
        if len(found) != 1:
            raise ValueError(f"Build exactly one {package} wheel before preparing a release")
        wheels.append(found[0])
    for wheel in wheels:
        with zipfile.ZipFile(wheel) as archive:
            if any(
                name.endswith("forge-model.json") or "/.env" in name for name in archive.namelist()
            ):
                raise ValueError("Release contains a repository snapshot or environment file")
    destination.mkdir(parents=True, exist_ok=False)
    checksums: dict[str, str] = {}
    for wheel in wheels:
        shutil.copyfile(wheel, destination / wheel.name)
        checksums[wheel.name] = hashlib.sha256(wheel.read_bytes()).hexdigest()
    (destination / "SHA256SUMS").write_text(
        "".join(f"{sha}  {name}\n" for name, sha in checksums.items())
    )
    manifest: dict[str, object] = {
        "version": 1,
        "repository": repository,
        "tag": tag,
        "purpose": "build-verification",
        "sha256": checksums,
    }
    (destination / "release.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


def main() -> None:
    """Prepare a local release directory from the existing verified package builds."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", required=True)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        result = prepare(
            Path(__file__).resolve().parents[1], args.output, args.repository, args.tag
        )
    except (ValueError, OSError) as error:
        parser.exit(1, f"Release preparation failed: {error}\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
# @forge:component
# id: repository_release_tools
# name: Repository Release Tools
# description: Prepare checksummed release artifacts, verify isolated wheels and synchronize
#   bundled CLI/model references from canonical sources.
# container: container:repository_tools
# responsibilities:
# - Prepare checksummed release artifacts, verify isolated wheels and synchronize
#   bundled CLI/model references from canonical sources.
# - Own native test and local-viewer startup scripts for external agents and CI.
# verification:
#   required: []
# @forge:end
# @forge:code
# id: prepare_release
# name: Prepare Release
# description: Collect internal verification wheels and checksums without advertising
#   unpublished package URLs; customer downloads are native platform bundles.
# component: component:repository_release_tools
# verification:
#   required: []
# @forge:end
