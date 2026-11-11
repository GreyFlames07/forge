#!/usr/bin/env bash
set -euo pipefail
# The runner executes a captured script copy with the project as its working directory.
if [[ -z "${FORGE_INPUT:-}" ]]; then
  cd "$(dirname "${BASH_SOURCE[0]}")/../../.."
fi
if (( $# )); then
  echo "This observer is bound to local; select another environment script instead." >&2
  exit 2
fi
exec "${FORGE_PYTHON:-python3}" -m forge_cli.monitoring --environment local
