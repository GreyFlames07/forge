"""Isolated repository generators, boundary checks and release input validation."""

import importlib.util
import json
import subprocess
from pathlib import Path
from types import ModuleType

import pytest

ROOT = Path(__file__).resolve().parents[1]


def load(name: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location(
        name, ROOT / "scripts" / (name + ".py")
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_cli_reference_generation_and_stale_detection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    module = load("sync_skill_cli_reference")
    (tmp_path / "packages/cli").mkdir(parents=True)
    source = tmp_path / "packages/cli/README.md"
    source.write_text("Title\n## Model commands\nCanonical commands\n")
    monkeypatch.setattr(
        module, "__file__", str(tmp_path / "scripts/sync_skill_cli_reference.py")
    )
    monkeypatch.setattr("sys.argv", ["sync"])
    module.main()
    assert (
        "Canonical commands"
        in (tmp_path / "skills/forge/references/cli.md").read_text()
    )
    monkeypatch.setattr("sys.argv", ["sync", "--check"])
    module.main()
    source.write_text("Title\n## Model commands\nChanged\n")
    with pytest.raises(SystemExit, match="stale"):
        module.main()


def test_model_reference_generation_and_stale_detection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    module = load("sync_skill_model_reference")
    resources = module.resources()
    assert (
        resources[Path("model.schema.json")]
        == (ROOT / "packages/model/schemas/model.schema.json").read_bytes()
    )
    monkeypatch.setattr(module, "TARGET", tmp_path)
    monkeypatch.setattr("sys.argv", ["sync"])
    module.main()
    assert (tmp_path / "model.schema.json").read_bytes() == resources[
        Path("model.schema.json")
    ]
    monkeypatch.setattr("sys.argv", ["sync", "--check"])
    module.main()
    (tmp_path / "model.schema.json").write_text("stale")
    with pytest.raises(SystemExit, match="stale"):
        module.main()


def test_boundary_cli_uses_real_imports(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    module = load("check_source_dependencies")
    subprocess.run(["git", "init", str(tmp_path)], check=True, capture_output=True)
    (tmp_path / ".forge").mkdir()
    (tmp_path / ".forge/checks.yaml").write_text(
        json.dumps({"dependencies": [{"paths": ["*.py"], "forbid": ["forbidden"]}]})
    )
    source = tmp_path / "source.py"
    source.write_text("import allowed\n")
    monkeypatch.setattr(module, "ROOT", tmp_path)
    monkeypatch.setattr("sys.argv", ["check"])
    assert module.main() == 0
    assert not json.loads(capsys.readouterr().out)["findings"]
    source.write_text("import forbidden\n")
    assert module.main() == 1
    assert json.loads(capsys.readouterr().out)["findings"]


def test_native_builder_rejects_missing_wheels_before_building(tmp_path: Path) -> None:
    module = load("build_customer_release")
    with pytest.raises(ValueError, match="wheel"):
        module.build(tmp_path, tmp_path / "release")
    assert not (tmp_path / "release").exists()


def test_acceptance_driver_orders_native_commands_and_propagates_failures(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    module = load("verify_customer_install")
    calls = []
    monkeypatch.setattr(
        module.subprocess,
        "run",
        lambda command, **kwargs: calls.append((command, kwargs)),
    )
    module.verify(tmp_path / "success")
    assert len(calls) == 3
    assert calls[0][0] == ["make", "cli-build", "marketing-build"]
    assert "build_customer_release.py" in calls[1][0][1]
    assert calls[2][1]["env"]["FORGE_INSTALL_E2E"] == "1"

    def fail(command: list[str], **kwargs: object) -> None:
        raise subprocess.CalledProcessError(7, command)

    monkeypatch.setattr(module.subprocess, "run", fail)
    with pytest.raises(subprocess.CalledProcessError):
        module.verify(tmp_path / "failure")


# @forge:test_case
# id: coverage_tests_test_repository_units
# name: test_repository_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:build_customer_runtime
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:check_native_dependencies
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:sync_skill_cli_reference
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:sync_skill_model_reference
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# locator: file
# @forge:end
# @forge:test_case
# id: coverage_tests_test_repository_units_test_acceptance_driver_or_c2923b02
# name: test_repository_units.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:verify_native_architecture_install
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_acceptance_driver_orders_native_commands_and_propagates_failures
# @forge:end
