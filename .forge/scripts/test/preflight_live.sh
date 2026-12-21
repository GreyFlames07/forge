#!/usr/bin/env bash
set -euo pipefail
if [[ "${1:-}" == "--help" ]]; then
  echo 'Usage: preflight_live.sh; verify the native toolchain and read a real temporary model server.'
  exit 0
fi
if [[ "$#" -ne 0 ]]; then
  echo 'No arguments accepted.' >&2
  exit 2
fi
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
python="$repo_root/packages/cli/.venv/bin/python"
[[ -x "$python" ]] || { echo 'Missing development CLI environment.' >&2; exit 1; }
cd -- "$repo_root"
exec "$python" - <<'PY'
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path
from forge_cli.project import initialize
with tempfile.TemporaryDirectory(prefix="forge-live-preflight-") as temporary:
    root = Path(temporary)
    initialize(root, ["codex"])
    process = subprocess.Popen(
        [sys.executable, "-m", "forge_cli.dashboard", str(root), "0", "--parent-stdin"],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
    )
    try:
        assert process.stdout
        port = json.loads(process.stdout.readline())["port"]
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=10) as response:
            assert json.load(response)["mode"] == "read-only"
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/forge-model.json", timeout=30) as response:
            assert json.load(response)["model"]["system"]["id"] == "project"
        print("Live preflight: real local model server and CLI available.")
    finally:
        process.terminate()
        process.communicate(timeout=10)
PY
# @forge:code
# id: live_verification_preflight
# name: Real local infrastructure preflight
# description: Boot and read an actual temporary model server and clean up its process before returning.
# component: component:repository_release_tools
# verification:
#   required: []
#   additional:
#   - type: system.happy
#     environment: live
#   exceptions:
#   - type: unit.happy
#     reason: Readiness is an infrastructure harness whose positive acceptance must boot and read
#       a real server rather than mock it.
#     owner: Forge maintainers
#     review_condition: Pure readiness-planning logic is extracted.
# @forge:end
