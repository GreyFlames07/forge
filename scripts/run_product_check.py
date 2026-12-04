"""Run Forge's configured native checks; CI and developers use the same inventory."""

import argparse
import json
import subprocess
from pathlib import Path


def main() -> int:
    """Dispatch exact argument arrays without shell interpolation or source imports."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checks", nargs="*")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    inventory = json.loads((root / ".forge/checks.yaml").read_text())
    selected = args.checks or list(inventory["checks"])
    if set(selected) - inventory["checks"].keys():
        parser.error("Choose check IDs from .forge/checks.yaml")
    failed = False
    for key in selected:
        check = inventory["checks"][key]
        print("Running product check: " + key, flush=True)
        result = subprocess.run(
            check["command"],
            cwd=root / check.get("cwd", "."),
            timeout=check.get("timeout_seconds", 7200),
            check=False,
        )
        failed |= result.returncode != 0
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
