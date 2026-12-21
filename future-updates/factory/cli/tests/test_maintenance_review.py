"""Retained dashboard review must survive cleanup and reject altered evidence."""

import hashlib
import shutil
from pathlib import Path

import pytest
from forge_model.source import Repository
from test_execution_integrity import commit

from forge_cli.file_records import Records
from forge_cli.maintenance_review import archive, artifact, detail, listing


# @forge:test_case
# id: maintenance_retained_dashboard_review
# name: Retained dashboard review
# description: Snapshot actual committed changes and genuine hashed evidence, remove the
#   original source worktree, and reject traversal, unregistered and tampered artifacts.
# verifies:
# - criterion: criterion:maintenance_review_packet
#   description: Code, tests and evidence remain reviewable without temporary environments.
# @forge:end
def test_review_survives_source_cleanup_and_checks_integrity(root: Path, tmp_path: Path) -> None:
    source = root / "source"
    source.mkdir()
    (source / "value.py").write_text("VALUE = 'broken'\n")
    commit(source)
    baseline = Repository(source).git("rev-parse", "HEAD").strip()
    (source / "value.py").write_text("VALUE = 'fixed'\n")
    test = source / "tests/test_value.py"
    test.parent.mkdir()
    test.write_text("def test_value():\n    assert VALUE == 'fixed'\n")
    Repository(source).git("add", ".")
    Repository(source).git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@localhost",
        "commit",
        "-qm",
        "fix: record value",
    )
    candidate = Repository(source).git("rev-parse", "HEAD").strip()
    job = source / ".forge/local/maintenance/candidates/INC-test/candidate"
    report = job / ".forge/local/runs/run-test/report.xml"
    report.parent.mkdir(parents=True)
    report.write_text("<testcase><failure>Expected fixed, got broken</failure></testcase>")
    Records(job / ".forge/local/runs", "run").put(
        "run-test",
        {
            "run": {
                "id": "run-test",
                "result": {
                    "artifact_sha256": {
                        "report.xml": hashlib.sha256(report.read_bytes()).hexdigest()
                    }
                },
            }
        },
    )
    packet = {
        "incident": "INC-test",
        "baseline": baseline,
        "candidate": candidate,
        "branch": "codex/proposal",
        "state": "awaiting_review",
        "runs": [
            {
                "stage": "baseline-regression",
                "tree": "candidate",
                "id": "run-test",
                "artifacts": ["report.xml"],
                "state": "failed",
                "cases": [{"status": "failed"}],
            }
        ],
    }
    stored = archive(root, source, packet, label="Local demonstration")
    shutil.rmtree(source)
    review = detail(root, stored["id"])
    assert "-VALUE = 'broken'" in review["diff"]
    assert "+VALUE = 'fixed'" in review["diff"]
    assert any(
        f["path"] == "tests/test_value.py" and "fixed" in f["content"] for f in review["files"]
    )
    assert listing(root)[0]["label"] == "Local demonstration"
    retained = artifact(root, stored["id"], "baseline-regression", "report.xml")
    assert "Expected fixed" in retained.read_text()
    with pytest.raises(ValueError):
        artifact(root, "../escape", "baseline-regression", "report.xml")
    with pytest.raises(ValueError):
        artifact(root, stored["id"], "baseline-regression", "../secret")
    retained.write_text("tampered")
    with pytest.raises(ValueError, match="changed"):
        artifact(root, stored["id"], "baseline-regression", "report.xml")
