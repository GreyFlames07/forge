"""Native syntax facts for explicit architecture rules; no application imports."""

import ast
import fnmatch
import json
import subprocess
from pathlib import Path
from typing import Any

from .source import Repository


# @forge:code
# id: inspect_native_dependencies
# name: Inspect native dependencies
# description: Use Python AST and the project's TypeScript compiler to enforce explicit
#   import boundaries, exposing dynamic or unavailable analysis instead of guessing.
# component: component:model_engine
# symbol: dependency_findings
# verification:
#   required: []
# @forge:end
def dependency_findings(root: Path, rules: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Return violations and unsupported analysis for configured source rules."""
    repository = Repository(root)
    names = repository.git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    findings: list[dict[str, str]] = []
    for path in sorted(set(names.split("\0")) - {""}):
        matching = [
            r
            for r in rules
            if any(fnmatch.fnmatch(path, p) for p in r["paths"])
            and not any(fnmatch.fnmatch(path, p) for p in r.get("exclude", []))
        ]
        if not matching or not (root / path).exists():
            continue
        try:
            facts = native_facts(repository, path)
            if path.endswith((".ts", ".tsx", ".js", ".mjs")) and not facts["unsupported"]:
                from .extract import annotations

                for kind, record, _ in annotations(repository.read(path), path, ["//"]):
                    if (
                        kind in {"code", "test_case"}
                        and isinstance(record, dict)
                        and record.get("symbol")
                        and record["symbol"] not in facts["symbols"]
                    ):
                        findings.append(
                            {
                                "file": path,
                                "code": "missing_native_symbol",
                                "message": record["symbol"],
                            }
                        )
            for message in facts["unsupported"]:
                findings.append({"file": path, "code": "analysis_unavailable", "message": message})
            for module in facts["imports"]:
                if any(fnmatch.fnmatch(module, p) for r in matching for p in r["forbid"]):
                    findings.append({"file": path, "code": "forbidden_import", "message": module})
        except (ValueError, OSError, SyntaxError, subprocess.SubprocessError) as error:
            findings.append({"file": path, "code": "analysis_unavailable", "message": str(error)})
    return findings


def native_facts(repository: Repository, path: str) -> dict[str, list[str]]:
    """Parse supported language syntax and report uncertain dynamic dependencies."""
    text = repository.read(path)
    if path.endswith(".py"):
        tree = ast.parse(text)
        modules: list[str] = []
        unsupported: list[str] = []
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                modules.extend(alias.name for alias in node.names)
            elif isinstance(node, ast.ImportFrom):
                modules.append("." * node.level + (node.module or ""))
            elif isinstance(node, ast.Call) and (
                isinstance(node.func, ast.Name)
                and node.func.id == "__import__"
                or isinstance(node.func, ast.Attribute)
                and node.func.attr == "import_module"
            ):
                if (
                    node.args
                    and isinstance(node.args[0], ast.Constant)
                    and isinstance(node.args[0].value, str)
                ):
                    modules.append(node.args[0].value)
                else:
                    unsupported.append("Nonliteral module load")
        return {"imports": modules, "symbols": [], "unsupported": unsupported}
    if path.endswith((".ts", ".tsx", ".js", ".mjs")):
        # Resolve TypeScript from the closest project owning this source file.
        file = repository.safe_path(path)
        owner = next((p for p in file.parents if (p / "package.json").is_file()), repository.root)
        process = subprocess.run(
            ["node", str(Path(__file__).with_name("typescript-facts.mjs")), str(owner), str(file)],
            capture_output=True,
            text=True,
            timeout=15,
            check=False,
        )
        return json.loads(process.stdout)
    return {"imports": [], "symbols": [], "unsupported": ["Unsupported source language"]}
