"""Run the connected maintenance journey through Forge and retain native evidence."""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

from forge_cli.reports import normalize


def main() -> int:
    """Execute real browser/CLI infrastructure; report blocked/error rather than fabricate passes."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live-agent", action="store_true")
    args = parser.parse_args()
    request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
    output = Path(os.environ["FORGE_OUTPUT_DIR"])
    env = {
        k: v
        for k, v in os.environ.items()
        if k
        not in {
            "FORGE_INPUT",
            "FORGE_OUTPUT_DIR",
            "FORGE_RESULT",
            "FORGE_RUN_ID",
            "FORGE_ENVIRONMENT",
            "FORGE_REAL_AGENT",
        }
    }
    if args.live_agent:
        env["FORGE_REAL_AGENT"] = "codex"
    env["PLAYWRIGHT_JSON_OUTPUT_FILE"] = str(output / "browser.json")
    command = [
        "npm",
        "run",
        "test:browser",
        "--",
        "maintenance-loop.spec.ts",
        "--workers=1",
        "--reporter=json",
        f"--output={output / 'browser-artifacts'}",
    ]
    if args.live_agent:
        command.append("--project=desktop-light")
    with (output / "interruption.log").open("w") as log:
        try:
            interruption_code = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pytest",
                    "packages/cli/tests/test_maintenance_commands.py",
                    "-q",
                    f"--junitxml={output / 'interruption.xml'}",
                ],
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
                # Covers bounded project readiness plus interruption/restart checks.
                timeout=300,
                check=False,
            ).returncode
        except (OSError, subprocess.TimeoutExpired) as error:
            log.write(str(error))
            interruption_code = 1
    with (output / "browser.log").open("w") as log:
        try:
            code = subprocess.run(
                command,
                cwd="apps/dashboard",
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
                timeout=750,
                check=False,
            ).returncode
        except (OSError, subprocess.TimeoutExpired) as error:
            log.write(str(error))
            code = 1
    tests = []
    if (output / "browser.json").exists():
        tests = normalize(
            output, [{"format": "playwright", "path": "browser.json"}], {}
        )
        for case in tests:
            case["test_case"] = "test_case:maintenance_public_command_journey"
    connected = bool(tests)
    interrupted = []
    if (output / "interruption.xml").exists():
        interrupted = normalize(
            output, [{"format": "junit", "path": "interruption.xml"}], {}
        )
        for case in interrupted:
            case["test_case"] = "test_case:maintenance_process_interruption"
    tests += interrupted
    failed = (
        code != 0
        or interruption_code != 0
        or not connected
        or not interrupted
        or any(case["status"] != "passed" for case in tests)
    )
    if not tests:
        tests = [
            {
                "id": "maintenance-infrastructure-unavailable",
                "status": "error",
                "message": "No native journey results; inspect browser.log",
            }
        ]
    artifacts = [
        path.relative_to(output).as_posix()
        for path in sorted(output.rglob("*"))
        if path.is_file() and path.name != "run.json"
    ]
    result = {
        "schema_version": "1.0.0",
        "run_id": request["id"],
        "repository_id": request["repository_id"],
        "environment": request["environment"],
        "actual_sha": request["source"]["actual_sha"],
        "working_tree_digest": request["source"]["working_tree_digest"],
        "state": "failed" if failed else "succeeded",
        "tests": tests,
        "artifacts": artifacts,
        "agent_mode": "native-codex" if args.live_agent else "controlled-executable",
    }
    Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
    print(
        f"Connected maintenance journey: {result['state']} ({len(tests)} native cases)"
    )
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
