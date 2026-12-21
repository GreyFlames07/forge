"""Attach local execution evidence to the shared dashboard model."""

from pathlib import Path
from typing import Any

from forge_model.dashboard import export_snapshot as export_model
from forge_model.project_settings import project_record
from forge_model.source import Repository

from .deployment_evidence import deployment_evidence
from .test_evidence import test_evidence


# @forge:code
# id: export_local_dashboard_snapshot
# name: Export Local Dashboard Model
# description: Read working files through the shared engine and attach local execution evidence.
# component: component:cli_dashboard
# @forge:end
def export_snapshot(root: Path) -> dict[str, Any]:
    """Read current local files and private test/deployment evidence."""
    snapshot = export_model(root)
    return {
        **snapshot,
        "deployment_evidence": deployment_evidence(root),
        "test_evidence": test_evidence(
            root,
            {"test_case:" + item["id"] for item in snapshot["model"].get("test_case", [])},
            project_record(Repository(root))["repository_id"],
        ),
    }
