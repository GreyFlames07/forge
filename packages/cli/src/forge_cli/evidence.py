"""Validate optional source-linked evidence independently of script execution."""

import hashlib
import math
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from .common import CliError, now, read_object, safe

# @forge:code
# id: validate_run_evidence
# name: Validate Run Evidence
# description: Validate run/source/target identity, artifact containment and hashes; reject missing,
#   skipped-only or failing test evidence.
# component: component:cli_runner
# symbol: validate_result
# @forge:end


def validate_result(run: dict[str, Any], directory: Path) -> dict[str, Any]:
    """Reject missing, mismatched or empty evidence before declaring success."""
    path = directory / "result.json"
    if path.is_symlink() or not path.exists():
        raise CliError("Script did not produce a regular result.json")
    result = read_object(path)
    from .common import validate_contract

    validate_contract(result, "result")
    for name, expected in {
        "schema_version": "1.0.0",
        "run_id": run["id"],
        "repository_id": run["repository_id"],
        "environment": run["environment"],
    }.items():
        if name not in result or result[name] != expected:
            raise CliError(f"Result identity mismatch: {name}")
    expected_sha = run.get("resolved_ref") or run["source"]["actual_sha"]
    if "actual_sha" not in result or result["actual_sha"] != expected_sha:
        raise CliError("Result identity mismatch: actual_sha")
    if result.get("working_tree_digest") != run["source"]["working_tree_digest"]:
        raise CliError("Result identity mismatch: working_tree_digest")
    if result.get("state") not in {"succeeded", "failed"}:
        raise CliError("Result state must be succeeded or failed")
    if run.get("target_deployment") and result.get("target_deployment") != run["target_deployment"]:
        raise CliError("Evidence belongs to a different deployment")
    reports = result.get("reports", [])
    if reports:
        from .reports import normalize

        result["tests"] = normalize(directory, reports, run["settings"].get("case_criteria", {}))
    collected = now()
    tests = result.get("tests", [])
    ids = [test["id"] for test in tests]
    if len(set(ids)) != len(ids):
        raise CliError("Duplicate test IDs")
    case_tests = run["settings"].get("case_tests", {})
    for test in tests:
        mapped = case_tests.get(test["id"])
        if mapped and test.get("test_case") not in (None, mapped):
            raise CliError("Conflicting test-case mapping")
        test["test_case"] = mapped or test.get("test_case")
        test.setdefault("criteria", run["settings"].get("case_criteria", {}).get(test["id"], []))
        test.setdefault("duration_ms", None)
        test.setdefault("completed_at", collected)
        timestamp = datetime.fromisoformat(test["completed_at"].replace("Z", "+00:00"))
        if timestamp.tzinfo is None:
            raise CliError("Test completion time must include a timezone")
        test["completed_at"] = timestamp.astimezone(UTC).isoformat()
        duration = test["duration_ms"]
        if duration is not None and not math.isfinite(duration):
            raise CliError("Test duration must be finite")
    validate_contract(result, "result")
    artifacts = result.get("artifacts", []) + [report["path"] for report in reports]
    if not isinstance(artifacts, list):
        raise CliError("artifacts must be an array of relative paths")
    hashes = {}
    for artifact in artifacts:
        if Path(artifact).as_posix() == "run.json":
            raise CliError("Evidence artifact uses a reserved run filename")
        path = safe(directory, artifact)
        if not path.is_file():
            raise CliError("Evidence artifact is missing")
        with path.open("rb") as stream:
            hashes[artifact] = hashlib.file_digest(stream, "sha256").hexdigest()
    if run["operation"] == "test" and result["state"] == "succeeded":
        tests = result.get("tests", [])
        if not isinstance(tests, list) or not tests or not artifacts:
            raise CliError("Test success requires native report artifacts and test cases")
        ids = []
        for test in tests:
            if not isinstance(test, dict) or not isinstance(test.get("id"), str):
                raise CliError("Each test must have a stable string ID")
            if test.get("status") not in {"passed", "failed", "skipped", "error"}:
                raise CliError("Unknown test status")
            ids.append(test["id"])
        if len(set(ids)) != len(ids):
            raise CliError("Duplicate test IDs")
        if any(test["status"] in {"failed", "error"} for test in tests):
            raise CliError("Test evidence contains failures")
        if not any(test["status"] == "passed" for test in tests):
            raise CliError("Skipped-only evidence cannot pass")
        required = set(run["settings"].get("required_criteria", []))
        covered = {
            criterion
            for test in tests
            if test["status"] == "passed"
            for criterion in test.get("criteria", [])
        }
        if required - covered:
            raise CliError("Required acceptance criteria lack passing evidence")
    if run["operation"] == "deploy" and result["state"] == "succeeded":
        deployment = result.get("deployment", {})
        if not isinstance(deployment, dict) or not deployment.get("id"):
            raise CliError("Deployment success requires an observed deployment ID")
        if run["settings"].get("require_healthy") and deployment.get("health") != "healthy":
            raise CliError("Deployment health has not been verified")
    return {**result, "artifact_sha256": hashes, "collected_at": now()}


# @forge:code
# id: import_execution_evidence
# symbol: import_evidence
# name: Import Execution Evidence
# description: Validate external report artifacts and source identity without launching a process.
# component: component:cli_runner
# @forge:end
def import_evidence(root: Path, directory: Path, operation: str = "test") -> dict[str, Any]:
    """Import producer-reported evidence; never infer its revision from this checkout."""
    import fcntl
    import shutil

    from forge_model.project_settings import project_record
    from forge_model.source import Repository

    from .common import config, digest, identifier, validate_contract, write_private
    from .store import Store

    directory = directory.resolve()
    value = read_object(safe(directory, "result.json"))
    validate_contract(value, "result")
    run_id = identifier(value["run_id"])
    parts = operation.split("/")
    if len(parts) > 2:
        raise CliError("Use an operation or operation/selector")
    for part in parts:
        identifier(part)
    run = {
        "id": run_id,
        "repository_id": project_record(Repository(root))["repository_id"],
        "operation": parts[0],
        "selector": parts[1] if len(parts) == 2 else None,
        "environment": value["environment"],
        "source": {
            "actual_sha": value["actual_sha"],
            "working_tree_digest": value.get("working_tree_digest"),
        },
        "settings": config(root).get("operations", {}).get(operation, {}),
        "state": "queued",
        "origin": "imported",
        "created_at": now(),
        "updated_at": now(),
    }
    result = validate_result(run, directory)
    artifacts = result["artifact_sha256"]
    if set(artifacts) & {
        "run.json",
        "result.json",
        "input.json",
        "worker.lock",
        "import.lock",
        "cancel",
    }:
        raise CliError("Evidence artifact uses a reserved run filename")
    if sum(safe(directory, name).stat().st_size for name in artifacts) > 128 * 1024 * 1024:
        raise CliError("Evidence artifacts exceed 128 MB")
    fingerprint = digest({"operation": operation, "result": value, "artifacts": artifacts})
    store = Store(root)
    try:
        with (store.directory(run_id) / "import.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            # Existing run identity is immutable, including evidence supplied by another producer.
            existing = next((item for item in store.list() if item["id"] == run_id), None)
            if existing:
                if existing.get("import_digest") != fingerprint:
                    raise CliError("Run ID already exists with different evidence")
                if existing.get("result"):
                    return existing
                run = existing
            run["import_digest"] = fingerprint
            if not existing:
                store.reserve(run, "import:" + run_id, fingerprint)
            target = store.directory(run_id)
            try:
                for name in artifacts:
                    destination = safe(target, name)
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(safe(directory, name), destination)
                    destination.chmod(0o600)
                write_private(target / "result.json", value)
                collected = validate_result(run, target)
                if collected["artifact_sha256"] != artifacts:
                    raise CliError("Evidence changed during import")
                return store.update(run_id, state=collected["state"], result=collected, error=None)
            except (OSError, ValueError) as error:
                store.update(run_id, state="failed", error="Evidence import failed")
                raise CliError("Evidence import failed") from error
    finally:
        store.close()
