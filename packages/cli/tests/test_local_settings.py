"""Local identity and settings regression tests."""

import json
import time
from pathlib import Path
from typing import Any

import pytest
from forge_model.engine import crawl

from forge_cli import services
from forge_cli.common import write_private
from forge_cli.project import initialize


# @forge:test_case
# id: local_settings_regressions
# name: Local settings regressions
# description: Validate local settings migration and reject invalid configurations.
# verifies: []
# @forge:end
@pytest.fixture(autouse=True)
def isolated_identity_home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Never read or write a developer's real account state during binding tests."""
    monkeypatch.setenv("FORGE_HOME", str(tmp_path / "identity"))


def test_legacy_descriptor_migrates_without_identity_change(tmp_path: Path) -> None:
    import yaml

    (tmp_path / ".forge").mkdir()
    old = {
        "schema_version": "1.0.0",
        "id": "example",
        "repository_id": "stable_example",
        "system": "system:project",
    }
    (tmp_path / ".forge/project.yaml").write_text(yaml.safe_dump(old))
    initialize(tmp_path, ["codex"], None, False)
    assert not (tmp_path / ".forge/project.yaml").exists()
    assert (
        json.loads((tmp_path / ".forge/settings.json").read_text())["localId"] == "stable_example"
    )
    assert crawl(tmp_path).model["project"] == old


def test_session_refresh_and_logout_revoke(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    services.credential(
        "session",
        json.dumps(
            {"access_token": "old", "refresh_token": "refresh", "expires_at": time.time() - 1}
        ),
    )
    calls = []

    def request(
        url: str, payload: dict | None = None, token: str | None = None, form: bool = False
    ) -> dict:
        calls.append((url, payload, token))
        if url.endswith("/oauth/token"):
            return {"access_token": "new", "refresh_token": "rotated", "expires_in": 900}
        return {"ok": True}

    monkeypatch.setattr(services, "request", request)
    assert services.access_token() == "new"
    assert json.loads(services.credential("session") or "{}")["refresh_token"] == "rotated"
    services.logout()
    assert calls[-1][0].endswith("/api/cli/logout")
    assert calls[-1][2] == "new"
    assert services.credential("session") is None


@pytest.mark.parametrize(
    "value",
    [
        {
            "version": True,
            "localId": "example",
            "model": {"id": "example", "system": "system:example"},
        },
        {"version": 1, "projectId": "bad", "model": {"id": "example", "system": "system:example"}},
        {
            "version": 1,
            "projectId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            "localId": "other",
            "model": {"id": "example", "system": "system:example"},
        },
        {
            "version": 1,
            "localId": "example",
            "model": {"id": "example", "system": "system:example"},
            "token": "must-not-be-here",
        },
    ],
)
def test_invalid_settings_fail_model_validation(root: Path, value: dict) -> None:
    write_private(root / ".forge/settings.json", value)
    assert any(f.severity == "error" for f in crawl(root).findings)


@pytest.mark.parametrize(
    "args",
    [
        ["--offline", "--org", "organisation"],
        ["--offline", "--project-id", "project"],
        ["--project-id", "project", "--name", "New"],
    ],
)
def test_conflicting_registration_options_do_not_create_files(
    tmp_path: Path, args: list[str]
) -> None:
    from forge_cli.main import main

    assert main(["init", str(tmp_path), *args]) == 2
    assert not (tmp_path / ".forge").exists()
