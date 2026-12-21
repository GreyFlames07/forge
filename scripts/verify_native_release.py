"""Validate the exact native publication set before uploading a draft GitHub release."""

import argparse
import hashlib
import json
import re
from pathlib import Path

from forge_cli.installation import Release

PLATFORMS = ("darwin-arm64", "darwin-x86_64", "linux-arm64", "linux-x86_64")


def validate_native_release(directory: Path, tag: str) -> list[Path]:
    """Require all platform manifests, matching versions and verified archive bytes."""
    if not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        raise ValueError("Expected a stable vMAJOR.MINOR.PATCH release tag")
    if directory.is_symlink() or not directory.is_dir():
        raise ValueError("Expected an owned native release directory")
    version = tag[1:]
    expected = {
        name
        for platform in PLATFORMS
        for name in (f"{platform}.txt", f"forge-{version}-{platform}.tar.gz")
    }
    files = sorted(directory.iterdir())
    if {path.name for path in files} != expected:
        raise ValueError("Native release must contain exactly four manifests and four archives")
    if any(path.is_symlink() or not path.is_file() for path in files):
        raise ValueError("Native release assets must be regular files, never links or directories")
    for platform in PLATFORMS:
        manifest = directory / f"{platform}.txt"
        if manifest.stat().st_size > 4096:
            raise ValueError("Native release manifest exceeds its size limit")
        release = Release.parse(manifest.read_text(), platform)
        if release.version != version:
            raise ValueError("Native release manifest version does not match the tag")
        with (directory / release.filename).open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != release.sha256:
            raise ValueError(f"Native release checksum mismatch for {platform}")
    return files


def main() -> None:
    """Print validated asset names; publication remains owned by GitHub CLI and approvals."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--tag", required=True)
    args = parser.parse_args()
    try:
        assets = validate_native_release(args.directory, args.tag)
    except (ValueError, OSError) as error:
        parser.exit(1, f"Native release rejected: {error}\n")
    print(json.dumps({"tag": args.tag, "assets": [path.name for path in assets]}))


if __name__ == "__main__":
    main()

# @forge:code
# id: verify_native_release
# name: Verify Native Release Publication
# description: Require exactly the four native platform archives and their bounded manifests;
#   verify tag coordinates and actual checksums before a release can be published.
# component: component:repository_release_tools
# symbol: validate_native_release
# verification:
#   required: []
# @forge:end
