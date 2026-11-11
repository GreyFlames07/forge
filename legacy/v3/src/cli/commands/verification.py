from __future__ import annotations

import json
import xml.etree.ElementTree as element_tree
from argparse import Namespace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from cli.commands.base import add_project_dir_arg


def register_verification(subparsers) -> None:
    """Register external report normalization without adding a test runner."""
    parser = subparsers.add_parser("verification", help="Normalize external framework reports for the SQA audit")
    actions = parser.add_subparsers(dest="verification_action", required=True)
    normalize = actions.add_parser("normalize", help="Convert one framework report into Forge SQA evidence")
    add_project_dir_arg(normalize)
    normalize.add_argument("--adapter", choices=["junit", "pytest", "coverage", "jacoco", "cobertura", "playwright", "go"], required=True)
    normalize.add_argument("--report", type=Path, required=True)
    normalize.add_argument("--output", type=Path, required=True)
    normalize.add_argument("--run-id", required=True)
    normalize.add_argument("--profile", default="preview")
    normalize.add_argument("--revision", default="unknown")
    normalize.add_argument("--snapshot-id", default="unknown")
    normalize.add_argument("--namespace", default="unknown")
    normalize.set_defaults(func=run)


def run(args: Namespace) -> int:
    """Normalize one runner artifact into the report format consumed by audit."""
    report = normalize_report(args.adapter, args.report)
    report["run"] = {
        "id": args.run_id,
        "profile": args.profile,
        "revision": args.revision,
        "snapshot_id": args.snapshot_id,
        "namespace": args.namespace,
        "status": "completed",
        "collected_at": datetime.now(UTC).isoformat(),
    }
    output = args.output if args.output.is_absolute() else (Path(args.project_dir or Path.cwd()) / args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Normalized {args.adapter} report written to {output}")
    return 0


def normalize_report(adapter: str, path: Path) -> dict[str, Any]:
    """Normalize supported framework evidence without executing any test."""
    if adapter in {"junit", "pytest"}:
        cases = _xml_cases(path)
        coverage: dict[str, object] = {"framework": adapter}
    elif adapter in {"jacoco", "cobertura"}:
        cases = []
        coverage = _xml_coverage(path, adapter)
    elif adapter == "coverage":
        cases = []
        coverage = _coverage_json(path)
    elif adapter == "playwright":
        cases = _playwright_cases(path)
        coverage = {"framework": "playwright"}
    else:
        cases = _go_cases(path)
        coverage = {"framework": "go test"}
    return {"summary": _summary(cases), "coverage": coverage, "cases": cases, "verdicts": []}


def _xml_cases(path: Path) -> list[dict[str, object]]:
    root = element_tree.parse(path).getroot()
    cases: list[dict[str, object]] = []
    for item in root.iter("testcase"):
        status = "passed"
        detail = ""
        for tag, mapped in (("failure", "failed"), ("error", "error"), ("skipped", "skipped")):
            child = item.find(tag)
            if child is not None:
                status = mapped
                detail = child.attrib.get("message", "") or (child.text or "").strip()
                break
        case = {"id": item.attrib.get("name", "unknown"), "status": status, "duration_seconds": _number(item.attrib.get("time"))}
        if detail:
            case["message"] = detail
        cases.append(case)
    return cases


def _xml_coverage(path: Path, framework: str) -> dict[str, object]:
    root = element_tree.parse(path).getroot()
    counters = {item.attrib.get("type"): item for item in root.iter("counter")}
    line = _counter_percent(counters.get("LINE"))
    branch = _counter_percent(counters.get("BRANCH"))
    return {"framework": framework, "line_percent": line, "branch_percent": branch}


def _coverage_json(path: Path) -> dict[str, object]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    totals = payload.get("totals", {}) if isinstance(payload, dict) else {}
    if not isinstance(totals, dict):
        totals = {}
    return {
        "framework": "coverage.py",
        "line_percent": totals.get("percent_covered"),
        "branch_percent": totals.get("percent_covered_branches"),
    }


def _counter_percent(counter: element_tree.Element[str] | None) -> float | None:
    if counter is None:
        return None
    missed = _number(counter.attrib.get("missed"))
    covered = _number(counter.attrib.get("covered"))
    return round(100 * covered / (missed + covered), 2) if missed + covered else None


def _playwright_cases(path: Path) -> list[dict[str, object]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    cases: list[dict[str, object]] = []
    for item in _walk_json(payload):
        results = item.get("results") if isinstance(item, dict) else None
        if isinstance(results, list) and results:
            result = results[-1] if isinstance(results[-1], dict) else {}
            status = str(result.get("status", item.get("status", "unknown")))
            cases.append(
                {"id": str(item.get("title", "unknown")), "status": _playwright_status(status), "duration_seconds": _number(result.get("duration")) / 1000}
            )
    return cases


def _walk_json(value: object) -> list[dict[str, object]]:
    items: list[dict[str, object]] = []
    if isinstance(value, dict):
        items.append(value)
        for child in value.values():
            items.extend(_walk_json(child))
    elif isinstance(value, list):
        for child in value:
            items.extend(_walk_json(child))
    return items


def _playwright_status(status: str) -> str:
    return {"passed": "passed", "skipped": "skipped", "failed": "failed", "timedOut": "error"}.get(status, "error")


def _go_cases(path: Path) -> list[dict[str, object]]:
    cases: list[dict[str, object]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        item = json.loads(line)
        if item.get("Action") in {"pass", "fail", "skip"} and item.get("Test"):
            status = {"pass": "passed", "fail": "failed", "skip": "skipped"}[str(item["Action"])]
            cases.append({"id": f'{item.get("Package", "")}/{item["Test"]}', "status": status, "duration_seconds": _number(item.get("Elapsed"))})
    return cases


def _summary(cases: list[dict[str, object]]) -> dict[str, object]:
    return {
        status: sum(item.get("status") == status for item in cases)
        for status in ("passed", "failed", "error", "skipped")
    } | {"duration_seconds": sum(_number(item.get("duration_seconds")) for item in cases)}


def _number(value: object) -> float:
    if not isinstance(value, (str, int, float)):
        return 0.0
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0
