"""Flow contracts exercised through the real model CLI and extraction pipeline."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

from forge_model import crawl

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


# @forge:test_case
# id: flow_compile_documentation_01
# name: Compile documentation reports invalid source and recovers
# description: The real model CLI rejects an invalid symbol, then emits and persists a clean
#   snapshot after repair.
# verifies:
# - criterion: criterion:flow_compile_documentation_01_behavior
#   description: The real model CLI rejects an invalid symbol, then emits and persists a clean
#     snapshot after repair.
# symbol: test_compile_documentation_reports_invalid_source_and_recovers
# @forge:end
def test_compile_documentation_reports_invalid_source_and_recovers(tmp_path: Path) -> None:
    """The public command rejects broken references and recovers after source repair."""
    project = tmp_path / "project"
    shutil.copytree(EXAMPLE, project, ignore=shutil.ignore_patterns("local", "__pycache__"))
    source = project / "src/knowledge.py"
    original = source.read_text()
    source.write_text(original.replace("# symbol: read_document", "# symbol: missing_flow_symbol"))
    failed = subprocess.run(
        [sys.executable, "-m", "forge_model", str(project)], capture_output=True, text=True
    )
    assert failed.returncode != 0
    assert any(f["severity"] == "error" for f in json.loads(failed.stdout)["findings"])
    source.write_text(original)
    recovered = subprocess.run(
        [sys.executable, "-m", "forge_model", str(project), "--write"],
        capture_output=True,
        text=True,
    )
    assert recovered.returncode == 0, recovered.stderr
    snapshot = json.loads(recovered.stdout)
    assert snapshot["model"]["system"]["id"] == "forge_workspace"
    assert not [f for f in snapshot["findings"] if f["severity"] == "error"]
    assert json.loads((project / ".forge/local/model.json").read_text()) == snapshot


# @forge:test_case
# id: flow_compile_model_pipeline_02
# name: Compile pipeline preserves source without executing it
# description: Crawling emits deterministic source evidence without executing source and rejects
#   a broken symbol anchor.
# verifies:
# - criterion: criterion:flow_compile_model_pipeline_02_behavior
#   description: Crawling emits deterministic source evidence without executing source and
#     rejects a broken symbol anchor.
# symbol: test_compile_pipeline_preserves_source_without_executing_it
# @forge:end
def test_compile_pipeline_preserves_source_without_executing_it(tmp_path: Path) -> None:
    """Extraction emits deterministic source evidence and rejects an invalid anchor."""
    project = tmp_path / "project"
    shutil.copytree(EXAMPLE, project, ignore=shutil.ignore_patterns("local", "__pycache__"))
    source = project / "src/knowledge.py"
    source.write_text(source.read_text() + '\nraise RuntimeError("must never import")\n')
    first = crawl(project).to_dict()
    assert not [f for f in first["findings"] if f["severity"] == "error"]
    assert first == crawl(project).to_dict()
    assert first["locations"]["code:read_document"]["file"] == "src/knowledge.py"
    assert first["source"]["files"]["src/knowledge.py"]
    source.write_text(source.read_text().replace("# symbol: read_document", "# symbol: absent"))
    assert any(f.severity == "error" for f in crawl(project).findings)
