#!/usr/bin/env bash
set -euo pipefail
# @forge:code
# id: canonical_test_local
# name: Canonical native product tests
# description: Run selected native check IDs from the single repository inventory;
#   no Forge runner protocol.
# component: component:repository_release_tools
# extensions:
#   org.forge.script:
#     schema_version: 1.0.0
#     operation: test
#     target: local
#     requires:
#     - bash
#     - python3
#     arguments:
#     - '[CHECK_ID ...]'
#     - --list
#     - --help
#     effects: Runs repository-native checks; exit status is the gate. Additional
#       toolchains depend on selected check IDs.
#     relates_to:
#     - container:workbench_cli
#     - container:dashboard_browser
#     - container:commercial_browser
#     - component:model_engine
#     - requirement:canonical_native_entrypoints
#     environment: local_process
# verification:
#   required: []
# @forge:end

# Anchor all native commands to this checkout, including paths containing spaces.
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
cd -- "$repo_root"
exec "${FORGE_PYTHON:-python3}" scripts/run_product_check.py "$@"
