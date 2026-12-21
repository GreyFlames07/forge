"""Verify the shared context through real local Forge commands and native reports."""

import json
import os
import subprocess
import sys
from pathlib import Path

from forge_cli.reports import normalize
from forge_model.engine import crawl


def main() -> int:
    """Retain genuine pytest evidence; command/environment failures remain failures."""
    request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
    output = Path(os.environ["FORGE_OUTPUT_DIR"])
    report = output / "context.xml"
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
    with (output / "context.log").open("w") as log:
        try:
            code = subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pytest",
                    "packages/cli/tests/test_agent_context.py",
                    "-q",
                    f"--junitxml={report}",
                ],
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
                timeout=180,
                check=False,
            ).returncode
        except (OSError, subprocess.TimeoutExpired) as exc:
            log.write(str(exc))
            code = 1
    tests = (
        normalize(output, [{"format": "junit", "path": report.name}], {})
        if report.exists()
        else []
    )
    declarations = [
        record
        for record in crawl(Path.cwd()).model["test_case"]
        if record.get("file") == "packages/cli/tests/test_agent_context.py"
    ]
    for case in tests:
        module, _, name = case["id"].partition("::")
        symbol = name.partition("[")[0]
        matches = [
            record
            for record in declarations
            if module == "tests.test_agent_context" and record.get("symbol") == symbol
        ]
        if len(matches) == 1:
            case["test_case"] = "test_case:" + matches[0]["id"]
            case["criteria"] = [item["criterion"] for item in matches[0]["verifies"]]
    failed = code != 0 or not tests or any(case["status"] != "passed" for case in tests)
    result = {
        "schema_version": "1.0.0",
        "run_id": request["id"],
        "repository_id": request["repository_id"],
        "environment": request["environment"],
        "actual_sha": request["source"]["actual_sha"],
        "working_tree_digest": request["source"]["working_tree_digest"],
        "state": "failed" if failed else "succeeded",
        "tests": tests,
        "artifacts": [p.name for p in (output / "context.log", report) if p.exists()],
    }
    Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
    print(
        f"Local CLI context verification: {result['state']} ({len(tests)} native cases)"
    )
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
