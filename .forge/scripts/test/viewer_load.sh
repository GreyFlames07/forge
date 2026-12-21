#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_viewer_load
# name: Viewer Load
# description: Delegate the viewer-load native check without selecting unrelated test
#   categories.
# component: component:repository_release_tools
# verification:
#   required: []
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: viewer_load
#     requires:
#     - bash
#     - packages/cli/.venv/bin/python
#     arguments:
#     - --list
#     - --help
#     effects: Executes only the viewer-load inventory entry; native output and failures
#       are preserved.
#     relates_to:
#     - requirement:verification_contract
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: viewer_load.sh [--list]; native check: viewer-load"
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo "Use --help or --list; this target selects one check." >&2
  exit 2
fi
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" viewer-load "$@"
