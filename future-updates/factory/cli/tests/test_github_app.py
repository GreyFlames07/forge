"""GitHub App scope/secret contract with substituted HTTPS token exchange."""

import json
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.rsa import generate_private_key

from forge_cli import github_app
from forge_cli.common import CliError


# @forge:test_case
# id: github_app_repository_scope
# name: GitHub App Repository Scope
# description: Use a real RSA key and substituted HTTPS exchange to assert exact repository and
#   minimal contents/PR requests, private token caching and rejection of foreign origins.
# verifies:
# - criterion: criterion:cloud_ticket_publication
#   description: Coordinator credentials are repository-restricted and stay private.
# @forge:end
def test_installation_exchange_requests_only_selected_repository_and_permissions(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    subprocess.run(["git", "-C", str(root), "init"], check=True, capture_output=True)
    subprocess.run(
        ["git", "-C", str(root), "remote", "add", "origin", "https://github.com/example/forge.git"],
        check=True,
        capture_output=True,
    )
    config = root / ".forge/local/app.json"
    key = config.with_suffix(".pem")
    config.write_text(
        json.dumps({"app_id": 123, "installation_id": 456, "repository": "example/forge"})
    )
    key.write_bytes(
        generate_private_key(public_exponent=65537, key_size=2048).private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    key.chmod(0o600)
    monkeypatch.setattr(github_app, "CONFIG", config)
    monkeypatch.setattr(github_app, "KEY", key)
    monkeypatch.setattr(github_app, "CACHE", config.parent / "cache")
    calls = []

    class Response:
        def __enter__(self) -> Any:
            return self

        def __exit__(self, *args: Any) -> None:
            pass

        def read(self, _size: int) -> bytes:
            return json.dumps(
                {
                    "token": "private-fixture-token",
                    "repository_selection": "selected",
                    "expires_at": (datetime.now(UTC) + timedelta(minutes=60)).isoformat(),
                }
            ).encode()

    class Opener:
        def open(self, request: Any, timeout: int) -> Response:
            calls.append(request)
            return Response()

    monkeypatch.setattr(github_app.urllib.request, "build_opener", lambda *args: Opener())
    assert github_app.token(root) == "private-fixture-token"
    assert github_app.token(root) == "private-fixture-token"
    assert len(calls) == 1
    assert json.loads(calls[0].data) == {
        "repositories": ["forge"],
        "permissions": {"contents": "write", "pull_requests": "write"},
    }
    assert calls[0].full_url == "https://api.github.com/app/installations/456/access_tokens"
    assert (github_app.CACHE / "token.json").stat().st_mode & 0o077 == 0
    config.write_text(
        json.dumps({"app_id": 123, "installation_id": 456, "repository": "other/repo"})
    )
    with pytest.raises(CliError, match="invalid"):
        github_app.token(root)
