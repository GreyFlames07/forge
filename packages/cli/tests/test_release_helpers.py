"""Verify release preparation and local App credential persistence without network calls."""

import importlib.util
import json
import stat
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


def test_app_credentials_are_private_and_never_overwritten(tmp_path: Path) -> None:
    helper = module("register_dashboard_app")
    output = tmp_path / ".env.local"
    helper.save_credentials(
        output,
        {"client_id": "id", "client_secret": "secret"},
        "http://localhost:4185",
        "http://localhost:4185",
    )
    assert stat.S_IMODE(output.stat().st_mode) == 0o600
    contents = output.read_text()
    assert 'GITHUB_CLIENT_SECRET="secret"' in contents
    with pytest.raises(FileExistsError):
        helper.save_credentials(
            output,
            {"client_id": "id", "client_secret": "replacement"},
            "http://localhost:4185",
            "http://localhost:4185",
        )
    assert output.read_text() == contents
    with pytest.raises(ValueError):
        helper.save_credentials(
            tmp_path / "bad",
            {"client_id": "id", "client_secret": "bad\nVITE_SECRET=x"},
            "http://localhost:4185",
            "http://localhost:4185",
        )


@pytest.mark.parametrize(
    "origin",
    [
        "http://remote.example",
        "https://example.com/path",
        "https://user:pass@example.com",
        "https://example.com?x=1",
    ],
)
def test_registration_rejects_unsafe_origins(origin: str) -> None:
    with pytest.raises(ValueError):
        module("register_dashboard_app").validate_origin(origin)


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
    assert len((tmp_path / "release/SHA256SUMS").read_text().splitlines()) == 2
    with zipfile.ZipFile(wheels[1], "a") as archive:
        archive.writestr("resources/dashboard/forge-model.json", "{}")
    with pytest.raises(ValueError, match="snapshot"):
        helper.prepare(tmp_path, tmp_path / "unsafe", "example/forge", "v0.1.0")
    assert not (tmp_path / "unsafe").exists()


def test_app_manifest_omits_webhook_configuration_for_local_read_only_viewer() -> None:
    helper = module("register_dashboard_app")
    manifest = helper.build_manifest(
        "Forge Local Dashboard", "http://localhost:4185", "http://localhost:4185", "127.0.0.1:52578"
    )
    payload = json.loads(json.dumps(manifest))
    assert payload["url"] == "http://localhost:4185"
    assert "hook_attributes" not in payload
    assert payload["default_events"] == []
    assert payload["default_permissions"] == {
        "contents": "write",
        "pull_requests": "read",
        "checks": "read",
        "statuses": "read",
    }
    assert payload["callback_urls"] == ["http://localhost:4185/auth/github/callback"]
    assert payload["redirect_url"] == "http://127.0.0.1:52578/callback"


def test_registration_theme_escapes_text_and_preserves_form_markup() -> None:
    page = module("register_dashboard_app").registration_page(
        "App Registered",
        '<script>alert("unsafe")</script>',
        '<a class="button primary" href="https://github.com/settings/apps">Open GitHub Apps</a>',
    )
    assert '<meta name="viewport"' in page
    assert "prefers-color-scheme:dark" in page
    assert '<h1 id="page-title">App Registered</h1>' in page
    assert "<script>alert" not in page
    assert "&lt;script&gt;" in page
    assert 'class="button primary"' in page
    assert "{{" not in page


# @forge:test_case
# id: suite_packages_cli_tests_test_release_helpers_py
# name: test_release_helpers verification
# description: 'Use isolated checkout and service fixtures to exercise CLI boundaries
#   and assert returned identity, state, errors or file effects; provider substitutes
#   do not prove live infrastructure. Authored cases: app credentials are private
#   and never overwritten; registration rejects unsafe origins; release contains verifiable
#   hashes and refuses embedded snapshots; app manifest omits webhook configuration
#   for local read only viewer; registration theme escapes text and preserves form
#   markup.'
# component: component:cli_interface
# verifies: []
# @forge:end
