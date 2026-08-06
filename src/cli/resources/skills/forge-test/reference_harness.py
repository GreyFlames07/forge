"""Normalize external JUnit evidence; invoke from an isolated CI runner, never Forge CLI."""
from __future__ import annotations

import argparse
import json
import xml.etree.ElementTree as element_tree
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


def main() -> int:
    parser = argparse.ArgumentParser(description="Forge external verification report normalizer")
    parser.add_argument("--junit", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--profile", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--snapshot-id", required=True)
    parser.add_argument("--namespace", required=True)
    parser.add_argument("--coverage-json", type=Path)
    args = parser.parse_args()
    report = _report(args)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0


def _report(args: argparse.Namespace) -> dict[str, Any]:
    cases = _junit_cases(args.junit)
    counts = {status: sum(case["status"] == status for case in cases) for status in ("passed", "failed", "error", "skipped")}
    coverage = _coverage(args.coverage_json)
    return {
        "run": {
            "id": args.run_id,
            "profile": args.profile,
            "revision": args.revision,
            "snapshot_id": args.snapshot_id,
            "namespace": args.namespace,
            "status": "completed",
            "collected_at": datetime.now(UTC).isoformat(),
        },
        "summary": {**counts, "duration_seconds": sum(case.get("duration_seconds", 0) for case in cases)},
        "coverage": coverage,
        "cases": cases,
        "verdicts": [],
    }


def _junit_cases(path: Path) -> list[dict[str, Any]]:
    root = element_tree.parse(path).getroot()
    cases: list[dict[str, Any]] = []
    for case in root.iter("testcase"):
        status = "passed"
        if case.find("failure") is not None:
            status = "failed"
        elif case.find("error") is not None:
            status = "error"
        elif case.find("skipped") is not None:
            status = "skipped"
        cases.append({"id": case.attrib.get("name", "unknown"), "status": status, "duration_seconds": float(case.attrib.get("time", 0))})
    return cases


def _coverage(path: Path | None) -> dict[str, Any]:
    if path is None or not path.exists():
        return {"framework": "not collected"}
    payload = json.loads(path.read_text(encoding="utf-8"))
    totals = payload.get("totals", {}) if isinstance(payload, dict) else {}
    return {
        "framework": "coverage.py",
        "line_percent": totals.get("percent_covered"),
        "branch_percent": totals.get("percent_covered_branches"),
    }


if __name__ == "__main__":
    raise SystemExit(main())
