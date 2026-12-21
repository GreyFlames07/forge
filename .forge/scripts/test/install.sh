#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_install
# name: Canonical native installer acceptance
# description: Delegate the installer journey to its authoritative native check ID.
# component: component:repository_release_tools
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: install
#     requires:
#     - bash
#     - python3
#     - uv
#     - node
#     - npm
#     - git
#     arguments:
#     - --list
#     - --help
#     effects: Builds native release artifacts and tests installation in an isolated
#       temporary home. Does not publish a release.
#     relates_to:
#     - flow:install_open_source_forge
#     - code:manage_customer_installation
#     - requirement:customer_installation
#     environment: local_distribution
# verification:
#   required: []
# @forge:end

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  cat <<'HELP'
Usage: bash .forge/scripts/test/install.sh [--list]
Isolated native installation, upgrade and uninstall acceptance.
Runs only the native inventory check: customer-install-e2e.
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
exec bash "$script_dir/local.sh" customer-install-e2e "$@"
