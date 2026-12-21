#!/usr/bin/env bash
set -euo pipefail
# scope in .forge/cloud.yaml selects an existing, authenticated Docker context.
# Replace this authority with your provider's deployment implementation as needed.
exec "${FORGE_PYTHON:-python3}" -m forge_cli.cloud_docker
