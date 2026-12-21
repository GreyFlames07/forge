#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_flow_zap
# name: Flow ZAP
# description: Delegate the flow-zap native check without selecting unrelated
#   test categories.
# component: component:repository_release_tools
# verification:
#   required: []
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: flow_zap
#     requires:
#     - bash
#     - packages/cli/.venv/bin/python
#     - git
#     - apps/dashboard/dist/index.html
#     arguments:
#     - --list
#     - --help
#     effects: Executes only the flow-zap inventory entry; native output and failures
#       are preserved.
#     relates_to:
#     - requirement:verification_contract
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: flow_zap.sh [--list]; native check: flow-zap"
  echo "Requires Java 17, ZAP 2.17.1, native-build tools and Chromium (see README)."
  echo "Set FORGE_ZAP_EXECUTABLE to a custom zap.sh launcher."
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo "Use --help or --list; this target selects one check." >&2
  exit 2
fi
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" flow-zap "$@"
