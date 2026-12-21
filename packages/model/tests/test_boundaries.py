"""Adversarial and semantic boundary cases for the public pipeline."""

import shutil
from copy import deepcopy
from pathlib import Path

import pytest

from forge_model import crawl, validate_model
from forge_model.schema import schema_errors

EXAMPLE = Path(__file__).resolve().parents[3] / "examples/forge_workspace"


def test_input_digest_changes_when_code_changes_without_annotation_changes(tmp_path: Path) -> None:
    """A model digest alone must not identify dirty implementation bytes."""
    shutil.copytree(
        EXAMPLE, tmp_path, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "local")
    )
    before = crawl(tmp_path)
    path = tmp_path / "src/knowledge.py"
    path.write_text(path.read_text().replace('return str(record["body"])', 'return "changed"'))
    after = crawl(tmp_path)
    assert before.source["model_digest"] == after.source["model_digest"]
    assert before.source["input_digest"] != after.source["input_digest"]
    assert schema_errors(after.to_dict(), "snapshot") == []


def test_flow_step_identity_is_unique() -> None:
    """Scoped IDs cannot collide even when their descriptions differ."""
    model = crawl(EXAMPLE).model
    model["flow"][0]["steps"].append(deepcopy(model["flow"][0]["steps"][0]))
    assert any(f.code == "duplicate_id" for f in validate_model(model).findings)


def test_duplicate_requirement_in_retired_document_is_still_invalid() -> None:
    """History cannot conceal duplicate identities inside an authored version."""
    model = crawl(EXAMPLE).model
    old = model["specification"][0]
    old["requirements"].append(deepcopy(old["requirements"][0]))
    replacement = deepcopy(old)
    replacement.update(
        id="replacement", supersedes="specification:knowledge_access", requirements=[]
    )
    model["specification"].append(replacement)
    assert any(f.code == "duplicate_id" for f in validate_model(model).findings)


def test_code_ownership_cannot_disagree_with_source_root(tmp_path: Path) -> None:
    """Explicit component links cannot relocate implementation to another container."""
    shutil.copytree(
        EXAMPLE, tmp_path, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "local")
    )
    import yaml

    p = tmp_path / ".forge/containers.yaml"
    data = yaml.safe_load(p.read_text())
    next(container for container in data["containers"] if container["id"] == "database")[
        "source_roots"
    ] = ["other"]
    p.write_text(yaml.safe_dump(data))
    (tmp_path / "other").mkdir()
    (tmp_path / "other/component.py").write_text(
        "# @forge:component\n# id: other\n# name: Other\n# description: Other owner\n"
        "# container: container:database\n# responsibilities: []\n# @forge:end\n"
    )
    p = tmp_path / "src/knowledge.py"
    p.write_text(
        p.read_text().replace(
            "# component: component:knowledge_repository", "# component: component:other"
        )
    )
    assert any(f.code == "source_ownership" for f in crawl(tmp_path).findings)


@pytest.mark.parametrize("field", ["next", "parallel"])
def test_flow_escape_is_not_accepted(field: str) -> None:
    """A branch cannot return to its fork or terminate before its join."""
    model = crawl(EXAMPLE).model
    flow = next(f for f in model["flow"] if f["level"] == "component")
    step = flow["steps"][1]
    step["next"] = [{"step": "prepare"}] if field == "next" else []
    assert any(
        f.code.startswith("parallel_") and f.severity == "error"
        for f in validate_model(model).findings
    )


# @forge:test_case
# id: suite_packages_model_tests_test_boundaries_py
# name: test_boundaries verification
# description: 'Build isolated model fixtures, extract or validate them and assert
#   model/diagnostic behavior. Authored cases: input digest changes when code changes
#   without annotation changes; flow step identity is unique; duplicate requirement
#   in retired document is still invalid; code ownership cannot disagree with source
#   root; flow escape is not accepted.'
# component: component:model_engine
# verifies: []
# @forge:end
