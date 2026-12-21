"""Integration and source-boundary tests for the local dashboard export."""

from pathlib import Path
from typing import Any
from unittest.mock import patch

from forge_cli import snapshot as bridge
from forge_model.types import Result

ROOT = Path(__file__).resolve().parents[3]


def test_export_actual_repository() -> None:
    """Actual model records, revision and source come from the engine."""
    snapshot = bridge.export_snapshot(ROOT)
    assert snapshot["model"]["system"]["id"] == "forge_model"
    assert snapshot["source"]["revision"]
    assert "packages/model/src/forge_model/engine.py" in snapshot["sources"]
    assert not any(f["severity"] == "error" for f in snapshot["findings"])


def test_export_bundled_example() -> None:
    """An explicitly selected example exposes its own model and source content."""
    snapshot = bridge.export_snapshot(ROOT / "examples/forge_workspace")
    assert snapshot["model"]["system"]["id"] == "forge_workspace"
    assert snapshot["model"]["system"]["actors"][0]["id"] == "member"
    assert len(snapshot["model"]["container"]) == 4
    assert len(snapshot["model"]["component"]) >= 4
    assert len(snapshot["model"]["flow"]) >= 9
    assert len(snapshot["model"]["system"]["actors"]) == 4
    assert len(snapshot["model"]["system"]["external_systems"]) == 3
    external_systems = snapshot["model"]["system"]["external_systems"]
    assert {record["id"] for record in external_systems} == {
        "forge_account_service",
        "native_test_runner",
        "evidence_archive",
    }
    assert all("Illustrative" in record["interaction"] for record in external_systems)
    assert "src/knowledge.py" in snapshot["sources"]
    assert "packages/model/src/forge_model/engine.py" not in snapshot["sources"]
    assert not any(f["severity"] == "error" for f in snapshot["findings"])


def test_source_boundary_and_size(tmp_path: Path) -> None:
    """Never expose traversing, symlinked or oversized source previews."""
    outside = tmp_path.parent / "outside-preview.txt"
    outside.write_text("private")
    (tmp_path / "linked.py").symlink_to(outside)
    (tmp_path / "large.py").write_text("x" * 200_001)
    result = Result(
        model={},
        locations={
            "code:traversal": {"file": "../outside-preview.txt"},
            "code:symlink": {"file": "linked.py"},
            "code:large": {"file": "large.py"},
        },
    )
    (tmp_path / ".forge").mkdir(exist_ok=True)
    (tmp_path / ".forge/settings.json").write_text(
        '{"version":1,"localId":"preview","model":{"id":"preview","system":"system:preview"}}'
    )
    with patch("forge_model.dashboard.crawl", return_value=result):
        snapshot: dict[str, Any] = bridge.export_snapshot(tmp_path)
    assert not snapshot["sources"]
    assert len(snapshot["source_errors"]) == 3


def test_generic_project_and_refresh(tmp_path: Path) -> None:
    """Different authored names and source edits appear on the next export."""
    import shutil

    shutil.copytree(
        ROOT / "examples/forge_workspace",
        tmp_path / "project",
        ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", "local"),
    )
    project = tmp_path / "project"
    model = project / ".forge/system.yaml"
    model.write_text(model.read_text().replace("Forge Workspace", "Generic Workspace"))
    first = bridge.export_snapshot(project)
    assert first["model"]["system"]["name"] == "Generic Workspace"
    source = project / "src/knowledge.py"
    source.write_text(source.read_text() + "\n# Updated source preview\n")
    second = bridge.export_snapshot(project)
    assert "# Updated source preview" in second["sources"]["src/knowledge.py"]
    assert first["sources"]["src/knowledge.py"] != second["sources"]["src/knowledge.py"]
# @forge:test_case
# component: component:cli_dashboard
# description: 'Export actual repository and generic fixture models; assert identity,
#   refresh and bounded source-preview behavior. Cases: export repository; export
#   bundled example; source boundary and size; generic project and refresh.'
# id: suite_apps_dashboard_server_test_export_model_py
# name: test_export_model verification
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:export_dashboard_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:export_local_dashboard_snapshot
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_export_bundled_example
# @forge:end


def test_document_structure_preview(tmp_path: Path) -> None:
    """Contracts are previewed without mutating model definitions or escaping the root."""
    import json

    (tmp_path / "result.json").write_text(
        json.dumps(
            {
                "type": "object",
                "required": ["id"],
                "properties": {"id": {"type": "string"}},
            }
        )
    )
    result = Result(
        model={
            "data_structure": [
                {"id": "result", "definition": {"document": "result.json"}},
                {"id": "escape", "definition": {"document": "../secret.json"}},
            ]
        }
    )
    (tmp_path / ".forge").mkdir(exist_ok=True)
    (tmp_path / ".forge/settings.json").write_text(
        '{"version":1,"localId":"preview","model":{"id":"preview","system":"system:preview"}}'
    )
    with patch("forge_model.dashboard.crawl", return_value=result):
        snapshot = bridge.export_snapshot(tmp_path)
    assert snapshot["structure_previews"]["data_structure:result"]["fields"] == [
        {"name": "id", "required": True, "type": "string"},
    ]
    assert snapshot["structure_previews"]["data_structure:escape"]["fields"] == []
    assert snapshot["structure_previews"]["data_structure:escape"]["notices"]
    assert snapshot["model"]["data_structure"][0]["definition"] == {"document": "result.json"}


# @forge:test_case
# id: coverage_apps_dashboard_server_test_export_model_test_source_boundary_and_size
# name: test_export_model.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:export_dashboard_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:export_local_dashboard_snapshot
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_source_boundary_and_size
# @forge:end
