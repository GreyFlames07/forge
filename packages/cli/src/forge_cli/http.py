"""Bounded HTTP helpers for customer-owned local and provider services."""

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from .common import CliError


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Do not forward credentials or POST requests to redirect destinations."""

    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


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


# @forge:code
# id: request_customer_services
# name: Request Customer Services
# description: Bound customer-owned HTTP responses, refuse credential-forwarding redirects
#   and validate secure URLs without importing account, keyring or entitlement clients.
# component: component:cli_interface
# symbol: request
# verification:
#   required: []
# @forge:end
