"""Run Forge's configured native checks; CI and developers use the same inventory."""

import argparse
import json
import subprocess
import sys
from pathlib import Path


def main() -> int:
    """Dispatch exact argument arrays without shell interpolation or source imports."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "checks", nargs="*", help="Check IDs from .forge/checks.yaml; omit to run all"
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="Print selected check definitions without running them",
    )
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    inventory = json.loads((root / ".forge/checks.yaml").read_text())
    selected = args.checks or [
        name
        for name, check in inventory["checks"].items()
        if args.list or check.get("default", True)
    ]
    if set(selected) - inventory["checks"].keys():
        parser.error("Choose check IDs from .forge/checks.yaml")
    if args.list:
        print(
            json.dumps(
                {
                    "version": inventory["version"],
                    "checks": {key: inventory["checks"][key] for key in selected},
                },
                indent=2,
            )
        )
        return 0
    failed = False
    for key in selected:
        check = inventory["checks"][key]
        print("Running product check: " + key, flush=True)
        try:
            result = subprocess.run(
                check["command"],
                cwd=root / check.get("cwd", "."),
                timeout=check.get("timeout_seconds", 7200),
                check=False,
            )
            failed |= result.returncode != 0
        except (OSError, subprocess.TimeoutExpired) as error:
            print(f"Native check {key} could not complete: {error}", file=sys.stderr)
            failed = True
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
# @forge:code
# id: run_native_product_checks
# name: Native product check inventory
# description: Run the repository-owned native check inventory during development
#   and CI.
# component: component:repository_release_tools
# verification:
#   required: []
# @forge:end
