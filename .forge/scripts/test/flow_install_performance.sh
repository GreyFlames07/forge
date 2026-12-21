#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_flow_install_performance
# name: Flow Install Performance
# description: Delegate the flow-install-performance native check without selecting unrelated
#   test categories.
# component: component:repository_release_tools
# verification:
#   required: []
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: flow_install_performance
#     requires:
#     - bash
#     - packages/cli/.venv/bin/python
#     - git
#     - apps/dashboard/dist/index.html
#     arguments:
#     - --list
#     - --help
#     effects: Executes only the flow-install-performance inventory entry; native output and failures
#       are preserved.
#     relates_to:
#     - requirement:verification_contract
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: flow_install_performance.sh [--list]; native check: flow-install-performance"
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo "Use --help or --list; this target selects one check." >&2
  exit 2
fi
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" flow-install-performance "$@"
