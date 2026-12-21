#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_flow_viewer_performance
# name: Flow Viewer Performance
# description: Delegate the flow-viewer-performance native check without selecting unrelated
#   test categories.
# component: component:repository_release_tools
# verification:
#   required: []
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: flow_viewer_performance
#     requires:
#     - bash
#     - packages/cli/.venv/bin/python
#     - git
#     - apps/dashboard/dist/index.html
#     arguments:
#     - --list
#     - --help
#     effects: Executes only the flow-viewer-performance inventory entry; native output and failures
#       are preserved.
#     relates_to:
#     - requirement:verification_contract
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: flow_viewer_performance.sh [--list]; native check: flow-viewer-performance"
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo "Use --help or --list; this target selects one check." >&2
  exit 2
fi
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" flow-viewer-performance "$@"
