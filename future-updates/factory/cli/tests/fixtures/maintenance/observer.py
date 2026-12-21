"""Observe an actual owned local HTTP target through a Forge observation script."""

import json
import os
import time
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
target = json.loads(Path(".forge/local/observed.json").read_text())
started = time.monotonic()
with urllib.request.urlopen(f"http://127.0.0.1:{target['port']}/health", timeout=5) as response:
    observed = json.load(response)
result = {
    "schema_version": "1.0.0",
    "run_id": request["id"],
    "repository_id": request["repository_id"],
    "environment": request["environment"],
    "actual_sha": request["source"]["actual_sha"],
    "working_tree_digest": request["source"]["working_tree_digest"],
    "state": "succeeded" if observed["healthy"] else "failed",
    "maintenance_observation": {
        "healthy": observed["healthy"],
        "environment": request["environment"],
        "component": "container:app",
        "observed_at": datetime.now(UTC).isoformat(),
        "revision": observed["revision"],
        "signals": {"duration_ms": (time.monotonic() - started) * 1000},
    },
}
Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
raise SystemExit(0 if observed["healthy"] else 1)
