"""Server identity, retry and renewable website session contracts."""

import json
import time
from pathlib import Path
from typing import Any
from uuid import uuid4

import pytest
from forge_model.engine import crawl

from forge_cli import services
from forge_cli.binding import bind_project
from forge_cli.common import CliError, write_private
from forge_cli.project import initialize


@pytest.fixture(autouse=True)
def isolated_identity_home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Never read or write a developer's real account state during binding tests."""
    monkeypatch.setenv("FORGE_HOME", str(tmp_path / "identity"))


# @forge:test_case
# id: flow_bind_registered_project_09
# name: Binding retry after lost response reuses request
# description: After a substituted lost API response the CLI retries the same request and
#   persists the server project identity only on success.
# verifies:
# - criterion: criterion:flow_bind_registered_project_09_behavior
#   description: After a substituted lost API response the CLI retries the same request and
#     persists the server project identity only on success.
# - criterion: criterion:retry_safe_creation
#   description: A lost creation response reuses its request key and preserves a stable project
#     binding.
# symbol: test_binding_retry_after_lost_response_reuses_request
# @forge:end
def test_binding_retry_after_lost_response_reuses_request(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    org, project = str(uuid4()), str(uuid4())
    requests = []

    def api(path: str, payload: dict | None = None) -> dict:
        if path == "/workspaces":
            return {"workspaces": [{"id": org, "name": "Example"}]}
        requests.append(payload)
        if len(requests) == 1:
            raise CliError("Connection lost after commit")
        return {"id": project, "name": "Example", "organizationId": org}

    monkeypatch.setattr(services, "api", api)
    with pytest.raises(CliError):
        bind_project(root, org, None, "Example")
    assert "projectId" not in json.loads((root / ".forge/settings.json").read_text())
    assert bind_project(root, org, None, "Example")["projectId"] == project
    assert requests[0] == requests[1]
    assert not (root / ".forge/local/project-create.json").exists()
    assert "localId" not in json.loads((root / ".forge/settings.json").read_text())
    assert not [f for f in crawl(root).findings if f.severity == "error"]
    assert bind_project(root, org, None, None)["projectId"] == project
    assert requests[-1] is None  # Re-init only reads the authoritative existing project.


# @forge:test_case
# id: binding_access_denial_never_replaces_identity
# name: test binding access denial never replaces identity
# description: Access denial preserves the existing local project identity.
# symbol: test_binding_access_denial_never_replaces_identity
# verifies:
# - criterion: criterion:shared_project_settings
#   description: Access denial preserves the existing local project identity.
# @forge:end
def test_binding_access_denial_never_replaces_identity(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    project = str(uuid4())
    settings = json.loads((root / ".forge/settings.json").read_text())
    settings.pop("localId")
    settings["projectId"] = project
    write_private(root / ".forge/settings.json", settings)
    before = (root / ".forge/settings.json").read_bytes()

    def denied(*args: Any) -> dict:
        raise CliError("Access denied")

    monkeypatch.setattr(services, "api", denied)
    with pytest.raises(CliError):
        bind_project(root, None, None, None)
    assert before == (root / ".forge/settings.json").read_bytes()
    with pytest.raises(CliError, match="already bound"):
        bind_project(root, None, str(uuid4()), None)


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


def test_concurrent_initialization_preserves_one_binding(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from concurrent.futures import ThreadPoolExecutor

    org, project = str(uuid4()), str(uuid4())
    writes = []

    def api(path: str, payload: dict | None = None) -> dict:
        if path == "/workspaces":
            return {"workspaces": [{"id": org, "name": "Example"}]}
        if payload is not None:
            writes.append(payload)
        return {"id": project, "name": "Example", "organizationId": org}

    monkeypatch.setattr(services, "api", api)

    def init_and_bind(_: int) -> str:
        initialize(root, ["codex"], None, False)
        return str(bind_project(root, org, None, "Example")["projectId"])

    with ThreadPoolExecutor(max_workers=4) as pool:
        assert list(pool.map(init_and_bind, range(4))) == [project] * 4
    assert len(writes) == 1
    assert json.loads((root / ".forge/settings.json").read_text())["projectId"] == project
