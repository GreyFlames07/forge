"""Run repository suites and bind native evidence to declared file/symbol identities."""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from typing import Any

from forge_model import crawl

ROOT = Path.cwd()


def links(records: list[dict[str, Any]], file: str, symbols: list[str]) -> list[dict[str, Any]]:
    """Match explicit source identities, including declared suite scopes; never fuzzy titles."""
    return [record for record in records if record.get("file") == file and (
        not record.get("symbol") or record["symbol"] in symbols
    )]


def main() -> int:
    """Execute all current product suites, retaining raw reports even on failure."""
    request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
    output = Path(os.environ["FORGE_OUTPUT_DIR"])
    records = crawl(ROOT).model["test_case"]
    tests: list[dict[str, Any]] = []
    artifacts: list[str] = []
    failures: list[str] = []
    mapped: set[str] = set()

    def add(file: str, symbols: list[str], native: str, status: str, duration: float | None, message: str | None = None) -> None:
        matches = links(records, file, symbols)
        # Explicit suite and individual declarations may both reference the same execution.
        for record in matches or [None]:
            ref = f"test_case:{record['id']}" if record else None
            if ref:
                mapped.add(ref)
            tests.append({"id": native + (f"#{ref}" if ref else ""), "test_case": ref,
                          "status": status, "duration_ms": duration, **({"message": message[:4000]} if message else {}),
                          "criteria": [item["criterion"] for item in record.get("verifies", [])] if record else []})

    def run(name: str, command: list[str], cwd: Path = ROOT) -> int:
        print(f"Running {name}", flush=True)
        path = output / f"{name}.log"
        artifacts.append(path.name)
        with path.open("w") as stream:
            try:
                # Test fixtures must not inherit the outer run's identity or write its result.
                suite_env = {key: value for key, value in os.environ.items() if key not in {
                    "FORGE_INPUT", "FORGE_OUTPUT_DIR", "FORGE_RESULT", "FORGE_RUN_ID", "FORGE_ENVIRONMENT",
                }}
                completed = subprocess.run(command, cwd=cwd, env=suite_env, stdout=stream, stderr=subprocess.STDOUT,
                                           timeout=1200, check=False)
                code = completed.returncode
            except (OSError, subprocess.TimeoutExpired) as error:
                stream.write(str(error))
                code = 1
        if code:
            failures.append(name)
            tests.append({"id": f"suite:{name}", "status": "error", "message": f"See {path.name}"})
        return code

    python_suites = {
        "model": ["packages/model/tests", "examples/team_notes/tests", "examples/model_evolution/tests"],
        "cli": ["packages/cli/tests"],
        "repository": ["tests", "apps/dashboard/server/test_export_model.py", "apps/dashboard/backend/test_model.py"],
    }
    for suite_name, paths in python_suites.items():
        report = output / f"{suite_name}.xml"
        run(suite_name, [sys.executable, "-m", "pytest", *paths, "-q",
                        "-o", "junit_family=xunit1", f"--junitxml={report}"])
        if report.exists():
            artifacts.append(report.name)
            for case in ET.parse(report).iter("testcase"):
                file = case.get("file", "")
                # Pytest paths are relative to its discovered rootdir.
                if not (ROOT / file).exists():
                    for base in ["packages/model", "packages/cli"]:
                        if (ROOT / base / file).exists():
                            file = base + "/" + file
                            break
                name = case.get("name", "")
                status = "error" if case.find("error") is not None else "failed" if case.find("failure") is not None else "skipped" if case.find("skipped") is not None else "passed"
                add(file, [name.split("[")[0]], f"{file}::{case.get('classname')}::{name}", status, float(case.get("time", "0"))*1000, "\n".join((node.text or node.get("message", "")) for node in case if node.tag in {"failure", "error"})[:16000] or None)

    for name, app in [("dashboard", "dashboard"), ("dashboard-backend", "dashboard"), ("marketing", "marketing")]:
        report = output / f"{name}.json"
        args = ["--reporter=json", f"--outputFile={report}"]
        command = ["npm", "test", "--", *args] if app == "dashboard" else ["node", "server/test-integration.mjs", *args]
        if name == "dashboard-backend":
            command = ["npm", "run", "test:server", "--", *args]
        start = time.monotonic()
        code = run(name, command, ROOT / "apps" / app)
        if app == "marketing":
            add("apps/marketing/server/test-integration.mjs", [], "commercial_postgres_harness", "failed" if code else "passed", (time.monotonic()-start)*1000)
        if report.exists():
            artifacts.append(report.name)
            for suite in json.loads(report.read_text())["testResults"]:
                file = Path(suite["name"]).relative_to(ROOT).as_posix()
                for case in suite["assertionResults"]:
                    status = {"passed":"passed", "failed":"failed"}.get(case["status"], "skipped")
                    add(file, [case["title"], *case.get("ancestorTitles", [])], f"{file}::{case['fullName']}", status, case.get("duration"), "\n".join(case.get("failureMessages", []))[:16000] or None)

    report = output / "browser.json"
    os.environ["PLAYWRIGHT_JSON_OUTPUT_FILE"] = str(report)
    run("browser", ["npm", "run", "test:browser", "--", "--reporter=json", "--workers=2", f"--output={output / 'browser-artifacts'}"], ROOT / "apps/dashboard")
    if report.exists():
        artifacts.append(report.name)
        def walk(suites: list[dict[str, Any]]) -> None:
            for suite in suites:
                for spec in suite.get("specs", []):
                    file = "apps/dashboard/e2e/" + spec["file"]
                    for case in spec["tests"]:
                        result = case.get("results", [{}])[-1]
                        status = "passed" if case["status"] == "expected" else "skipped" if case["status"] == "skipped" else "failed"
                        add(file, [spec["title"]], f"{file}::{spec['title']}::{case['projectName']}", status, result.get("duration"))
                walk(suite.get("suites", []))
        walk(json.loads(report.read_text()).get("suites", []))

    missing = sorted(f"test_case:{record['id']}" for record in records if f"test_case:{record['id']}" not in mapped)
    (output / "mapping.json").write_text(json.dumps({"mapped": sorted(mapped), "unexecuted": missing}, indent=2))
    artifacts.append("mapping.json")
    # Missing declarations are a wiring failure, never invented passed/skipped executions.
    if missing:
        failures.append("unexecuted model test cases")
        tests.append({"id":"suite:model-mapping", "status":"error", "message":"See mapping.json for unexecuted test declarations"})
    result = {"schema_version":"1.0.0", "run_id":request["id"], "repository_id":request["repository_id"],
              "environment":request["environment"], "actual_sha":request["source"]["actual_sha"],
              "working_tree_digest":request["source"]["working_tree_digest"],
              "state":"failed" if failures else "succeeded", "tests":tests, "artifacts":artifacts}
    Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
    print(f"Recorded {len(tests)} results; {len(mapped)} model test cases; {len(missing)} unexecuted declarations", flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
