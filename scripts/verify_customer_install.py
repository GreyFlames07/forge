"""Verify native installation directly through repository tooling, without factory dispatch."""

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path


def verify(output: Path) -> None:
    """Build a real native release and run the connected website/lifecycle acceptance journey."""
    output.mkdir(parents=True, exist_ok=False)
    repository = Path(__file__).resolve().parents[1]
    env = {
        key: value for key, value in os.environ.items() if not key.startswith("FORGE_")
    }
    env.update(
        FORGE_INSTALL_E2E="1",
        FORGE_SITE_BASE="/forge/",
        FORGE_CUSTOMER_RELEASE_DIR=str(output / "release"),
        FORGE_INSTALL_ARTIFACTS=str(output / "browser"),
    )
    for command in (
        ["make", "cli-build", "marketing-build"],
        [
            sys.executable,
            "scripts/build_customer_release.py",
            "--output",
            str(output / "release"),
        ],
        [
            sys.executable,
            "-m",
            "pytest",
            "packages/cli/tests/test_customer_install_e2e.py",
            "-q",
        ],
    ):
        subprocess.run(command, cwd=repository, env=env, check=True, timeout=1200)


def main() -> None:
    """Keep optional native build artifacts in an explicit new directory."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output:
        verify(args.output.resolve())
    else:
        with tempfile.TemporaryDirectory(
            prefix="forge-native-acceptance-"
        ) as temporary:
            verify(Path(temporary) / "artifacts")


if __name__ == "__main__":
    main()
# @forge:code
# id: verify_native_architecture_install
# name: Native architecture product installation
# description: Build and verify native installation through repository-owned tests
#   and browser tooling.
# component: component:repository_release_tools
# verification:
#   required: []
# @forge:end
