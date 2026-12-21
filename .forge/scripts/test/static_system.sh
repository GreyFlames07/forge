#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_static_system
# name: Static System
# description: Delegate the static-system native check without selecting unrelated
#   test categories.
# component: component:repository_release_tools
# verification:
#   required: []
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: static_system
#     requires:
#     - bash
#     - node
#     - npm
#     - apps/marketing/node_modules
#     - Playwright Chromium
#     arguments:
#     - --list
#     - --help
#     effects: Executes only the static-system inventory entry; native output and
#       failures are preserved.
#     relates_to:
#     - requirement:verification_contract
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "Usage: static_system.sh [--list]; native check: static-system"
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo "Use --help or --list; this target selects one check." >&2
  exit 2
fi
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" static-system "$@"
