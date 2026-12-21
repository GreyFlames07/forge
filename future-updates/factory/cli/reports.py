"""Bounded native test report adapters; no test execution or invented coverage."""

import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

from .common import CliError, safe


def _object(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise CliError("Native report record must be an object")
    return value


def _rows(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list) or any(not isinstance(row, dict) for row in value):
        raise CliError("Native report collection must be an array of objects")
    return value


def _text(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise CliError("Native report identity/status must be a nonempty string")
    return value


# @forge:code
# id: normalize_cli_reports
# name: Normalize CLI Reports
# description: Reject malformed native reports and preserve test and package failure evidence.
# component: component:cli_runner
# symbol: normalize
# @forge:end
def normalize(
    directory: Path, reports: list[dict[str, str]], criteria: dict[str, list[str]]
) -> list[dict[str, Any]]:
    """Normalize validated JUnit, pytest-json, Playwright JSON or Go JSON reports."""
    tests: list[dict[str, Any]] = []
    for report in reports:
        path = safe(directory, report["path"])
        if path.stat().st_size > 16 * 1024 * 1024:
            raise CliError("Native report exceeds 16 MB")
        content = path.read_text()
        kind = report["format"]
        rows: list[tuple[str, str]] = []
        durations: dict[str, float] = {}
        if kind == "junit":
            if "<!DOCTYPE" in content.upper() or "<!ENTITY" in content.upper():
                raise CliError("XML entities and doctypes are not accepted")
            try:
                document = ET.fromstring(content)
            except ET.ParseError as exc:
                raise CliError("Malformed JUnit report") from exc
            for case in document.iter("testcase"):
                name = _text(case.get("name"))
                case_id = "::".join(filter(None, [case.get("classname"), name]))
                status = "passed"
                if case.find("error") is not None:
                    status = "error"
                elif case.find("failure") is not None:
                    status = "failed"
                elif case.find("skipped") is not None:
                    status = "skipped"
                rows.append((case_id, status))
                if case.get("time") is not None:
                    durations[case_id] = float(case.get("time", "0")) * 1000
        elif kind == "pytest-json":
            document_json = _object(json.loads(content))
            for record in _rows(document_json.get("tests", [])):
                outcome = _text(record.get("outcome"))
                rows.append(
                    (
                        _text(record.get("nodeid")),
                        {"passed": "passed", "skipped": "skipped", "error": "error"}.get(
                            outcome, "failed"
                        ),
                    )
                )
                stages = [
                    record[stage]["duration"]
                    for stage in ("setup", "call", "teardown")
                    if isinstance(record.get(stage), dict) and "duration" in record[stage]
                ]
                if stages:
                    durations[_text(record.get("nodeid"))] = (
                        sum(float(value) for value in stages) * 1000
                    )
        elif kind == "playwright":

            def walk(suites: Any, prefix: str = "") -> None:
                for suite in _rows(suites):
                    title = suite.get("title", "")
                    if not isinstance(title, str):
                        raise CliError("Playwright suite title must be a string")
                    name = prefix + title + "/"
                    for spec in _rows(suite.get("specs", [])):
                        for case in _rows(spec.get("tests", [])):
                            state = _text(case.get("status"))
                            spec_id = _text(spec.get("id") or spec.get("title"))
                            project_name = case.get("projectName", "")
                            if not isinstance(project_name, str):
                                raise CliError("Playwright project name must be a string")
                            case_id = spec_id if spec.get("id") else name + spec_id
                            if project_name:
                                case_id += "/" + project_name
                            status = {"expected": "passed", "skipped": "skipped"}.get(
                                state, "failed"
                            )
                            rows.append((case_id, status))
                            attempts = _rows(case.get("results", []))
                            if attempts and "duration" in attempts[-1]:
                                durations[case_id] = float(attempts[-1]["duration"])
                    walk(suite.get("suites", []), name)

            walk(_object(json.loads(content)).get("suites", []))
        elif kind == "go-json":
            for line in content.splitlines():
                event = _object(json.loads(line))
                action = _text(event.get("Action"))
                test_name = _text(event["Test"]) if "Test" in event else None
                if action in {"pass", "fail", "skip"}:
                    package = _text(event.get("Package"))
                    if test_name:
                        rows.append(
                            (
                                package + "/" + test_name,
                                {"pass": "passed", "fail": "failed", "skip": "skipped"}[
                                    event["Action"]
                                ],
                            )
                        )
                        if "Elapsed" in event:
                            durations[package + "/" + test_name] = float(event["Elapsed"]) * 1000
                    elif event["Action"] == "fail":
                        # Package/build failures must not disappear behind passing cases.
                        rows.append((package + "/[package]", "failed"))
        else:
            raise CliError(f"Unsupported native report format: {kind}")
        for case_id, status in rows:
            duration = durations.get(case_id)
            if duration is not None and (not math.isfinite(duration) or duration < 0):
                raise CliError("Invalid test duration")
            tests.append(
                {
                    "id": case_id,
                    "status": status,
                    "criteria": criteria.get(case_id, []),
                    "duration_ms": duration,
                }
            )
    return tests
