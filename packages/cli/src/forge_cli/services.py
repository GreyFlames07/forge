"""Configured commercial-service clients and signed entitlement verification."""

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from typing import Any

import jwt
import keyring

from .common import CliError, digest, home, now, read_object, write_private

# @forge:component
# id: cli_identity
# name: CLI Identity
# description: Pair human accounts and verify installation-bound signed entitlements.
# container: container:workbench_cli
# responsibilities:
# - Store tokens in an OS credential store and fail closed on untrusted leases.
# @forge:end


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Do not forward credentials or POST requests to redirect destinations."""

    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


def service_config() -> dict[str, Any]:
    """Read operator-provisioned service URL, client ID and trusted public keys."""
    path = home() / "service.json"
    if path.is_symlink() or not path.exists():
        raise CliError("Configure FORGE_HOME/service.json with the deployed service URL and keys")
    return read_object(path)


def validate_url(url: str) -> str:
    """Require HTTPS except explicit loopback development endpoints."""
    parsed = urllib.parse.urlsplit(url)
    if parsed.username or parsed.password or parsed.fragment:
        raise CliError("Service URLs must not contain credentials or fragments")
    if parsed.scheme != "https" and not (
        parsed.scheme == "http" and parsed.hostname in {"127.0.0.1", "localhost", "::1"}
    ):
        raise CliError("Service URLs require HTTPS (HTTP is allowed only on loopback)")
    if not parsed.hostname:
        raise CliError("Invalid service URL")
    return url.rstrip("/")


def request(
    url: str, payload: dict[str, Any] | None = None, token: str | None = None, form: bool = False
) -> dict[str, Any]:
    """Make a bounded authenticated request without leaking server error bodies."""
    validate_url(url)
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if payload is not None:
        headers["Content-Type"] = (
            "application/x-www-form-urlencoded" if form else "application/json"
        )
        data = (urllib.parse.urlencode(payload) if form else json.dumps(payload)).encode()
    req = urllib.request.Request(url, data=data, headers=headers)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=15) as response:
            raw = response.read(2_000_001)
    except urllib.error.HTTPError as exc:
        if exc.code == 400 and form:
            try:
                value = json.loads(exc.read(4096))
            except (ValueError, UnicodeError):
                value = None
            error = value.get("error") if isinstance(value, dict) else None
            if isinstance(error, str) and error in {
                "authorization_pending",
                "slow_down",
                "access_denied",
                "expired_token",
                "invalid_grant",
            }:
                return {"error": error}
        raise CliError(f"Service rejected request (HTTP {exc.code})") from None
    except urllib.error.URLError:
        raise CliError("Service unavailable; check connectivity and configured URL") from None
    if len(raw) > 2_000_000:
        raise CliError("Service response exceeds limit")
    result = json.loads(raw)
    if not isinstance(result, dict):
        raise CliError("Service response must be an object")
    return result


def credential(name: str, value: str | None = None, delete: bool = False) -> str | None:
    """Read/write OS-keyring credentials with no plaintext fallback."""
    namespace = "forge-workbench:" + digest(service_config()["url"])[:20]
    try:
        if delete:
            if keyring.get_password(namespace, name):
                keyring.delete_password(namespace, name)
            return None
        if value is not None:
            keyring.set_password(namespace, name, value)
            return None
        return keyring.get_password(namespace, name)
    except keyring.errors.KeyringError:
        raise CliError(
            "OS credential store unavailable; CI may supply FORGE_AUTOMATION_TOKEN"
        ) from None


def verify_signed(token: str, audience: str) -> dict[str, Any]:
    """Verify an EdDSA JWT against pinned issuer keys and required temporal claims."""
    cfg = service_config()
    try:
        header = jwt.get_unverified_header(token)
        key = cfg["public_keys"][header["kid"]]
        return jwt.decode(
            token,
            key,
            algorithms=["EdDSA"],
            audience=audience,
            issuer=cfg["issuer"],
            options={"require": ["exp", "iat", "nbf", "iss", "aud"]},
        )
    except (jwt.PyJWTError, KeyError, TypeError, ValueError):
        raise CliError("Signed token is invalid, expired or from an untrusted issuer") from None


# @forge:code
# id: pair_cli_account
# name: Pair CLI Account
# description: Request website approval and store renewable credentials in the OS keychain.
# component: component:cli_identity
# symbol: login
# @forge:end
def login(org: str | None, no_browser: bool) -> dict[str, Any]:
    """Perform RFC 8628 device pairing with bounded polling and OS-keyring storage."""
    cfg = service_config()
    base = validate_url(cfg["url"])
    payload = {"client_id": cfg["client_id"]}
    if org:
        payload["organization"] = org
    device = request(base + "/oauth/device/code", payload, form=True)
    verification = validate_url(device["verification_uri"])
    print(f"Open {verification} and enter {device['user_code']}", file=sys.stderr)
    if not no_browser:
        webbrowser.open(verification)
    interval = max(1, int(device.get("interval", 5)))
    deadline = time.monotonic() + min(int(device["expires_in"]), 900)
    while time.monotonic() < deadline:
        time.sleep(interval)
        result = request(
            base + "/oauth/token",
            {
                "client_id": cfg["client_id"],
                "device_code": device["device_code"],
                "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
            },
            form=True,
        )
        if result.get("error") == "slow_down":
            interval += 5
        elif result.get("error") == "authorization_pending":
            continue
        elif result.get("error"):
            raise CliError("Pairing denied or expired")
        else:
            save_session(result)
            (home() / "account.json").unlink(missing_ok=True)
            identity = api("/cli/me")
            workspaces = api("/workspaces")["workspaces"]
            selected = choose_workspace(workspaces, org)
            write_private(
                home() / "account.json", {"user_id": identity["id"], "organization": selected["id"]}
            )
            return {
                "authenticated": True,
                "email": identity["email"],
                "organization": selected["id"],
                "workspace": selected["name"],
            }
    raise CliError("Pairing expired; run forge login again")


def activation(
    action: str, org: str | None = None, headless: bool = False, token_stdin: bool = False
) -> dict[str, Any]:
    """Activate, refresh or revoke the configured installation identity."""
    cfg = service_config()
    cached_path = home() / "installation.json"
    cached = read_object(cached_path) if cached_path.exists() else {}
    if action in {"refresh", "deactivate"} and not cached.get("installation_id"):
        raise CliError("No installation is activated")
    token = None
    if token_stdin:
        token = sys.stdin.read(16384).strip()
    elif headless:
        token = os.environ.get("FORGE_AUTOMATION_TOKEN")
    else:
        token = access_token() if action == "activate" else credential("installation")
    if not token:
        raise CliError(
            "Authentication required; login or provide a CI token through stdin/environment"
        )
    selected = (
        read_object(home() / "account.json").get("organization")
        if (home() / "account.json").exists()
        else None
    )
    payload = {
        "organization": org
        or (selected if action == "activate" else None)
        or cached.get("organization"),
        "installation_id": cached.get("installation_id"),
        "product_version": "0.1.0",
    }
    if action == "activate":
        import secrets
        import uuid

        pending = credential("pending-installation") if not headless and not token_stdin else None
        registration = (
            json.loads(pending)
            if pending
            else {
                "request_id": str(uuid.uuid4()),
                "installation_token": "forge_install_" + secrets.token_urlsafe(32),
                "organization": payload["organization"],
            }
        )
        if registration["organization"] != payload["organization"]:
            raise CliError("An activation is pending for another organisation; retry it first")
        if not headless and not token_stdin:
            credential("pending-installation", json.dumps(registration))
        payload.update(registration)
    result = request(validate_url(cfg["url"]) + f"/api/installations/{action}", payload, token)
    if action == "deactivate":
        cached_path.unlink(missing_ok=True)
        if not headless and not token_stdin:
            credential("installation", delete=True)
        return {"activated": False}
    claims = verify_signed(result["lease"], "forge-entitlement")
    if action == "refresh" and result.get("installation_id") != cached.get("installation_id"):
        raise CliError("Refresh returned a different installation")
    if claims.get("installation_id") != result.get("installation_id"):
        raise CliError("Lease installation identity mismatch")
    if not claims.get("organization") or (
        payload["organization"] and claims["organization"] != payload["organization"]
    ):
        raise CliError("Lease organization identity mismatch")
    if (
        not isinstance(claims.get("valid_until"), (int, float))
        or claims["valid_until"] > claims["exp"]
    ):
        raise CliError("Lease must declare validity ending no later than signed grace expiry")
    if not headless and not token_stdin:
        installation_token = result.get("installation_token")
        if action == "activate" and not installation_token:
            raise CliError("Activation response is missing its separate installation credential")
        credential("installation", installation_token or token)
        if action == "activate":
            credential("pending-installation", delete=True)
    write_private(
        cached_path,
        {
            "installation_id": result["installation_id"],
            "organization": claims["organization"],
            "lease": result["lease"],
            "refreshed_at": now(),
        },
    )
    return license_status()


def license_status() -> dict[str, Any]:
    """Read the signed cached lease without sending project data to the service."""
    path = home() / "installation.json"
    if not path.exists():
        return {"activated": False, "state": "unactivated"}
    cached = read_object(path)
    try:
        claims = verify_signed(cached["lease"], "forge-entitlement")
        if claims.get("installation_id") != cached.get("installation_id"):
            raise CliError("Installation identity mismatch")
        state = "valid" if time.time() <= claims["valid_until"] else "grace"
        return {
            "activated": True,
            "state": state,
            "installation_id": cached["installation_id"],
            "organization": claims["organization"],
            "valid_until": claims["valid_until"],
            "grace_until": claims["exp"],
            "refreshed_at": cached["refreshed_at"],
        }
    except (CliError, KeyError):
        return {"activated": False, "state": "invalid_or_expired"}


def require_entitlement() -> None:
    """Reject new protected work without a valid signed lease or bounded grace."""
    if license_status()["state"] not in {"valid", "grace"}:
        raise CliError("This operation requires an active installation entitlement")


def save_session(result: dict[str, Any]) -> None:
    """Store renewable credentials together in the OS keychain, never in project files."""
    if (
        not isinstance(result.get("access_token"), str)
        or not isinstance(result.get("refresh_token"), str)
        or not isinstance(result.get("expires_in"), int)
        or not 0 < result["expires_in"] <= 86400
    ):
        raise CliError("Invalid login token response")
    credential(
        "session",
        json.dumps(
            {
                "access_token": result["access_token"],
                "refresh_token": result["refresh_token"],
                "expires_at": time.time() + result["expires_in"],
            }
        ),
    )


def access_token() -> str:
    """Serialize refresh rotation across CLI processes sharing an OS keychain."""
    import fcntl

    lock_path = home() / "session.lock"
    if lock_path.is_symlink():
        raise CliError("Refusing symlinked session lock")
    with lock_path.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return _access_token()


def _access_token() -> str:
    """Renew the website-issued CLI session before expiry while holding its lock."""
    stored = credential("session")
    if not stored:
        raise CliError("Sign in with forge login")
    session = json.loads(stored)
    if session["expires_at"] <= time.time() + 30:
        result = request(
            validate_url(service_config()["url"]) + "/oauth/token",
            {
                "client_id": "forge-cli",
                "grant_type": "refresh_token",
                "refresh_token": session["refresh_token"],
            },
            form=True,
        )
        if result.get("error"):
            credential("session", delete=True)
            raise CliError("CLI session expired or revoked; run forge login")
        save_session(result)
        return str(result["access_token"])
    return str(session["access_token"])


def api(path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    """Call the authoritative marketing account API using a renewable CLI session."""
    return request(validate_url(service_config()["url"]) + "/api" + path, payload, access_token())


def choose_workspace(workspaces: list[dict[str, Any]], selected: str | None) -> dict[str, Any]:
    """Resolve an explicit organisation, a sole workspace, or an interactive selection."""
    if selected:
        matches = [w for w in workspaces if w["id"] == selected]
        if len(matches) != 1:
            raise CliError("Organisation unavailable to this account")
        return matches[0]
    if len(workspaces) == 1:
        return workspaces[0]
    if not sys.stdin.isatty():
        raise CliError("Multiple workspaces; select one using --org UUID")
    for i, workspace in enumerate(workspaces, 1):
        print(f"{i}. {workspace['name']} ({workspace['id']})", file=sys.stderr)
    value = input("Workspace number: ")
    if not value.isdigit() or not 1 <= int(value) <= len(workspaces):
        raise CliError("Invalid workspace selection")
    return workspaces[int(value) - 1]


def logout() -> dict[str, Any]:
    """Revoke the remote CLI session before deleting local credentials."""
    if credential("session"):
        api("/cli/logout", {})
    credential("session", delete=True)
    credential("human", delete=True)
    (home() / "account.json").unlink(missing_ok=True)
    return {"authenticated": False}


def configure_server(url: str) -> None:
    """Discover public trust material from the explicitly selected website origin."""
    base = validate_url(url)
    parsed = urllib.parse.urlsplit(base)
    if parsed.path not in {"", "/"} or parsed.query:
        raise CliError("Use the website origin, without a path or query")
    cfg = request(base + "/api/cli/config")
    if cfg.get("url") != base or cfg.get("issuer") != base or cfg.get("client_id") != "forge-cli":
        raise CliError("Account authority identity mismatch")
    if not isinstance(cfg.get("public_keys"), dict):
        raise CliError("Invalid authority public keys")
    write_private(home() / "service.json", cfg)


# @forge:code
# id: verify_cli_entitlement
# name: Verify Cli Entitlement
# description: Verify a signed installation entitlement against pinned keys, identity and bounded
#   offline grace.
# component: component:cli_identity
# symbol: require_entitlement
# @forge:end

# @forge:code
# id: store_cli_credentials
# name: Store Cli Credentials
# description: Store service-scoped credentials in the OS keyring with no plaintext fallback.
# component: component:cli_identity
# symbol: credential
# @forge:end

# @forge:code
# id: activate_cli_installation
# name: Activate Cli Installation
# description: Activate, refresh or deactivate an installation using verified server identity and
#   privately persisted entitlement state.
# component: component:cli_identity
# symbol: activation
# @forge:end
