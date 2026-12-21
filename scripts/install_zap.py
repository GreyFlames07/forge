"""Install one pinned official ZAP distribution into an explicit new CI tooling directory."""

import argparse
import hashlib
import shutil
import tarfile
import urllib.request
from pathlib import Path

VERSION = "2.17.1"
URL = f"https://github.com/zaproxy/zaproxy/releases/download/v{VERSION}/ZAP_{VERSION}_Linux.tar.gz"
SHA256 = "422ef5424c291a6ed7154894e83df3f4e6fbad511465c0ceaf0fc47b0eb24a58"


def install(destination: Path) -> Path:
    """Verify the pinned archive before extracting it into a caller-owned new directory."""
    destination.mkdir(parents=True, exist_ok=False)
    download = destination / "download.tar.gz"
    try:
        with urllib.request.urlopen(URL, timeout=120) as response, download.open("wb") as output:
            shutil.copyfileobj(response, output)
        with download.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != SHA256:
            raise ValueError("ZAP archive checksum mismatch")
        with tarfile.open(download) as archive:
            archive.extractall(destination, filter="data")
        executable = destination / f"ZAP_{VERSION}/zap.sh"
        if not executable.is_file():
            raise ValueError("Pinned ZAP distribution has no launcher")
        return executable
    finally:
        download.unlink(missing_ok=True)


def main() -> None:
    """Print the resolved launcher for CI environment configuration; publish nothing."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    print(install(args.destination.resolve()))


if __name__ == "__main__":
    main()

# @forge:code
# id: install_ci_zap
# name: Install pinned CI scanner
# description: Download the pinned official ZAP archive, verify its checksum and safely
#   extract it into a new explicit tooling directory without changing Forge runtime dependencies.
# component: component:repository_release_tools
# symbol: install
# verification:
#   required: []
# @forge:end
