"""Isolated public command and serialization contracts."""

import json
from itertools import permutations
from pathlib import Path

import pytest
from test_history import repo as repo

import forge_model
from forge_model.__main__ import main
from forge_model.commands import run_command
from forge_model.project_settings import project_record
from forge_model.source import ModelInputError, Repository
from forge_model.types import Result


def test_model_entrypoint_reads_and_rejects(
    repo: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr("sys.argv", ["forge-model", str(repo)])
    assert main() == 0
    assert json.loads(capsys.readouterr().out)["model"]["system"]["id"]
    source = repo / "src/knowledge.py"
    source.write_text(source.read_text().replace("# symbol: read_document", "# symbol: absent"))
    assert main() == 1
    assert any(f["severity"] == "error" for f in json.loads(capsys.readouterr().out)["findings"])


def test_query_entrypoint_and_unknown_reference(
    repo: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_command(["trace", "code:read_document", "--root", str(repo)]) == 0
    assert json.loads(capsys.readouterr().out)
    with pytest.raises(ModelInputError):
        run_command(["trace", "code:missing", "--root", str(repo)])


def test_result_serialization_and_non_json_values() -> None:
    result = Result({"label": "模型"})
    assert json.loads(result.to_json())["model"]["label"] == "模型"
    assert result.to_json() == result.to_json()
    with pytest.raises(TypeError):
        Result({"invalid": object()}).to_json()


def test_project_settings_reject_corrupt_json(tmp_path: Path) -> None:
    folder = tmp_path / ".forge"
    folder.mkdir()
    settings = folder / "settings.json"
    settings.write_text(
        json.dumps(
            {"version": 1, "localId": "test", "model": {"id": "test", "system": "system:test"}}
        )
    )
    assert project_record(Repository(tmp_path))["id"] == "test"
    settings.write_text("invalid json")
    with pytest.raises(ModelInputError):
        project_record(Repository(tmp_path))


def test_public_model_exports() -> None:
    assert all(callable(getattr(forge_model, name)) for name in forge_model.__all__)
    assert not hasattr(forge_model, "dispatch")
    with pytest.raises(AttributeError):
        getattr(forge_model, "worker")


def test_snapshot_producer_consumer_and_error_contract(repo: Path, tmp_path: Path) -> None:
    """Real producer output satisfies the schema and the real reader; incompatible versions fail."""
    from forge_model.schema import schema_errors
    from forge_model.snapshots import load_snapshot

    produced = forge_model.crawl(repo)
    payload = produced.to_dict()
    assert not schema_errors(payload, "snapshot")
    path = tmp_path / "contract.json"
    path.write_text(json.dumps(payload))
    assert load_snapshot(path).model == produced.model
    payload["schema_version"] = "unsupported"
    path.write_text(json.dumps(payload))
    with pytest.raises(ModelInputError):
        load_snapshot(path)


def test_schema_identifier_partitions_and_minimum_boundary() -> None:
    from forge_model.schema import schema_errors

    for value in ["a", "a1", "a_1"]:
        assert not schema_errors(value, "id")
    for value in ["", "A", "a_", "a__b", "../outside", 1, None]:
        assert schema_errors(value, "id")


def test_repository_exact_input_byte_boundary(tmp_path: Path) -> None:
    source = tmp_path / "source.txt"
    limit = 2_000_000
    source.write_bytes(b"x" * limit)
    assert len(Repository(tmp_path).read("source.txt").encode()) == limit
    source.write_bytes(b"x" * (limit + 1))
    with pytest.raises(ModelInputError, match="2 MB"):
        Repository(tmp_path).read("source.txt")


def test_serialization_is_invariant_under_mapping_key_permutations() -> None:
    values = {"a": 1, "ordered": [1, 2], "label": "Forge 🔨"}
    expected = Result({"records": values}).to_json()
    assert json.loads(expected)["model"]["records"] == values
    for ordering in permutations(values.items()):
        assert Result({"records": dict(ordering)}).to_json() == expected


# @forge:test_case
# id: snapshot_serialization_contract
# name: Snapshot producer and consumer contract
# description: Exercise actual model production, validate its JSON Schema, round-trip
#   it through the real snapshot reader and reject an incompatible version.
# symbol: test_snapshot_producer_consumer_and_error_contract
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: component:model_engine/interface:snapshot_exchange
#   types:
#   - contract.consumer
#   - contract.provider
#   - contract.error
#   description: The producer output, documented schema and consuming reader agree;
#     an unsupported snapshot version is refused.
# @forge:end


# @forge:test_case
# id: coverage_packages_model_tests_test_entrypoint_units_test_model_e91c8f2c
# name: test_entrypoint_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:model_command
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_model_entrypoint_reads_and_rejects
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_entrypoint_units_test_query_f3fde7ac
# name: test_entrypoint_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:model_query_commands
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_query_entrypoint_and_unknown_reference
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_entrypoint_units_test_resul_9a7bc80f
# name: test_entrypoint_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:serialize_model_result
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_result_serialization_and_non_json_values
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_entrypoint_units_test_proje_f2b3b4e7
# name: test_entrypoint_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:read_model_project_settings
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_project_settings_reject_corrupt_json
# @forge:end
# @forge:test_case
# id: coverage_packages_model_tests_test_entrypoint_units_test_public_model_exports
# name: test_entrypoint_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:model_engine_init
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_public_model_exports
# @forge:end


# @forge:test_case
# id: schema_identifier_partitions
# name: Schema Identifier Partitions
# description: Check valid identifier partitions, reject invalid types/spellings and
#   test zero/one-character boundaries.
# symbol: test_schema_identifier_partitions_and_minimum_boundary
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:validate_record_schema
#   types:
#   - unit.partition
#   - unit.boundary
#   description: Check valid identifier partitions, reject invalid types/spellings
#     and test zero/one-character boundaries.
# @forge:end


# @forge:test_case
# id: repository_input_byte_boundary
# name: Repository Input Byte Boundary
# description: Read exactly two MiB and reject one additional byte using the actual
#   repository reader.
# symbol: test_repository_exact_input_byte_boundary
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:read_repository
#   types:
#   - unit.boundary
#   description: Read exactly two MiB and reject one additional byte using the actual
#     repository reader.
# @forge:end


# @forge:test_case
# id: canonical_serialization_property
# name: Canonical Serialization Property
# description: Generate every ordering of a mapping, preserve its values/list order
#   and assert identical canonical JSON.
# symbol: test_serialization_is_invariant_under_mapping_key_permutations
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: model_unit
# covers:
# - subject: code:serialize_model_result
#   types:
#   - unit.property
#   description: Generate every ordering of a mapping, preserve its values/list order
#     and assert identical canonical JSON.
# @forge:end
