"""Project-local, source-bound test execution evidence for model views."""

from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from .common import safe, validate_contract
from .execution import source_identity
from .store import Store
from .test_reports import diagnostics


# @forge:code
# id: export_test_execution_evidence
# name: Export Test Execution Evidence
# description: Expose validated test results with explicit model identity and revision freshness.
# component: component:cli_dashboard
# @forge:end
def test_evidence(root: Path, known: set[str], repository_id: str) -> dict[str, Any]:
    """Return bounded, allowlisted results; never infer links from native test names."""
    records: list[dict[str, Any]] = []
    rejected = 0
    try:
        if (
            not safe(root, ".forge/local/runs").exists()
            and not safe(root, ".forge/local/runs.sqlite3").exists()
        ):
            return {"records": [], "rejected": 0, "unavailable": False}
        source = source_identity(root)
        rows = [run for run in Store(root).list() if (run.get("result") or {}).get("tests")][:200]
        for run in rows:
            try:
                result = run.get("result")
                if not result or not result.get("tests"):
                    continue
                validate_contract(result, "result")
                if (
                    result["repository_id"] != repository_id
                    or result["run_id"] != run["id"]
                    or result["environment"] != run["environment"]
                    or result["actual_sha"]
                    != (run.get("resolved_ref") or run["source"]["actual_sha"])
                ):
                    raise ValueError("Wrong evidence identity")
                current = (
                    source["actual_sha"] is not None
                    and isinstance(result.get("working_tree_digest"), str)
                    and result["actual_sha"] == source["actual_sha"]
                    and result.get("working_tree_digest") == source["working_tree_digest"]
                )
                directory = safe(root, f".forge/local/runs/{run['id']}")
                native = diagnostics(directory)
                for test in result["tests"]:
                    if test.get("test_case") not in known:
                        continue
                    records.append(
                        {
                            "test_case": test["test_case"],
                            "native_id": test["id"],
                            "status": test["status"],
                            "message": test.get("message")
                            or native.get(test["id"].split("#test_case:")[0], {}).get("message"),
                            "artifacts": [
                                {
                                    "name": name,
                                    "url": "/api/forge/test-artifact?"
                                    + urlencode({"run": run["id"], "name": name}),
                                }
                                for name in [
                                    *native.get(test["id"].split("#test_case:")[0], {}).get(
                                        "attachments", []
                                    ),
                                    *result.get("artifacts", []),
                                ]
                                if name.endswith((".log", ".json", ".png", ".zip"))
                            ],
                            "duration_ms": test.get("duration_ms"),
                            "completed_at": test.get("completed_at", result.get("collected_at")),
                            "run_id": run["id"],
                            "environment": result["environment"],
                            "revision": result["actual_sha"],
                            "current": current,
                        }
                    )
                    if len(records) >= 10000:
                        records.sort(key=lambda record: record["completed_at"] or "", reverse=True)
                        return {"records": records, "rejected": rejected, "unavailable": False}
            except (ValueError, KeyError, TypeError):
                rejected += 1
    except (ValueError, OSError):
        return {"records": records, "rejected": rejected, "unavailable": True}
    records.sort(key=lambda record: record["completed_at"] or "", reverse=True)
    return {"records": records, "rejected": rejected, "unavailable": False}
