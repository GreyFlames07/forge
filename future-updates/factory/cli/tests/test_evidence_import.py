"""External native evidence imports without executing a customer script."""

import json
from pathlib import Path

import pytest
from conftest import settings

from forge_cli.main import main
from forge_cli.store import Store
from forge_cli.test_evidence import test_evidence as exported_evidence


def external_report(root: Path, directory: Path) -> dict:
    """Produce a real native report with explicit external identity."""
    directory.mkdir()
    project = json.loads((root / ".forge/settings.json").read_text())
    result = {
        "schema_version": "1.0.0",
        "run_id": "external-ci-123",
        "repository_id": project["localId"],
        "environment": "dev",
        "actual_sha": "abc123",
        "working_tree_digest": None,
        "state": "succeeded",
        "reports": [{"format": "junit", "path": "junit.xml"}],
    }
    (directory / "junit.xml").write_text(
        '<testsuite><testcase classname="Auth" name="check"/></testsuite>'
    )
    (directory / "result.json").write_text(json.dumps(result))
    return result


def test_external_import_keeps_identity_deduplicates_and_does_not_run(
    root: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    directory = tmp_path / "external"
    result = external_report(root, directory)
    settings(root, {"test/dev": {"case_tests": {"Auth::check": "test_case:auth"}}})
    args = ["--project", str(root), "evidence", "import", str(directory), "--operation", "test/dev"]
    assert main(args) == 0
    run = json.loads(capsys.readouterr().out)
    assert run["origin"] == "imported" and run["state"] == "succeeded"
    assert run["source"] == {"actual_sha": "abc123", "working_tree_digest": None}
    assert run["result"]["tests"][0]["status"] == "passed"
    assert run["result"]["tests"][0]["test_case"] == "test_case:auth"
    assert (Store(root).directory(run["id"]) / "junit.xml").read_bytes() == (
        directory / "junit.xml"
    ).read_bytes()
    assert main(args) == 0
    capsys.readouterr()
    assert len(Store(root).list()) == 1
    # A matching revision with two unknown digests must never imply freshness.
    monkeypatch.setattr(
        "forge_cli.test_evidence.source_identity",
        lambda _: {"actual_sha": "abc123", "working_tree_digest": None},
    )
    records = exported_evidence(root, {"test_case:auth"}, result["repository_id"])["records"]
    assert len(records) == 1 and records[0]["current"] is False
    # Changing an already imported artifact cannot rewrite its historical identity.
    (directory / "junit.xml").write_text(
        '<testsuite><testcase classname="Auth" name="different"/></testsuite>'
    )
    assert main(args) == 2
    assert "different evidence" in capsys.readouterr().out
    assert Store(root).get(run["id"])["result"]["tests"][0]["id"] == "Auth::check"


@pytest.mark.parametrize("invalid", ["repository", "failed", "missing", "traversal"])
def test_external_import_rejects_invalid_evidence_without_a_run(
    root: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str], invalid: str
) -> None:
    directory = tmp_path / "external"
    result = external_report(root, directory)
    if invalid == "repository":
        result["repository_id"] = "other-project"
    elif invalid == "failed":
        (directory / "junit.xml").write_text(
            '<testsuite><testcase name="broken"><failure/></testcase></testsuite>'
        )
    elif invalid == "missing":
        (directory / "junit.xml").unlink()
    else:
        result["reports"][0]["path"] = "../outside.xml"
        (directory.parent / "outside.xml").write_text('<testsuite><testcase name="x"/></testsuite>')
    (directory / "result.json").write_text(json.dumps(result))
    assert main(["--project", str(root), "evidence", "import", str(directory)]) == 2
    assert json.loads(capsys.readouterr().out)["error"]
    assert Store(root).list() == []


def test_external_failed_report_stays_failed(
    root: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """A failed CI report is useful evidence and must remain visibly failed."""
    directory = tmp_path / "external"
    result = external_report(root, directory)
    result["state"] = "failed"
    (directory / "result.json").write_text(json.dumps(result))
    (directory / "junit.xml").write_text(
        '<testsuite><testcase name="broken"><failure message="assertion"/></testcase></testsuite>'
    )
    assert main(["--project", str(root), "evidence", "import", str(directory)]) == 1
    run = json.loads(capsys.readouterr().out)
    assert run["state"] == "failed"
    assert run["result"]["tests"][0]["status"] == "failed"
    assert Store(root).get(run["id"])["state"] == "failed"


def test_concurrent_identical_import_has_one_artifact_writer(
    root: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Concurrent callers reuse one import rather than truncating each other's files."""
    import shutil
    import threading
    import time
    from concurrent.futures import ThreadPoolExecutor

    from forge_cli.evidence import import_evidence

    directory = tmp_path / "external"
    external_report(root, directory)
    barrier = threading.Barrier(4)
    original_copy = shutil.copyfile
    copies = []
    counter_lock = threading.Lock()

    def counted_copy(source: Path, target: Path) -> str:
        with counter_lock:
            copies.append(str(target))
        time.sleep(0.05)
        return original_copy(source, target)

    monkeypatch.setattr(shutil, "copyfile", counted_copy)

    def import_together(_: int) -> dict:
        barrier.wait(timeout=5)
        return import_evidence(root, directory)

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(import_together, range(4)))
    assert all(run["state"] == "succeeded" for run in results)
    assert len(copies) == 1


def test_interrupted_import_can_resume_same_evidence(root: Path, tmp_path: Path) -> None:
    """A reservation left by an interrupted copy can safely resume without executing work."""
    from forge_cli.evidence import import_evidence

    directory = tmp_path / "external"
    external_report(root, directory)
    run = import_evidence(root, directory)
    store = Store(root)
    store.update(run["id"], state="queued", result=None)
    (store.directory(run["id"]) / "junit.xml").unlink()
    restored = import_evidence(root, directory)
    assert restored["state"] == "succeeded"
    assert (store.directory(run["id"]) / "junit.xml").read_bytes() == (
        directory / "junit.xml"
    ).read_bytes()
