"""Native syntax checks discriminate real imports, missing symbols and type errors."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest
from test_history import git

from forge_model.source_facts import dependency_findings

ROOT = Path(__file__).resolve().parents[3]
TYPESCRIPT = ROOT / "apps/dashboard/node_modules/typescript"


# @forge:test_case
# id: native_architecture_boundary_checks
# name: Native architecture boundary checks
# description: Parse actual Python/TypeScript source, reject forbidden imports and
#   nonexistent anchors, then run the real compiler against incompatible and valid types.
# verifies:
# - criterion: criterion:maintenance_native_contracts
#   description: Native AST and compiler failures distinguish invalid symbols and types.
# - criterion: criterion:maintenance_dependency_enforcement
#   description: Real imports are rejected while strings and comments are not treated as imports.
# @forge:end
def test_python_imports_are_syntax_facts(tmp_path: Path) -> None:
    git(tmp_path, "init")
    (tmp_path / "source.py").write_text(
        "# import forbidden\ntext = 'import forbidden'\nimport allowed\n"
    )
    rules = [{"paths": ["*.py"], "forbid": ["forbidden*"]}]
    assert dependency_findings(tmp_path, rules) == []
    (tmp_path / "source.py").write_text("import forbidden.module\n")
    assert dependency_findings(tmp_path, rules)[0]["code"] == "forbidden_import"


@pytest.mark.skipif(
    not TYPESCRIPT.is_dir() or not shutil.which("node"),
    reason="Project TypeScript toolchain not installed",
)
def test_typescript_symbols_imports_and_native_types(tmp_path: Path) -> None:
    git(tmp_path, "init")
    (tmp_path / "package.json").write_text(json.dumps({"name": "native-boundary-test"}))
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules/typescript").symlink_to(TYPESCRIPT, target_is_directory=True)
    source = tmp_path / "source.ts"
    source.write_text(
        "// @forge:code\n// id: entry\n// symbol: missing\n// @forge:end\n"
        "import pg from 'pg';\nexport const actual: string = 123;\n"
    )
    findings = dependency_findings(tmp_path, [{"paths": ["*.ts"], "forbid": ["pg"]}])
    assert {f["code"] for f in findings} == {"forbidden_import", "missing_native_symbol"}
    source.write_text("export const actual: string = 123;\n")
    args = ["node", str(TYPESCRIPT / "bin/tsc"), "--noEmit", "--skipLibCheck", str(source)]
    assert subprocess.run(args, capture_output=True, check=False).returncode != 0
    source.write_text("export const actual: string = 'valid';\n")
    assert subprocess.run(args, capture_output=True, check=False).returncode == 0
