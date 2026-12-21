"""Bounded native diagnostics and local report downloads for test evidence."""

import json
from pathlib import Path
from typing import Any

from .common import safe


# @forge:code
# id: read_test_diagnostics
# name: Read test diagnostics
# component: component:cli_dashboard
# description: Read saved browser failures and resolve only registered reports
#   and attachments inside a run.
# @forge:end
def diagnostics(directory: Path) -> dict[str, dict[str, Any]]:
    """Index native browser results without executing report content."""
    report = safe(directory, "browser.json")
    if not report.is_file() or report.stat().st_size > 20_000_000:
        return {}
    indexed: dict[str, dict[str, Any]] = {}

    def walk(suites: list[dict[str, Any]]) -> None:
        for suite in suites:
            for spec in suite.get("specs", []):
                for test in spec.get("tests", []):
                    result = (test.get("results") or [{}])[-1]
                    attachments = []
                    for attachment in result.get("attachments", []):
                        try:
                            relative = (
                                Path(attachment["path"])
                                .resolve()
                                .relative_to(directory.resolve())
                                .as_posix()
                            )
                            target = safe(directory, relative)
                            if target.is_file():
                                attachments.append(relative)
                        except (KeyError, ValueError):
                            continue
                    key = (
                        f"apps/dashboard/e2e/{spec['file']}::{spec['title']}::{test['projectName']}"
                    )
                    indexed[key] = {
                        "message": "\n\n".join(
                            error.get("message", "") for error in result.get("errors", [])
                        )[:16000],
                        "attachments": attachments,
                    }
            walk(suite.get("suites", []))

    try:
        walk(json.loads(report.read_text()).get("suites", []))
    except (ValueError, KeyError, TypeError):
        return {}
    return indexed


def artifact(root: Path, run_id: str, name: str) -> Path:
    """Resolve a registered artifact; reject traversal and unregistered files."""
    from .store import Store

    store = Store(root)
    try:
        run = store.get(run_id)
    finally:
        store.close()
    directory = safe(root, f".forge/local/runs/{run['id']}")
    allowed = set((run.get("result") or {}).get("artifacts", []))
    hashes = (run.get("result") or {}).get("artifact_sha256", {})
    allowed.update(hashes)
    for entry in diagnostics(directory).values():
        allowed.update(entry["attachments"])
    if name not in allowed:
        raise ValueError("Unknown test artifact")
    target = safe(directory, name)
    if not target.is_file() or target.stat().st_size > 50_000_000:
        raise ValueError("Unavailable test artifact")
    if name in hashes:
        import hashlib

        if hashlib.sha256(target.read_bytes()).hexdigest() != hashes[name]:
            raise ValueError("Test artifact changed after collection")
    return target
