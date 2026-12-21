"""Verify internal build artifacts without advertising unpublished package downloads."""

import importlib.util
import json
import zipfile
from pathlib import Path
from typing import Any

import pytest


def module(name: str) -> Any:
    spec = importlib.util.spec_from_file_location(
        name, Path(__file__).resolve().parents[3] / "scripts" / (name + ".py")
    )
    assert spec and spec.loader
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def test_release_contains_verifiable_hashes_and_refuses_embedded_snapshots(tmp_path: Path) -> None:
    helper = module("prepare_release")
    wheels = []
    for package, filename in [
        ("model", "forge_product_model-0.1.0-py3-none-any.whl"),
        ("cli", "forge_workbench_cli-0.1.0-py3-none-any.whl"),
    ]:
        folder = tmp_path / "packages" / package / "dist"
        folder.mkdir(parents=True)
        wheel = folder / filename
        with zipfile.ZipFile(wheel, "w") as archive:
            archive.writestr("package/__init__.py", "")
        wheels.append(wheel)
    result = helper.prepare(tmp_path, tmp_path / "release", "example/forge", "v0.1.0")
    assert result == json.loads((tmp_path / "release/release.json").read_text())
    assert result["purpose"] == "build-verification"
    assert "model_package" not in result
    assert "github-release:" not in json.dumps(result)
    assert len((tmp_path / "release/SHA256SUMS").read_text().splitlines()) == 2
    with zipfile.ZipFile(wheels[1], "a") as archive:
        archive.writestr("resources/dashboard/forge-model.json", "{}")
    with pytest.raises(ValueError, match="snapshot"):
        helper.prepare(tmp_path, tmp_path / "unsafe", "example/forge", "v0.1.0")
    assert not (tmp_path / "unsafe").exists()


# @forge:test_case
# component: component:cli_interface
# description: Build isolated wheel fixtures, verify copied files and checksum metadata
#   are labelled as internal build evidence without nonexistent public package coordinates,
#   and reject a wheel containing a repository snapshot before creating output.
# id: suite_packages_cli_tests_test_release_helpers_py
# name: test_release_helpers verification
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:prepare_release
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_release_contains_verifiable_hashes_and_refuses_embedded_snapshots
# @forge:end
