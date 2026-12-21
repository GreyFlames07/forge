"""Isolated CLI boundaries with process/network effects replaced at their native seam."""

import io
import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from forge_cli import common, http, native, views
from forge_cli.main import main
from forge_cli.project import initialize


def test_private_io_and_paths(tmp_path: Path) -> None:
    file = tmp_path / "state.json"
    common.write_private(file, {"value": 2})
    assert common.read_object(file) == {"value": 2}
    assert common.safe(tmp_path, "state.json") == file
    with pytest.raises(common.CliError):
        common.project(tmp_path)
    with pytest.raises(ValueError):
        common.safe(tmp_path, "../outside")
    file.write_text("[]")
    with pytest.raises(common.CliError):
        common.read_object(file)
    assert common.digest({"a": 1, "b": 2}) == common.digest({"b": 2, "a": 1})
    assert common.now().endswith("+00:00")


def test_native_handoff_and_bad_target(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    script = tmp_path / ".forge/scripts/test/unit.sh"
    script.parent.mkdir(parents=True)
    script.write_text("exit 0\n")
    monkeypatch.chdir(tmp_path)
    with patch("forge_cli.native.os.execvp", side_effect=SystemExit(0)) as execute:
        with pytest.raises(SystemExit):
            native.execute(tmp_path, "test", "unit", ["literal ; $(none)"])
        assert execute.call_args.args == ("bash", ["bash", str(script), "literal ; $(none)"])
    with pytest.raises(common.CliError):
        native.execute(tmp_path, "test", "../outside", [])


def test_http_boundaries_without_live_calls() -> None:
    def opener(payload: bytes) -> SimpleNamespace:
        return SimpleNamespace(open=lambda *args, **kwargs: io.BytesIO(payload))

    with patch("forge_cli.http.urllib.request.build_opener", return_value=opener(b'{"ok":true}')):
        assert http.request("https://example.invalid", {"value": 1}) == {"ok": True}
    with patch("forge_cli.http.urllib.request.build_opener", return_value=opener(b"[]")):
        with pytest.raises(common.CliError, match="object"):
            http.request("https://example.invalid")
    for url in ["http://public.invalid", "https://user:secret@example.invalid", "file:///tmp/test"]:
        with pytest.raises(common.CliError):
            http.request(url)
    assert (
        http.NoRedirect().redirect_request(None, None, 302, "redirect", {}, "https://other.invalid")
        is None
    )


def test_cli_entrypoint_dispatch_and_rejection(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    initialize(tmp_path, ["codex"])
    assert main(["--project", str(tmp_path), "check", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["model"]["system"]["id"] == "project"
    assert main(["--project", str(tmp_path), "model", "show", "code:missing", "--json"]) == 2
    assert "error" in json.loads(capsys.readouterr().out)


def test_view_functions_and_missing_items(tmp_path: Path) -> None:
    initialize(tmp_path, ["codex"])
    text, invalid = views.context(tmp_path, ["system:project"], None, "plan", "json")
    assert not invalid and json.loads(text)["index"]["architecture"]
    _, invalid = views.context(tmp_path, ["code:missing"], None, "plan", "json")
    assert invalid
    text, invalid = views.export(tmp_path, "html")
    assert not invalid and "<html" in text
    with pytest.raises(ValueError):
        views.show(tmp_path, "code:missing", "json")


def test_package_exports_do_not_restore_factory() -> None:
    import forge_cli

    assert isinstance(forge_cli.__version__, str)
    assert not hasattr(forge_cli, "worker")
    with pytest.raises(AttributeError):
        getattr(forge_cli, "dispatch")


def test_context_command_consumer_provider_and_error_contract(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    initialize(tmp_path, ["codex"])
    arguments = ["--project", str(tmp_path), "context", "--scope", "system:project", "--json"]
    assert main(arguments) == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["format_version"] == "3.0.0"
    assert payload["context_valid"] is True
    assert set(payload["index"]) == {
        "architecture",
        "requirements",
        "decisions",
        "documents",
        "verification_design",
        "scripts",
    }
    assert payload["index"]["architecture"][0]["read_more"] == "forge model show system:project"
    assert main(["--project", str(tmp_path), "context", "--scope", "code:missing", "--json"]) == 1
    failed = json.loads(capsys.readouterr().out)
    assert failed["format_version"] == payload["format_version"]
    assert failed["missing_scopes"] == ["code:missing"] and not failed["context_valid"]


# @forge:test_case
# id: context_command_contract
# name: Agent context command contract
# description: The actual command emits the consumer-required version, bounded index
#   and expansion interface, and reports unknown scopes through the same error payload
#   with nonzero exit status.
# symbol: test_context_command_consumer_provider_and_error_contract
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: component:cli_interface/interface:agent_context
#   types:
#   - contract.consumer
#   - contract.provider
#   - contract.error
#   description: Verify the command output consumed by agents and its documented invalid-scope
#     response without a live service.
# @forge:end


# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_private_io_and_paths
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:cli_model_utilities
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_private_io_and_paths
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_native_han_6bd2e97e
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:forward_native_script
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_native_handoff_and_bad_target
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_http_bound_1ab11f4a
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:request_customer_services
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_http_boundaries_without_live_calls
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_cli_entryp_c1dd82ac
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:dispatch_cli
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_cli_entrypoint_dispatch_and_rejection
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_view_funct_6b128662
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:shared_agent_context
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_view_functions_and_missing_items
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_cli_utilities_test_package_ex_4f0c0abd
# name: test_cli_utilities.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:cli_interface_init
#   types:
#   - unit.happy
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_package_exports_do_not_restore_factory
# @forge:end
