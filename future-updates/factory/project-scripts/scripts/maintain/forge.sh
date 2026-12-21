#!/usr/bin/env bash
set -euo pipefail
exec "${FORGE_PYTHON:-packages/cli/.venv/bin/python}" .forge/scripts/maintain/forge.py "$@"
