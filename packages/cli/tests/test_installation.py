"""Verify managed installation ownership and release failures without a hosted service."""

import json
import shutil
from pathlib import Path

import pytest

from forge_cli.installation import Release, install_payload, uninstall

SYSTEM_TOUCH = shutil.which("touch")


@pytest.fixture(autouse=True)
def isolated_path(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep the developer's installed Forge outside these ownership unit tests."""
    tools = tmp_path / "tools"
    tools.mkdir()
    assert SYSTEM_TOUCH
    (tools / "touch").symlink_to(SYSTEM_TOUCH)
    monkeypatch.setenv("PATH", str(tools))


def payload(root: Path, version: str = "0.1.0", broken: bool = False) -> Path:
    """Make a small executable runtime substitute for filesystem transaction tests."""
    python = root / "runtime/bin/python3"
    python.parent.mkdir(parents=True)
    python.write_text("#!/bin/sh\n" + ("exit 1\n" if broken else f"echo 'forge {version}'\n"))
    python.chmod(0o755)
    return root


def test_release_rejects_paths_and_malformed_integrity() -> None:
    for text in [
        "0.1.0\n../../outside\n" + "a" * 64,
        "0.1.0\nforge-0.1.0-linux-x86_64.tar.gz\nwrong",
    ]:
        with pytest.raises(ValueError):
            Release.parse(text, "linux-x86_64")


def test_install_upgrade_failure_and_uninstall_preserve_customer_data(tmp_path: Path) -> None:
    root, bins, home = tmp_path / "managed app", tmp_path / "bin", tmp_path / "home"
    home.mkdir()
    project = home / "project/.forge"
    project.mkdir(parents=True)
    (project / "customer.json").write_text('{"preserve":true}')
    first = Release("0.1.0", "linux-x86_64", "a" * 64)
    install_payload(
        payload(tmp_path / "one"), root, bins, home, "https://example.test/downloads", first
    )
    current = (root / "current").resolve()
    second = Release("0.2.0", "linux-x86_64", "b" * 64)
    with pytest.raises(ValueError, match="runtime"):
        install_payload(
            payload(tmp_path / "broken", "0.2.0", True),
            root,
            bins,
            home,
            "https://example.test/downloads",
            second,
        )
    assert (root / "current").resolve() == current
    install_payload(
        payload(tmp_path / "two", "0.2.0"),
        root,
        bins,
        home,
        "https://example.test/downloads",
        second,
    )
    assert json.loads((root / "installation.json").read_text())["version"] == "0.2.0"
    assert (bins / "forge").is_file()
    uninstall(root)
    assert not (bins / "forge").exists()
    assert not root.exists()
    assert (project / "customer.json").read_text() == '{"preserve":true}'


@pytest.mark.parametrize("name", ["forge", "forge-model"])
def test_install_refuses_to_overwrite_an_unrelated_command(tmp_path: Path, name: str) -> None:
    bins = tmp_path / "bin"
    bins.mkdir()
    (bins / name).write_text("customer command")
    with pytest.raises(ValueError, match="existing"):
        install_payload(
            payload(tmp_path / "payload"),
            tmp_path / "app",
            bins,
            tmp_path,
            "https://example.test/downloads",
            Release("0.1.0", "linux-x86_64", "a" * 64),
        )
    assert (bins / name).read_text() == "customer command"


# @forge:test_case
# id: managed_installation_transactions
# symbol: test_managed_path_is_shell_quoted_and_edits_are_preserved
# name: Managed installation transactions
# description: Use executable runtime substitutes in temporary directories to verify
#   release validation, atomic upgrade failure, foreign launcher rejection and preservation
#   of project data.
# component: component:cli_interface
# verifies:
# - criterion: criterion:customer_install_lifecycle
#   description: Install, upgrade failure and uninstall preserve ownership and customer
#     data.
# @forge:end


def test_managed_path_is_shell_quoted_and_edits_are_preserved(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import subprocess

    monkeypatch.setenv("SHELL", "/bin/bash")
    home = tmp_path / "home"
    home.mkdir()
    (home / ".bashrc").write_text("# customer configuration\n")
    bins = home / "bin $(touch SHOULD_NOT_EXIST)"
    root = home / "app"
    install_payload(
        payload(tmp_path / "payload"),
        root,
        bins,
        home,
        "https://example.test/downloads",
        Release("0.1.0", "linux-x86_64", "a" * 64),
    )
    subprocess.run(
        ["/bin/bash", "--noprofile", "--norc", "-c", '. "$1"', "bash", str(home / ".bashrc")],
        cwd=home,
        check=True,
    )
    assert not (home / "SHOULD_NOT_EXIST").exists()
    with (home / ".bashrc").open("a") as stream:
        stream.write("# customer change after install\n")
    uninstall(root)
    assert (
        home / ".bashrc"
    ).read_text() == "# customer configuration\n# customer change after install\n"


def test_failed_first_install_can_be_retried(tmp_path: Path) -> None:
    root, bins = tmp_path / "app", tmp_path / "bin"
    release = Release("0.1.0", "linux-x86_64", "a" * 64)
    with pytest.raises(ValueError, match="runtime"):
        install_payload(
            payload(tmp_path / "broken", broken=True),
            root,
            bins,
            tmp_path,
            "https://example.test/downloads",
            release,
        )
    install_payload(
        payload(tmp_path / "good"), root, bins, tmp_path, "https://example.test/downloads", release
    )
    assert (bins / "forge").exists()


def test_install_preserves_an_existing_forge_elsewhere_on_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    foreign = tmp_path / "foreign"
    foreign.mkdir()
    command = foreign / "forge"
    command.write_text("#!/bin/sh\necho another-product\n")
    command.chmod(0o755)
    monkeypatch.setenv("PATH", str(foreign))
    with pytest.raises(ValueError, match="existing forge"):
        install_payload(
            payload(tmp_path / "payload"),
            tmp_path / "app",
            tmp_path / "bin",
            tmp_path,
            "https://example.test/downloads",
            Release("0.1.0", "linux-x86_64", "a" * 64),
        )
    assert command.read_text() == "#!/bin/sh\necho another-product\n"
    assert not (tmp_path / "app").exists()


# @forge:test_case
# id: signed_release_redirects
# symbol: test_signed_asset_redirects_are_allowed_without_weakening_sources
# name: Signed Release Redirects
# description: Follow signed HTTPS release URLs with query parameters while rejecting
#   insecure redirects, embedded credentials and query-bearing configured source channels.
# verifies:
# - criterion: criterion:github_pages_installation
#   description: Upgrade follows signed GitHub asset URLs without weakening the configured
#     source.
# @forge:end
def test_signed_asset_redirects_are_allowed_without_weakening_sources() -> None:
    """Accept signed HTTPS asset redirects, reject embedded credentials and downgrades."""
    import urllib.request

    from forge_cli.installation import _Redirect, source_url

    request = urllib.request.Request("https://github.com/example/forge/releases/latest/download/a")
    redirect = _Redirect().redirect_request(
        request,
        None,
        302,
        "Found",
        {},
        "https://release-assets.githubusercontent.com/asset?signature=temporary&expires=123",
    )
    assert redirect.full_url.endswith("?signature=temporary&expires=123")
    for bad in ["http://127.0.0.1/asset?signature=test", "https://user:secret@example.com/file"]:
        with pytest.raises(ValueError):
            _Redirect().redirect_request(request, None, 302, "Found", {}, bad)
    with pytest.raises(ValueError):
        source_url("https://example.com/downloads?redirect=untrusted")


def test_installs_model_command_and_preserves_foreign_model_launcher(tmp_path: Path) -> None:
    """Ship both public tools and refuse removal after a customer replaces either launcher."""
    root, bins, home = tmp_path / "app", tmp_path / "bin", tmp_path / "home"
    home.mkdir()
    install_payload(
        payload(tmp_path / "payload"),
        root,
        bins,
        home,
        "https://example.test/downloads",
        Release("0.1.0", "linux-x86_64", "a" * 64),
    )
    model = bins / "forge-model"
    assert model.is_file()
    assert "run_model()" in model.read_text()
    model.write_text("customer model command")
    with pytest.raises(ValueError, match="edited"):
        uninstall(root)
    assert root.exists() and (bins / "forge").exists()
    assert model.read_text() == "customer model command"


def test_failed_upgrade_restores_legacy_command_ownership(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A metadata-write failure must remove a newly added model launcher and retain old Forge."""
    from forge_cli import installation

    root, bins, home = tmp_path / "app", tmp_path / "bin", tmp_path / "home"
    home.mkdir()
    install_payload(
        payload(tmp_path / "one"),
        root,
        bins,
        home,
        "https://example.test/downloads",
        Release("0.1.0", "linux-x86_64", "a" * 64),
    )
    (bins / "forge-model").unlink()
    marker = root / "installation.json"
    metadata = json.loads(marker.read_text())
    metadata.pop("commands", None)
    marker.write_text(json.dumps(metadata))
    old_current = (root / "current").resolve()
    atomic = installation._atomic

    def fail_commit(path: Path, content: str, mode: int = 0o600) -> None:
        if path == marker and '"version": "0.2.0"' in content:
            raise OSError("Injected metadata write failure")
        atomic(path, content, mode)

    monkeypatch.setattr(installation, "_atomic", fail_commit)
    with pytest.raises(OSError, match="Injected"):
        install_payload(
            payload(tmp_path / "two", "0.2.0"),
            root,
            bins,
            home,
            "https://example.test/downloads",
            Release("0.2.0", "linux-x86_64", "b" * 64),
        )
    assert (root / "current").resolve() == old_current
    assert not (bins / "forge-model").exists()
    assert (bins / "forge").is_file()
    assert json.loads(marker.read_text()) == metadata


# @forge:test_case
# id: coverage_packages_cli_tests_test_installation_test_install_upg_a3a8387a
# name: test_installation.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:manage_customer_installation
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:lease_customer_runtime
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_install_upgrade_failure_and_uninstall_preserve_customer_data
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_installation_test_failed_firs_a4b0bc5b
# name: test_installation.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:manage_customer_installation
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_failed_first_install_can_be_retried
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_installation_test_installs_mo_a43d8e14
# name: test_installation.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:lease_customer_runtime
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: code:launch_managed_model
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_installs_model_command_and_preserves_foreign_model_launcher
# @forge:end
# @forge:test_case
# id: coverage_packages_cli_tests_test_installation_test_failed_upgr_5c849928
# name: test_installation.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: cli_unit
# covers:
# - subject: code:launch_managed_model
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_failed_upgrade_restores_legacy_command_ownership
# @forge:end
