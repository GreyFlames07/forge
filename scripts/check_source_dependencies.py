"""Check actual imports using Forge's native syntax analyzers and project policy."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "packages/model/src"))

from forge_model.source_facts import dependency_findings


def main() -> int:
    """Apply configured boundaries to a CI shard's installed language toolchain."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scope", default="")
    args = parser.parse_args()
    inventory = json.loads((ROOT / ".forge/checks.yaml").read_text())
    rules = []
    for item in inventory.get("dependencies", []):
        paths = [path for path in item["paths"] if path.startswith(args.scope)]
        if paths:
            rules.append({**item, "paths": paths})
    findings = dependency_findings(ROOT, rules)
    print(
        json.dumps(
            {"scope": args.scope, "rules": len(rules), "findings": findings}, indent=2
        )
    )
    return int(bool(findings))


if __name__ == "__main__":
    raise SystemExit(main())
# @forge:code
# id: check_native_dependencies
# name: Native dependency checks
# description: Inspect actual imports against the declared repository dependency policy.
# component: component:repository_release_tools
# verification:
#   required: []
# @forge:end
