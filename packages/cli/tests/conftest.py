"""Isolated generic projects for public CLI acceptance tests."""

import time
from pathlib import Path
from typing import Any

import jwt
import pytest
import yaml
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from forge_cli import services
from forge_cli.common import write_private
from forge_cli.project import initialize


@pytest.fixture
def root(tmp_path: Path) -> Path:
    """Create a generic project with no network or cloud credentials."""
    initialize(tmp_path, ["codex"], None, False)
    return tmp_path


def script(root: Path, name: str, body: str) -> Path:
    """Write a project-owned Bash script."""
    path = root / ".forge/scripts" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(body)
    return path


def settings(root: Path, operations: dict) -> None:
    """Write explicit execution configuration."""
    (root / ".forge/operations.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "operations": operations,
            }
        )
    )


SUCCESS = """python3 - <<'PY'
import json, os
from pathlib import Path
run = json.loads(Path(os.environ['FORGE_INPUT']).read_text())
result = {'schema_version': '1.0.0', 'run_id': run['id'],
          'repository_id': run['repository_id'], 'environment': run['environment'],
          'actual_sha': run.get('resolved_ref') or run['source']['actual_sha'],
          'working_tree_digest': run['source']['working_tree_digest'], 'state': 'succeeded'}
Path(os.environ['FORGE_RESULT']).write_text(json.dumps(result))
PY
"""


@pytest.fixture
def identity(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Path, Any]:
    """Provision only test public trust material and an in-memory credential store."""
    monkeypatch.setenv("FORGE_HOME", str(tmp_path / "identity"))
    key = Ed25519PrivateKey.generate()
    public = (
        key.public_key()
        .public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
        .decode()
    )
    cfg = {
        "url": "http://127.0.0.1:1",
        "issuer": "forge-test",
        "client_id": "forge-cli",
        "public_keys": {"test": public},
    }
    write_private(services.home() / "service.json", cfg)
    values = {}
    monkeypatch.setattr(services.keyring, "get_password", lambda service, name: values.get(name))
    monkeypatch.setattr(
        services.keyring, "set_password", lambda service, name, value: values.update({name: value})
    )
    monkeypatch.setattr(
        services.keyring, "delete_password", lambda service, name: values.pop(name, None)
    )
    return services.home(), key


def token(key: Any, **updates: Any) -> str:
    """Sign a short-lived test lease with explicit identity and temporal claims."""
    claims = {
        "iss": "forge-test",
        "aud": "forge-entitlement",
        "iat": time.time() - 1,
        "nbf": time.time() - 1,
        "exp": time.time() + 60,
        "valid_until": time.time() + 30,
        "installation_id": "install-test",
        "organization": "org-test",
        **updates,
    }
    return jwt.encode(claims, key, algorithm="EdDSA", headers={"kid": "test"})
