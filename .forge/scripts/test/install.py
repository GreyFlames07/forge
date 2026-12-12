"""Build and execute the connected customer installer journey with genuine native reports."""

import json
import os
import subprocess
import sys
from pathlib import Path

from forge_cli.reports import normalize


def main() -> int:
    """Verify real loopback distribution, bundled runtime and durable customer readbacks."""
    request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
    output = Path(os.environ["FORGE_OUTPUT_DIR"])
    env = {
        key: value
        for key, value in os.environ.items()
        if key
        not in {
            "FORGE_INPUT",
            "FORGE_OUTPUT_DIR",
            "FORGE_RESULT",
            "FORGE_RUN_ID",
            "FORGE_ENVIRONMENT",
        }
    }
    commands = [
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
            "-o",
            "junit_family=xunit1",
            f"--junitxml={output / 'native.xml'}",
        ],
    ]
    env.update(
        FORGE_INSTALL_E2E="1",
        FORGE_SITE_BASE="/forge/",
        FORGE_CUSTOMER_RELEASE_DIR=str(output / "release"),
        FORGE_INSTALL_ARTIFACTS=str(output / "browser"),
    )
    code = 0
    with (output / "native.log").open("w") as log:
        for command in commands:
            code = subprocess.run(
                command,
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
                check=False,
                timeout=900,
            ).returncode
            if code:
                break
    tests = (
        normalize(output, [{"format": "junit", "path": "native.xml"}], {})
        if (output / "native.xml").exists()
        else []
    )
    for test in tests:
        test["test_case"] = "test_case:customer_install_connected_journey"
    if not tests:
        tests = [
            {
                "id": "customer_install_setup",
                "status": "error",
                "message": "Native journey did not execute; inspect native.log",
                "duration_ms": None,
            }
        ]
    passed = (
        code == 0 and bool(tests) and all(test["status"] == "passed" for test in tests)
    )
    result = {
        "schema_version": "1.0.0",
        "run_id": request["id"],
        "repository_id": request["repository_id"],
        "environment": request["environment"],
        "actual_sha": request["source"]["actual_sha"],
        "working_tree_digest": request["source"]["working_tree_digest"],
        "state": "succeeded" if passed else "failed",
        "tests": tests,
        "artifacts": [
            "native.log",
            *(["native.xml"] if (output / "native.xml").exists() else []),
            *[
                str(path.relative_to(output))
                for path in sorted((output / "browser").glob("*"))
                if path.is_file()
            ],
        ],
    }
    Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result, indent=2) + "\n")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
