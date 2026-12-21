"""Native project-controller dispatch through public Forge maintenance commands."""

import json
import subprocess
import sys
from pathlib import Path

import pytest
from conftest import SUCCESS, script
from conftest import settings as operations

from forge_cli.common import CliError
from forge_cli.maintenance_config import settings


# @forge:test_case
# id: maintenance_repository_controller
# name: Repository maintenance controller
# description: Run an actual project-owned operation through the installed maintenance CLI,
#   verify durable output, environment isolation, disabled behavior and failure visibility.
# verifies:
# - criterion: criterion:maintenance_audit_controller
#   description: A real project operation persists results independently of the dashboard.
# @forge:end
@pytest.mark.parametrize("fail", [False, True])
def test_public_controller_runs_without_clean_owner(root: Path, fail: bool) -> None:
    """A real script works on a dirty checkout; failures stay visible without restart storms."""
    operations(root, {"maintain/audit": {"environment": "local-audit"}})
    value = {
        "version": 1,
        "enabled": True,
        "targets": {},
        "verification": {},
        "controller": {"operation": "maintain/audit", "environment": "local-audit"},
    }
    (root / ".forge/maintenance.yaml").write_text(json.dumps(value))
    body = SUCCESS.replace("'state': 'succeeded'", "'state': 'failed'") if fail else SUCCESS
    script(
        root,
        "maintain/audit.sh",
        "mkdir -p .forge/local\necho real > .forge/local/audited\n" + body,
    )
    result = subprocess.run(
        [
            str(Path(sys.executable).with_name("forge")),
            "--project",
            str(root),
            "maintenance",
            "run",
            "--once",
            "--json",
        ],
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    state = json.loads(result.stdout)
    assert (root / ".forge/local/audited").read_text().strip() == "real"
    assert state["settings"]["enabled"]
    assert any(e["code"] == "controller_failed" for e in state["events"]) is fail
    value["enabled"] = False
    (root / ".forge/maintenance.yaml").write_text(json.dumps(value))
    (root / ".forge/local/audited").unlink()
    disabled = subprocess.run(
        [
            str(Path(sys.executable).with_name("forge")),
            "--project",
            str(root),
            "maintenance",
            "run",
            "--once",
            "--json",
        ],
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert disabled.returncode == 0
    assert json.loads(disabled.stdout)["state"] == "disabled"
    assert not (root / ".forge/local/audited").exists()


def test_controller_configuration_rejects_wrong_binding_and_dual_dispatch(root: Path) -> None:
    """Never silently bind a custom controller to production or ordinary target dispatch."""
    operations(root, {"maintain/audit": {"environment": "local-audit"}})
    value = {
        "version": 1,
        "enabled": True,
        "targets": {},
        "verification": {},
        "controller": {"operation": "maintain/audit", "environment": "wrong"},
    }
    path = root / ".forge/maintenance.yaml"
    path.write_text(json.dumps(value))
    with pytest.raises(CliError, match="declared environment"):
        settings(root)
    value["controller"]["environment"] = "production"
    path.write_text(json.dumps(value))
    with pytest.raises(CliError, match="nonproduction"):
        settings(root)
    value["controller"]["environment"] = "local-audit"
    value["verification"] = {
        "unused": {
            "environment": "dev",
            "mode": "isolated",
            "checks": ["native"],
            "differences": [],
            "operations": {"deploy": "deploy/dev", "regression": "test/dev", "verify": "test/dev"},
            "journeys": [
                {
                    "id": "cli",
                    "flow": "flow:cli",
                    "steps": ["read"],
                    "services": ["cli"],
                    "readbacks": ["result"],
                }
            ],
        }
    }
    path.write_text(json.dumps(value))
    with pytest.raises(CliError, match="alongside"):
        settings(root)
