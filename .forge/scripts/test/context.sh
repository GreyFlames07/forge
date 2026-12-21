#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_context
# name: Canonical agent context acceptance
# description: Delegate real model-context CLI and local viewer acceptance to the
#   native check inventory.
# component: component:repository_release_tools
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: context
#     requires:
#     - bash
#     - python3
#     - packages/cli/.venv/bin/python
#     arguments:
#     - --list
#     - --help
#     effects: Runs isolated real CLI and loopback viewer tests, with native pytest
#       output and exit status.
#     relates_to:
#     - code:shared_agent_context
#     - code:discover_model_context
#     - requirement:individual_file_authoring
#     environment: local_process
# verification:
#   required: []
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  cat <<'HELP'
Usage: bash .forge/scripts/test/context.sh [--list]
Real context CLI and loopback-viewer acceptance.
Runs only the native inventory check: context-e2e.
--list prints that check definition without executing it.
Use test/local.sh for selecting other check IDs or running the full inventory.
HELP
  exit 0
fi
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != "--list" ) ]]; then
  echo 'Unsupported arguments. Use --help; use test/local.sh for other check IDs.' >&2
  exit 2
fi

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$script_dir/local.sh" context-e2e "$@"
