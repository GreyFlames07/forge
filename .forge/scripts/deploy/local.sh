#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_deploy_local
# name: Canonical local viewer startup
# description: Start or reuse this repository's read-only loopback viewer with no browser, worker
#   or deployment tracker.
# component: component:repository_release_tools
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: deploy
#     target: local
#     requires:
#     - bash
#     - packages/cli/.venv/bin/python
#     - apps/dashboard/dist/index.html
#     arguments:
#     - --port PORT
#     - --help
#     effects: Starts or reuses a local read-only viewer; prints its URL/PID. Does not deploy a
#       hosted Forge service.
#     relates_to:
#     - container:workbench_cli
#     - container:dashboard_browser
#     - flow:inspect_system_context
#     - requirement:canonical_native_entrypoints
# verification:
#   required: []
#   additional:
#   - type: system.happy
#     environment: live
#   exceptions:
#   - type: unit.happy
#     reason: The positive startup contract requires an actual viewer process and socket; the connected
#       canonical-script journey asserts the URL, identity and read-only endpoints. Argument rejection
#       is tested in isolation.
#     owner: Forge maintainers
#     review_condition: Startup planning is extracted into a pure function.
# @forge:end

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  cat <<'HELP'
Usage: bash .forge/scripts/deploy/local.sh [--port PORT]
Start or reuse this checkout's read-only loopback Forge viewer; print JSON URL/PID.
The default port is 4174. No browser opens and no remote deployment runs.
Prerequisites: make cli-install; npm --prefix apps/dashboard ci; make dashboard-build.
FORGE_PYTHON may select another Python environment containing the current Forge CLI.
JSON includes started: true/false. Stop only a process you started; preserve reused viewers.
HELP
  exit 0
fi
cd -- "$repo_root"
port=4174
if [[ "$#" -gt 0 ]]; then
  if [[ "$#" -ne 2 || "$1" != "--port" ]]; then
    echo 'Unsupported arguments. Use --help or --port PORT; the checkout is fixed by this script.' >&2
    exit 2
  fi
  port="$2"
fi
python="${FORGE_PYTHON:-$repo_root/packages/cli/.venv/bin/python}"
if [[ ! -x "$python" ]] && ! command -v "$python" >/dev/null 2>&1; then
  echo 'Missing Forge Python environment. Run make cli-install, then build the dashboard.' >&2
  exit 2
fi
exec "$python" -m forge_cli --project "$repo_root" launch --port "$port" --no-browser --json
