"""Account-free public CLI regression coverage."""

import sys
from pathlib import Path

import pytest

from forge_cli.main import main, parser


# @forge:test_case
# id: account_free_cli_surface
# name: Account Free CLI Surface
# description: Reject retired account commands and initialize a real isolated project with all
#   commercial-client imports forbidden; no account configuration or identity service is needed.
# verifies:
# - criterion: criterion:account_free_cli
#   description: The parser omits login/licensing and initialization never imports
#     account clients.
# @forge:end
def test_account_free_initialization(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Initialize without loading any commercial client or accessing account state."""
    monkeypatch.setitem(sys.modules, "forge_cli.services", None)
    assert main(["init", str(tmp_path), "--json"]) == 0
    assert (tmp_path / ".forge/settings.json").is_file()
    assert '"created"' in capsys.readouterr().out


@pytest.mark.parametrize("command", ["login", "logout", "activate", "deactivate", "license"])
def test_retired_account_commands(command: str) -> None:
    """Return a usage error rather than offering a retired account workflow."""
    with pytest.raises(SystemExit) as failure:
        parser().parse_args([command])
    assert failure.value.code == 2


def test_runtime_http_does_not_import_identity_clients(monkeypatch: pytest.MonkeyPatch) -> None:
    """Import actual local/cloud entry points without an account-client module."""
    import importlib

    monkeypatch.setitem(sys.modules, "forge_cli.services", None)
    for module in [
        "forge_cli.http",
        "forge_cli.dashboard",
        "forge_cli.cloud",
        "forge_cli.github_app",
    ]:
        importlib.import_module(module)
