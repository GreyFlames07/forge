"""Run the connected portable worker journey and retain native browser evidence."""

import json
import os
import subprocess
from pathlib import Path

from forge_cli.reports import normalize


def main() -> int:
    """Exercise real isolated Docker/SSH through the public CLI, never a cloud credential fixture."""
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
        }
    }
    env["FORGE_CLOUD_E2E"] = "1"
    env["PLAYWRIGHT_JSON_OUTPUT_FILE"] = str(output / "browser.json")
    command = [
        "npm",
        "run",
        "test:browser",
        "--",
        "cloud-work.spec.ts",
        "--workers=1",
        "--reporter=json",
        f"--output={output / 'browser-artifacts'}",
    ]
    with (output / "browser.log").open("w") as log:
        result = subprocess.run(
            command,
            cwd="apps/dashboard",
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
            timeout=1700,
            check=False,
        )
    tests = normalize(output, [{"format": "playwright", "path": "browser.json"}], {})
    native = json.loads((output / "browser.json").read_text())
    mapping = {}
    suites = list(native.get("suites", []))
    while suites:
        suite = suites.pop()
        suites.extend(suite.get("suites", []))
        for spec in suite.get("specs", []):
            ref = (
                "test_case:cloud_github_native_device_request"
                if spec["title"].startswith("GitHub device login")
                else "test_case:portable_cloud_worker_infrastructure_journey"
            )
            for case in spec.get("tests", []):
                mapping[spec["id"] + "/" + case["projectName"]] = ref
    for case in tests:
        case["test_case"] = mapping[case["id"]]
    passed = (
        result.returncode == 0
        and bool(tests)
        and all(t["status"] == "passed" for t in tests)
    )
    (output / "target.json").write_text(
        json.dumps(
            {
                "target": "isolated local Docker deployment authority",
                "ssh": "actual OpenSSH",
                "substitutions": [
                    "Local Docker authority instead of a client cloud account"
                ],
                "coding_agent": "Installed in image; provider login and live agent execution not claimed",
                "github": "Native GitHub device request is real; human permission consent is not automated",
            }
        )
    )
    envelope = {
        "schema_version": "1.0.0",
        "run_id": request["id"],
        "repository_id": request["repository_id"],
        "environment": request["environment"],
        "actual_sha": request["source"]["actual_sha"],
        "working_tree_digest": request["source"]["working_tree_digest"],
        "state": "succeeded" if passed else "failed",
        "tests": tests,
        "artifacts": ["browser.json", "browser.log", "target.json"],
    }
    Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(envelope))
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
