#!/usr/bin/env bash
set -euo pipefail
exec "${FORGE_PYTHON:-packages/cli/.venv/bin/python}" scripts/track_deployments.py deploy "$@"
