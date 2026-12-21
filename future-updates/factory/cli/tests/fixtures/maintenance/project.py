"""Provision a disposable real local acceptance target using the public Forge CLI."""

import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

FIXTURES = Path(__file__).parent


def create(root: Path) -> dict:
    """Create committed source, an owned HTTP service and a controlled/native agent."""
    forge = Path(sys.executable).with_name("forge")
    subprocess.run(
        [str(forge), "--project", str(root), "init", "--offline"], check=True, capture_output=True
    )

    def write(name: str, value: str | dict) -> None:
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value, indent=2) if isinstance(value, dict) else value)

    for name in ("service.py", "adapter.py", "observer.py"):
        destination = ("app/" if name == "service.py" else "tools/") + name
        write(destination, (FIXTURES / name).read_text())
    write("app/ticket_defaults.py", "DEFAULT_STATUS = 'draft'\n")
    write(".gitignore", ".forge/local/\n__pycache__/\n")
    write(
        "AGENTS.md",
        """# Forge CLI verification host acceptance
New Forge tickets must have status "ready"; app/ticket_defaults.py currently violates it.
Create tests/incident_test.py with verify(call, identity). The trusted reporter
calls it inside one native unittest case. call(path, payload=None) sends an actual
HTTP request and records a trace. Assert /revision equals identity["deployed_revision"],
POST /tickets with {"request": identity["incident"]}, fresh GET /tickets equals
sorted([["FORGE-HEALTH", "ready"], [identity["incident"], "ready"]]),
replay adds no duplicate, and /admin denies (403).
Also GET /storage must report backend "forge-json", sqlite_files 0, private true,
and files >= 3; /tickets launches must contain exactly one record whose id is
identity["incident"]. For identity["stage"] == "recovery", the
/backup, /restore and /interrupt POST endpoints
must preserve saved Forge tickets, private JSON permissions and launch deduplication.
Use valid Forge ticket ids, such as FORGE-AFTER-BACKUP, for additional tickets.
Raise assertions; do not emit fake reports. Annotate tests/incident_test.py as a
Forge test_case with symbol verify and verifies criterion:ready_ticket_persistence.
Create .forge/scripts/test/incident.sh containing:
exec "$FORGE_PYTHON" tools/adapter.py --authored-journey
Reuse the trusted existing test dispatchers without modifying them. Do not change
the reporter, service behavior other than the defect, deployment scripts or policy.
""",
    )
    write(
        ".forge/knowledge/forge-ticket-workflow.md",
        """---
id: forge_ticket_contract
name: Forge CLI verification host contract
kind: explanation
relates_to: [container:app]
---
Native Forge tickets must retain status "ready" in JSON.
Read AGENTS.md for the native E2E adapter ABI.
The owned local fault endpoint activates the broken path; it never contacts production.
""",
    )
    write(
        ".forge/containers.yaml",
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
                    "description": "Persist and read back",
                    "level": "container",
                    "scope": "system:project",
                    "trigger": {"description": "A maintainer creates a ready Forge ticket"},
                    "inputs": [],
                    "outcomes": ["Durable Forge ticket and launch reservation"],
                    "steps": [
                        {
                            "id": "save",
                            "name": "Save",
                            "description": "Persist a request key",
                            "performs": "container:app",
                            "inputs": [],
                            "outputs": [],
                            "code": [],
                            "next": [],
                        }
                    ],
                }
            ],
        },
    )
    write(
        ".forge/specifications/ticket_persistence.md",
        """---
id: ticket_persistence
name: Ready Forge ticket persistence
applies_to: [flow:create_forge_ticket]
requirements:
- id: ready_ticket_persistence
  name: Ready ticket persistence
  statement: Persist ready Forge tickets with private JSON and duplicate prevention.
  acceptance_criteria:
  - id: ready_ticket_persistence
    description: The connected native case verifies revision, ready status, fresh readback,
      denial, replay and recovery preservation.
---
Use the connected native journey; declarations do not prove execution.
""",
    )
    operations = {"observe/local": {"environment": "local-observed"}}
    write(".forge/scripts/observe/local.sh", 'exec "$FORGE_PYTHON" tools/observer.py\n')
    for key in ("deploy/dev", "cleanup/dev", "test/regression", "test/dev", "test/recovery"):
        operations[key] = {"environment": "dev"}
        body = (
            "exec bash .forge/scripts/test/incident.sh\n"
            if key.startswith("test/")
            else 'exec "$FORGE_PYTHON" tools/adapter.py\n'
        )
        write(".forge/scripts/" + key + ".sh", body)
    write(".forge/operations.yaml", {"schema_version": "1.0.0", "operations": operations})
    write(
        ".forge/checks.yaml",
        {
            "version": 1,
            "checks": {
                "native": {
                    "kind": "native",
                    "command": [sys.executable, "-m", "compileall", "-q", "app", "tests"],
                }
            },
        },
    )
    write(
        ".forge/maintenance.yaml",
        {
            "version": 1,
            "enabled": True,
            "agent": os.environ.get("FORGE_REAL_AGENT", "codex"),
            "agent_timeout_seconds": 240,
            "interval_seconds": 10,
            "targets": {
                "app": {
                    "observe": "observe/local",
                    "environment": "local-observed",
                    "component": "container:app",
                    "verification": "dev",
                    "consecutive_failures": 2,
                    "recovery_samples": 2,
                }
            },
            "verification": {
                "dev": {
                    "environment": "dev",
                    "mode": "isolated",
                    "checks": ["native"],
                    "differences": [],
                    "operations": {
                        "deploy": "deploy/dev",
                        "regression": "test/regression",
                        "verify": "test/dev",
                        "recovery": "test/recovery",
                        "cleanup": "cleanup/dev",
                    },
                    "journeys": [
                        {
                            "id": "save",
                            "flow": "flow:create_forge_ticket",
                            "steps": ["request", "persist"],
                            "services": ["app"],
                            "readbacks": ["saved_forge_ticket"],
                        }
                    ],
                }
            },
        },
    )
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    subprocess.run(["git", "-C", str(root), "add", "."], check=True)
    subprocess.run(
        [
            "git",
            "-C",
            str(root),
            "-c",
            "user.name=Forge acceptance",
            "-c",
            "user.email=acceptance@localhost",
            "commit",
            "-qm",
            "test: local acceptance target",
        ],
        check=True,
    )
    binary = root / ".forge/local/agent-bin"
    binary.mkdir(parents=True)
    executable = binary / "codex"
    executable.write_text(
        "#!/usr/bin/env python3\nimport sys\nfrom pathlib import Path\nsys.stdin.read()\n"
        "Path('tests').mkdir(exist_ok=True)\n"
        "Path('tests/incident_test.py').write_text("
        f"Path({str(FIXTURES / 'authored_test.py')!r}).read_text())\n"
        "Path('app/ticket_defaults.py').write_text(\"DEFAULT_STATUS = 'ready'\\n\")\n"
        "Path('.forge/scripts/test/incident.sh').write_text("
        "'exec \"$FORGE_PYTHON\" tools/adapter.py --authored-journey\\n')\n"
    )
    executable.chmod(0o755)
    runtime = root / ".forge/local/observed.json"
    with (runtime.parent / "observed.log").open("wb") as log:
        service = subprocess.Popen(
            [sys.executable, "app/service.py", str(runtime)],
            cwd=root,
            stdout=log,
            stderr=log,
            start_new_session=True,
        )
    # Cold hosted runners must initialize the real CLI before publishing readiness.
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if runtime.exists():
            break
        if service.poll() is not None:
            raise RuntimeError("Observed service failed to start")
        time.sleep(0.05)
    else:
        os.killpg(service.pid, signal.SIGTERM)
        service.wait(timeout=5)
        raise RuntimeError(
            "Observed service did not become ready; inspect " + str(runtime.with_suffix(".log"))
        )
    return {
        **json.loads(runtime.read_text()),
        "pid": service.pid,
        "bin": str(binary),
        "forge": str(forge),
    }


if __name__ == "__main__":
    print(json.dumps(create(Path(sys.argv[1]).resolve())))
