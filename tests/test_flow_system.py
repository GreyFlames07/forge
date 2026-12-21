"""Compilation boundaries, pairwise inputs, repeat failures and real recovery."""

import json
from pathlib import Path

import pytest
import yaml
from flow_support import authored_bytes, example_project, run_model


@pytest.mark.parametrize("valid", [True, False])
@pytest.mark.parametrize("write", [True, False])
@pytest.mark.parametrize("encoding", ["yaml", "json"])
def test_compile_pairwise_inputs(tmp_path: Path, valid: bool, write: bool, encoding: str) -> None:
    """All pairs of format, validity and persistence are exercised by the real CLI."""
    root = example_project(tmp_path / "project")
    system = root / ".forge/system.yaml"
    if encoding == "json":
        system.write_text(json.dumps(yaml.safe_load(system.read_text())))
    source = root / "src/knowledge.py"
    if not valid:
        source.write_text(
            source.read_text().replace("# symbol: read_document", "# symbol: absent_symbol")
        )
    before = authored_bytes(root)
    result = run_model(root, write)
    snapshot = json.loads(result.stdout)
    errors = [f for f in snapshot["findings"] if f["severity"] == "error"]
    assert bool(errors) is not valid
    assert result.returncode == (0 if valid else 1), result.stderr
    assert (root / ".forge/local/model.json").exists() is write
    if write:
        assert json.loads((root / ".forge/local/model.json").read_text()) == snapshot
    assert authored_bytes(root) == before


@pytest.mark.parametrize("failure", ["read", "extract", "validate", "emit"])
def test_compile_stage_rejection_retry_and_recovery(tmp_path: Path, failure: str) -> None:
    """Reject actual bad input/output boundaries, fail again, repair and persist correct data."""
    root = example_project(tmp_path / "project")
    source = root / "src/knowledge.py"
    original = source.read_text() + '\nraise RuntimeError("customer code must not execute")\n'
    source.write_text(original)
    system = root / ".forge/system.yaml"
    original_system = system.read_text()
    outside = tmp_path / "outside"
    outside.mkdir()
    sentinel = outside / "private.keep"
    sentinel.write_text("not an authorized output directory")
    if failure == "read":
        system.write_text("system: [malformed")
    elif failure == "extract":
        source.write_text(original.replace("# symbol: read_document", "# symbol: missing"))
    elif failure == "validate":
        source.write_text(
            original.replace(
                "# component: component:knowledge_repository", "# component: component:unknown"
            )
        )
    else:
        (root / ".forge/local").symlink_to(outside, target_is_directory=True)
    before = authored_bytes(root) if failure != "emit" else None
    for _ in range(2):
        failed = run_model(root, write=True)
        assert failed.returncode != 0, failed.stdout
        value = json.loads(failed.stdout)
        assert value.get("error") or any(f["severity"] == "error" for f in value["findings"])
    assert sentinel.read_text() == "not an authorized output directory"
    assert sorted(p.name for p in outside.iterdir()) == ["private.keep"]
    if before is not None:
        assert authored_bytes(root) == before
    if failure == "emit":
        (root / ".forge/local").unlink()
    source.write_text(original)
    system.write_text(original_system)
    repaired = authored_bytes(root)
    for _ in range(2):
        recovered = run_model(root, write=True)
        assert recovered.returncode == 0, recovered.stdout + recovered.stderr
        snapshot = json.loads(recovered.stdout)
        assert snapshot["model"]["system"]["id"] == "forge_workspace"
        assert snapshot["model"]["component"] and snapshot["model"]["code"]
        assert not [f for f in snapshot["findings"] if f["severity"] == "error"]
        assert json.loads((root / ".forge/local/model.json").read_text()) == snapshot
        assert authored_bytes(root) == repaired


# @forge:test_case
# id: connected_compile_boundaries
# name: Connected compilation boundaries and pairwise inputs
# description: Execute all eight format/validity/persistence combinations and actual read,
#   extraction, reference and output-path failures through the model CLI; repeat failures,
#   repair and verify persisted snapshots and unchanged authored inputs.
# locator: file
# verifies: []
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: flow_system
# covers:
# - subject: flow:compile_documentation
#   types:
#   - system.happy
#   - system.negative
#   - system.persisted_outcome
#   - system.pairwise
#   - security.allowed
#   - security.denied
#   - resilience.retry
#   - resilience.recovery
#   description: Real CLI combinations, denied symlink writes and forbidden source execution,
#     repeated failures, repair and exact persisted output are asserted.
# - subject: flow:compile_model_pipeline
#   types:
#   - system.happy
#   - system.negative
#   - system.persisted_outcome
#   - system.pairwise
#   - security.allowed
#   - security.denied
#   - resilience.retry
#   - resilience.recovery
#   description: Real CLI input/output boundaries exercise the read, extraction, relationship
#     validation and emission stages on valid and invalid inputs.
# - subject: flow:compile_model_pipeline/step:read
#   types:
#   - system.happy
#   - system.negative
#   description: Parse valid central YAML/JSON; reject malformed central input.
# - subject: flow:compile_model_pipeline/step:extract
#   types:
#   - system.happy
#   - system.negative
#   description: Extract actual symbols and reject a missing source anchor without executing
#     its trap.
# - subject: flow:compile_model_pipeline/step:validate
#   types:
#   - system.happy
#   - system.negative
#   description: Resolve valid ownership and reject an unknown owning component.
# - subject: flow:compile_model_pipeline/step:emit
#   types:
#   - system.happy
#   - system.negative
#   description: Compare persisted/returned snapshots and reject a symlinked output directory
#     without outside writes.
# - subject: flow:compile_documentation/step:success
#   types:
#   - system.happy
#   - system.negative
#   description: Valid compilations return zero; invalid source must never be reported
#     as successful.
# - subject: flow:compile_documentation/step:failure
#   types:
#   - system.happy
#   - system.negative
#   description: Invalid compilations return diagnostics/nonzero; repaired valid source
#     must not remain a failure.
# @forge:end
