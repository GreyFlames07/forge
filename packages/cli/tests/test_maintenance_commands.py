"""Exercise interrupted native dispatch through the public installed Forge command."""

import json
import os
import signal
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


# @forge:test_case
# id: maintenance_process_interruption
# name: Maintenance process interruption
# description: Kill the actual Forge command after durable dispatch and native-agent
#   startup, restart through the CLI, and assert one blocked incident without redispatch.
# verifies:
# - criterion: criterion:maintenance_incident_single_dispatch
#   description: An actual process interruption preserves the reservation and candidate identity.
# @forge:end
def test_public_command_recovers_interrupted_dispatch(tmp_path: Path) -> None:
    """Keep an uncertain native session blocked after a hard supervisor interruption."""
    fixture = Path(__file__).parent / "fixtures/maintenance/project.py"
    clean_env = {k: v for k, v in os.environ.items() if not k.startswith("FORGE_")}
    setup = json.loads(
        subprocess.check_output(
            [sys.executable, str(fixture), str(tmp_path)],
            env=clean_env,
            text=True,
            # Include initialization/commit work plus the fixture's bounded readiness wait.
            timeout=180,
        )
    )
    binary = Path(setup["bin"]) / "codex"
    marker = binary.parent / "paused.json"
    binary.write_text(
        "#!/usr/bin/env python3\nimport json,os,sys,time\nfrom pathlib import Path\n"
        "sys.stdin.read()\n"
        f"Path({str(marker)!r}).write_text(json.dumps({{'pid':os.getpid()}}))\n"
        "time.sleep(90)\n"
    )
    env = {**clean_env, "PATH": setup["bin"] + os.pathsep + os.environ["PATH"]}

    def cli() -> dict:
        return json.loads(
            subprocess.check_output(
                [
                    setup["forge"],
                    "--project",
                    str(tmp_path),
                    "maintenance",
                    "run",
                    "--once",
                    "--json",
                ],
                env=env,
                text=True,
                timeout=20,
            )
        )

    process = None
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{setup['port']}/fault", data=b"{}")
        with urllib.request.urlopen(req, timeout=5):
            pass
        assert cli()["incidents"] == []  # First failing observation is below the threshold.
        with (tmp_path / ".forge/local/interrupted.log").open("w") as log:
            process = subprocess.Popen(
                [setup["forge"], "--project", str(tmp_path), "maintenance", "run", "--once"],
                env=env,
                stdout=log,
                stderr=log,
            )
        deadline = time.monotonic() + 20
        while not marker.exists():
            assert process.poll() is None, "Supervisor exited before native dispatch"
            assert time.monotonic() < deadline, "Native coding process did not start"
            time.sleep(0.1)
        process.kill()
        process.wait(timeout=10)
        first = cli()["incidents"]
        assert len(first) == 1
        assert first[0]["state"] == "blocked"
        assert first[0]["dispatch"] == "unknown"
        assert first[0]["attempts"] == 1
        second = cli()["incidents"]
        assert second[0]["id"] == first[0]["id"]
        assert second[0]["attempts"] == 1
        assert len(list((tmp_path / ".forge/local/maintenance/dispatches").glob("*.json"))) == 1
        assert len(list((tmp_path / ".forge/local/maintenance/candidates").glob("INC-*"))) == 1
    finally:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait(timeout=10)
        if marker.exists():
            os.killpg(json.loads(marker.read_text())["pid"], signal.SIGTERM)
        os.kill(setup["pid"], signal.SIGTERM)
