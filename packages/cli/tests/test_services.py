"""Contract tests using disposable signed leases and a loopback HTTP service."""

import json
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from typing import Any

import pytest
from conftest import token

from forge_cli import services
from forge_cli.common import CliError, write_private


# @forge:test_case
# id: signed_lease_tamper_expiry_and_grace
# name: test signed lease tamper expiry and grace
# description: Reject tampered or expired signed leases and enforce bounded grace with local
#   fixture keys.
# symbol: test_signed_lease_tamper_expiry_and_grace
# verifies:
# - criterion: criterion:lease_verification
#   description: Reject tampered or expired signed leases and enforce bounded grace with local
#     fixture keys.
# @forge:end
def test_signed_lease_tamper_expiry_and_grace(identity: tuple[Path, Any]) -> None:
    path, key = identity
    lease = token(key)
    assert services.verify_signed(lease, "forge-entitlement")["organization"] == "org-test"
    for bad in [lease[:-8] + "invalid!", token(key, exp=time.time() - 1)]:
        with pytest.raises(CliError):
            services.verify_signed(bad, "forge-entitlement")
    with pytest.raises(CliError):
        services.verify_signed(lease, "forge-approval")
    write_private(
        path / "installation.json",
        {
            "lease": token(key, valid_until=time.time() - 1),
            "installation_id": "install-test",
            "refreshed_at": "test",
        },
    )
    assert services.license_status()["state"] == "grace"
    services.require_entitlement()
    write_private(
        path / "installation.json",
        {
            "lease": token(key, exp=time.time() - 1),
            "installation_id": "install-test",
            "refreshed_at": "test",
        },
    )
    with pytest.raises(CliError):
        services.require_entitlement()


# @forge:test_case
# id: flow_refresh_installation_access_28
# name: Headless activation refresh deactivation
# description: The CLI uses real loopback HTTP and verifies signed fixture leases through
#   activation, refresh and deactivation.
# verifies:
# - criterion: criterion:flow_refresh_installation_access_28_behavior
#   description: The CLI uses real loopback HTTP and verifies signed fixture leases through
#     activation, refresh and deactivation.
# symbol: test_headless_activation_refresh_deactivation
# @forge:end
def test_headless_activation_refresh_deactivation(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    path, key = identity
    calls = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            calls.append((self.path, self.headers.get("Authorization")))
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            assert payload["organization"] == "org-test"
            self.send_response(200)
            self.end_headers()
            self.wfile.write(
                json.dumps({"lease": token(key), "installation_id": "install-test"}).encode()
            )

        def log_message(self, format: str, *args: Any) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    cfg = json.loads((path / "service.json").read_text())
    cfg["url"] = f"http://127.0.0.1:{server.server_port}"
    write_private(path / "service.json", cfg)
    monkeypatch.setenv("FORGE_AUTOMATION_TOKEN", "test-automation")
    try:
        assert services.activation("activate", "org-test", True)["activated"]
        assert services.activation("refresh", headless=True)["activated"]
        assert not services.activation("deactivate", headless=True)["activated"]
        assert len(calls) == 3 and calls[0][1] == "Bearer test-automation"
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


# @forge:test_case
# id: flow_authorize_cli_05
# name: Device pairing and slow down
# description: The CLI polls substituted device responses, honors slow-down and pending responses,
#   and stores issued credentials.
# verifies:
# - criterion: criterion:flow_authorize_cli_05_behavior
#   description: The CLI polls substituted device responses, honors slow-down and pending
#     responses, and stores issued credentials.
# symbol: test_device_pairing_and_slow_down
# @forge:end
def test_device_pairing_and_slow_down(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    replies = iter(
        [
            {
                "verification_uri": "https://example.com/pair",
                "user_code": "ABCD",
                "device_code": "device",
                "expires_in": 60,
            },
            {"error": "slow_down"},
            {"error": "authorization_pending"},
            {"access_token": "human-test", "refresh_token": "refresh-test", "expires_in": 900},
            {"id": "user-test", "email": "user@example.com"},
            {"workspaces": [{"id": "org-test", "name": "Test"}]},
        ]
    )
    monkeypatch.setattr(services, "request", lambda *a, **kw: next(replies))
    waits = []
    monkeypatch.setattr(services.time, "sleep", waits.append)
    assert services.login("org-test", True)["authenticated"]
    assert waits == [5, 10, 10]
    assert services.access_token() == "human-test"


def test_transport_rejects_insecure_and_redirects() -> None:
    for url in ["http://example.com", "https://secret@example.com", "file:///tmp/token"]:
        with pytest.raises(CliError):
            services.validate_url(url)
    assert (
        services.NoRedirect().redirect_request(None, None, 302, "", None, "https://example.com")
        is None
    )


def test_activation_uses_authority_org_and_refresh_keeps_identity(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    path, key = identity
    services.save_session(
        {"access_token": "human-token", "refresh_token": "refresh-test", "expires_in": 900}
    )
    monkeypatch.setattr(
        services,
        "request",
        lambda *args, **kwargs: {
            "lease": token(key),
            "installation_id": "install-test",
            "installation_token": "installation-token",
        },
    )
    assert services.activation("activate")["organization"] == "org-test"
    previous = (path / "installation.json").read_bytes()
    monkeypatch.setattr(
        services,
        "request",
        lambda *args, **kwargs: {
            "lease": token(key, installation_id="another-installation"),
            "installation_id": "another-installation",
        },
    )
    with pytest.raises(CliError, match="different installation"):
        services.activation("refresh")
    assert (path / "installation.json").read_bytes() == previous


@pytest.mark.parametrize(
    "status,body,form,expected",
    [
        (400, '{"error":"authorization_pending"}', True, "authorization_pending"),
        (400, '{"error":"slow_down"}', True, "slow_down"),
        (400, '{"error":"access_denied"}', True, "access_denied"),
        (400, "[]", True, None),
        (400, "{broken", True, None),
        (403, '{"secret":"must-not-leak"}', False, None),
        (200, "[]", False, None),
        (200, "x" * 2_000_001, False, None),
    ],
)
def test_http_protocol_failures_are_bounded(
    status: int, body: str, form: bool, expected: str | None
) -> None:
    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            self.rfile.read(int(self.headers["Content-Length"]))
            self.send_response(status)
            self.end_headers()
            self.wfile.write(body.encode())

        def log_message(self, format: str, *args: Any) -> None:
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        url = f"http://127.0.0.1:{server.server_port}/token"
        if expected:
            assert services.request(url, {}, form=form) == {"error": expected}
        else:
            with pytest.raises(CliError) as exc:
                services.request(url, {}, form=form)
            assert "must-not-leak" not in str(exc.value)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


@pytest.mark.parametrize("error", ["access_denied", "expired_token"])
# @forge:test_case
# id: flow_authorize_cli_08
# name: Device denial never stores credentials
# description: Device denial never stores credentials.
# verifies:
# - criterion: criterion:flow_authorize_cli_08_behavior
#   description: Device denial never stores credentials.
# symbol: test_device_denial_never_stores_credentials
# @forge:end
def test_device_denial_never_stores_credentials(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch, error: str
) -> None:
    replies = iter(
        [
            {
                "verification_uri": "https://example.com/pair",
                "user_code": "code",
                "device_code": "device",
                "expires_in": 60,
            },
            {"error": error},
        ]
    )
    monkeypatch.setattr(services, "request", lambda *args, **kwargs: next(replies))
    monkeypatch.setattr(services.time, "sleep", lambda seconds: None)
    with pytest.raises(CliError, match="denied or expired"):
        services.login(None, True)
    assert services.credential("human") is None


@pytest.mark.parametrize(
    "change",
    [
        {"organization": "wrong"},
        {"installation_id": "wrong"},
        {"valid_until": "tomorrow"},
        {"valid_until": 99999999999},
    ],
)
def test_activation_rejects_invalid_signed_identity_claims(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch, change: dict[str, Any]
) -> None:
    path, key = identity
    services.credential("human", "token")
    monkeypatch.setattr(
        services,
        "request",
        lambda *args, **kwargs: {
            "lease": token(key, **change),
            "installation_id": "install-test",
            "installation_token": "separate-install-token",
        },
    )
    with pytest.raises(CliError):
        services.activation("activate", "org-test")
    assert not (path / "installation.json").exists()


def test_credential_store_failure_has_no_plaintext_fallback(
    identity: tuple[Path, Any], monkeypatch: pytest.MonkeyPatch
) -> None:
    def unavailable(*args: object) -> None:
        raise services.keyring.errors.KeyringError("unavailable")

    monkeypatch.setattr(services.keyring, "set_password", unavailable)
    with pytest.raises(CliError, match="credential store unavailable"):
        services.credential("human", "do-not-save-plaintext")
    assert not any(
        "do-not-save-plaintext" in path.read_text()
        for path in identity[0].iterdir()
        if path.is_file()
    )
