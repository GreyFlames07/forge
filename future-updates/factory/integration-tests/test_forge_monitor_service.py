"""Native launcher registration, minimal environment and consent-before-handover boundaries."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location(
    "forge_monitor_service", ROOT / "scripts/forge_monitor_service.py"
)
service = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = service
spec.loader.exec_module(service)


# @forge:test_case
# id: forge_monitor_login_permissions
# name: Forge monitor login permissions
# description: Verify dedicated app registration, minimal credential-free environment and a fresh
#   launchd access probe before stopping the already working monitor; failures preserve fallback.
# verifies:
# - criterion: criterion:maintenance_runner_lifecycle
#   description: Registration and failed-permission handover boundaries preserve the active runner.
# @forge:end


def test_login_registration_uses_scoped_app_not_system_shell() -> None:
    """Login launches the identifiable app outside Documents with its own folder grant."""
    config = service.launch_configuration()
    assert config["ProgramArguments"] == [str(service.APP / "Contents/MacOS/ForgeMonitor"), "--run"]
    assert config["AssociatedBundleIdentifiers"] == [service.LABEL]
    assert config["WorkingDirectory"] == str(Path.home())
    assert config["RunAtLoad"] and config["KeepAlive"]
    assert not service.launch_configuration(probe=True)["KeepAlive"]
    assert service.launch_configuration(probe=True)["ProgramArguments"][-1] == "--probe"
    assert "Documents" not in config["ProgramArguments"][0]


def test_environment_excludes_ambient_provider_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    """Native location references are forwarded, never ambient provider tokens."""
    monkeypatch.setenv("FORGE_TEST_PROVIDER_SECRET", "must-not-be-forwarded")
    monkeypatch.setenv("CODEX_HOME", "/example/native-login-location")
    value = service.environment()
    assert "FORGE_TEST_PROVIDER_SECRET" not in value
    assert value["CODEX_HOME"] == "/example/native-login-location"


def test_missing_folder_consent_never_hands_over_runner(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """An installer without the retained grant cannot disrupt the authorized-session process."""
    monkeypatch.setattr(service.sys, "platform", "darwin")
    monkeypatch.setattr(service, "SUPPORT", tmp_path)
    monkeypatch.setattr(service, "prepare", lambda: None)
    monkeypatch.setattr(service, "stop_session_runner", lambda: pytest.fail("Fallback was stopped"))
    monkeypatch.setattr(
        service.subprocess, "run", lambda *a, **kw: pytest.fail("Service changed before consent")
    )
    monkeypatch.setattr(service.sys, "argv", ["service", "install"])
    with pytest.raises(ValueError, match="Folder authorization required"):
        service.main()


@pytest.mark.parametrize("blocked", [False, True])
def test_fresh_launchd_probe_and_cleanup(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, blocked: bool
) -> None:
    """Only a fresh successful native probe passes; failed probes are unloaded and reported."""
    (tmp_path / "project.bookmark").write_bytes(b"opaque-test-bookmark")
    (tmp_path / "launcher-status.json").write_text(json.dumps({"state": "access_verified"}))
    monkeypatch.setattr(service, "SUPPORT", tmp_path)
    calls = []

    def native(argv, **kwargs):
        calls.append(argv)
        if argv[1] == "bootstrap":
            assert not (tmp_path / "launcher-status.json").exists(), "Old success must be discarded"
            (tmp_path / "launcher-status.json").write_text(
                json.dumps(
                    {
                        "state": "blocked" if blocked else "access_verified",
                        "detail": "actual probe result",
                    }
                )
            )
        return subprocess.CompletedProcess(argv, 0)

    monkeypatch.setattr(service.subprocess, "run", native)
    if blocked:
        with pytest.raises(ValueError, match="Launchd folder access failed"):
            service.native_access_probe("gui/501")
    else:
        service.native_access_probe("gui/501")
    assert calls[-1] == ["launchctl", "bootout", "gui/501/" + service.LABEL + ".probe"]
    assert not (tmp_path / "probe.plist").exists()
