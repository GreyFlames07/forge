"""Connected maintenance flow using real Git, processes, HTTP and durable storage.

The native agent executable is a controlled fixture: this verifies CLI dispatch,
not language-model reasoning or the user's provider login.
"""

import json
import os
import shutil
import sys
from pathlib import Path

import pytest
from forge_model.source import Repository
from test_execution_integrity import commit
from test_maintenance import configured

from forge_cli.maintenance_workflow import prepare_fix


# @forge:test_case
# id: connected_maintenance_infrastructure_e2e
# name: Connected maintenance infrastructure E2E
# description: Invoke a controlled native-agent executable in an actual Git worktree,
#   deploy baseline and candidate HTTP services with native Forge JSON storage, reproduce the bug,
#   assert fresh-session readback, denial and replay; restore data and retain a review packet.
# verifies:
# - criterion: criterion:maintenance_agent_cli_execution
#   description: Native dispatch changes isolated source; fixture mode excludes model reasoning.
# - criterion: criterion:maintenance_regression_proof
#   description: A connected HTTP/Forge-CLI/JSON journey fails on baseline and passes on candidate.
# - criterion: criterion:maintenance_recovery_rehearsal
#   description: Backup/restore and interruption preserve data, denial and deduplication.
# - criterion: criterion:maintenance_review_packet
#   description: The tested branch and evidence remain without merge or production action.
# @forge:end
def test_connected_candidate_journey_and_recovery(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixtures = Path(__file__).parent / "fixtures/maintenance"
    app = root / "app"
    app.mkdir()
    shutil.copy(fixtures / "service.py", app / "service.py")
    (app / "ticket_defaults.py").write_text("DEFAULT_STATUS = 'draft'\n")
    tools = root / "tools"
    tools.mkdir()
    shutil.copy(fixtures / "adapter.py", tools / "adapter.py")
    config = configured(root)
    import yaml

    (root / ".forge/containers.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "containers": [
                    {
                        "id": "app",
                        "name": "Forge CLI verification host",
                        "system": "system:project",
                        "kind": "application",
                        "responsibilities": ["Create Forge tickets and deduplicated JSON handoffs"],
                        "source_roots": ["app"],
                    }
                ],
                "flows": [
                    {
                        "id": "create_forge_ticket",
                        "name": "Create Forge ticket",
                        "description": "Request, persist and read back a record",
                        "level": "container",
                        "scope": "system:project",
                        "trigger": {"description": "A client saves a record"},
                        "inputs": [],
                        "outcomes": ["Record is persisted and read back"],
                        "steps": [
                            {
                                "id": "save",
                                "name": "Save",
                                "description": "Persist a request-keyed value",
                                "performs": "container:app",
                                "inputs": [],
                                "outputs": [],
                                "code": [],
                                "next": [],
                            }
                        ],
                    }
                ],
            }
        )
    )
    operation_names = {
        "deploy": "deploy/dev",
        "regression": "test/regression",
        "verify": "test/dev",
        "recovery": "test/recovery",
        "cleanup": "cleanup/dev",
    }
    for name in operation_names.values():
        path = root / ".forge/scripts" / (name + ".sh")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('exec "$FORGE_PYTHON" tools/adapter.py\n')
    operations = {
        "schema_version": "1.0.0",
        "operations": {
            "observe/prod": {"environment": "production"},
            **{name: {"environment": "dev"} for name in operation_names.values()},
        },
    }
    (root / ".forge/operations.yaml").write_text(yaml.safe_dump(operations))
    config["verification"]["dev"]["operations"] = operation_names
    config["enabled"] = True
    config["agent"] = os.environ.get("FORGE_REAL_AGENT", "codex")
    config["agent_timeout_seconds"] = 180
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(config))
    policy = {
        "version": 1,
        "checks": {
            "native": {
                "kind": "native",
                "command": [sys.executable, "-m", "compileall", "-q", "app"],
            }
        },
    }
    (root / ".forge/checks.yaml").write_text(yaml.safe_dump(policy))
    # Keep generated runtime and bytecode outside the candidate's authored identity.
    (root / ".gitignore").write_text(".forge/local/\n__pycache__/\n")
    commit(root)
    revision = Repository(root).git("rev-parse", "HEAD").strip()
    if not os.environ.get("FORGE_REAL_AGENT"):
        binary = root.parent / (root.name + "-agent-bin")
        binary.mkdir()
        executable = binary / "codex"
        executable.write_text(
            "#!/usr/bin/env python3\nimport sys\nfrom pathlib import Path\nsys.stdin.read()\n"
            'Path("app/ticket_defaults.py").write_text("DEFAULT_STATUS = \'ready\'\\n")\n'
        )
        executable.chmod(0o755)
        monkeypatch.setenv("PATH", str(binary) + os.pathsep + os.environ["PATH"])
    incident = {
        "id": "INC-connected",
        "revision": revision,
        "verification": "dev",
        "component": "system:project",
        "environment": "production",
        "detail": "New Forge tickets must be ready. "
        "app/ticket_defaults.py currently sets DEFAULT_STATUS to draft, "
        "causing the connected regression to fail. Correct DEFAULT_STATUS without changing "
        "operation scripts or the test oracle.",
    }
    packet = prepare_fix(root, incident, config, lambda: None)
    # This fixture proves runtime behavior but intentionally has no modeled criteria/test
    # mapping. The shared contract must preserve that acceptance gap despite passing E2E.
    assert packet["state"] == "unverified"
    assert packet["acceptance"] == "blocked_context_obligations"
    assert any(b["code"] == "criteria_unmapped" for b in packet["context"]["blockers"])
    assert packet["baseline"] != packet["candidate"]
    assert packet["recovery"] == "verified_nonproduction"
    assert packet["production_recovery"] == "unverified"
    assert (root / "app/ticket_defaults.py").read_text() == "DEFAULT_STATUS = 'draft'\n"
    assert Repository(root).git("rev-parse", "HEAD").strip() == revision
    assert any(
        r["stage"] == "baseline-regression" and r["state"] == "failed" for r in packet["runs"]
    )
    assert (
        next(r for r in packet["runs"] if r["stage"] == "baseline-regression")["tree"]
        == "candidate"
    )
    assert all(
        r["state"] == "succeeded" for r in packet["runs"] if r["stage"] != "baseline-regression"
    )
    saved = json.loads(
        (root / ".forge/local/maintenance/candidates/INC-connected/review.json").read_text()
    )
    assert saved["candidate"] == packet["candidate"]
    if os.environ.get("FORGE_REAL_AGENT"):
        destination = (
            Path(__file__).resolve().parents[3]
            / ".forge/local/self-maintenance-validation/real-agent"
        )
        destination.mkdir(parents=True, exist_ok=True)
        shutil.copy(
            root / ".forge/local/maintenance/candidates/INC-connected/review.json",
            destination / "review.json",
        )
        shutil.copy(
            root / ".forge/local/maintenance/candidates/INC-connected/agent/session.jsonl",
            destination / "session.jsonl",
        )
