"""Native subprocess lifecycle with substituted Codex consent, never live credentials."""

import json
import os
import time
from pathlib import Path

import pytest

from forge_cli.codex_auth import DEVICE_URL, CodexAuth, public_status
from forge_cli.file_records import write


def wait(root: Path, state: str) -> dict:
    """Wait for an owned login state with a bounded scheduling deadline."""
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        result = public_status(root)
        if result["state"] == state:
            return result
        time.sleep(0.02)
    pytest.fail(f"Codex did not reach {state}: {result}")


# @forge:test_case
# id: worker_codex_device_lifecycle
# name: Worker Codex Device Lifecycle
# description: Substitute provider consent while running real native subprocesses and private
#   records; assert public progress, deduplication, success and interrupted-attempt rejection.
# verifies:
# - criterion: criterion:cloud_codex_device_login
#   description: Native credentials stay private while public expiring progress is shown.
# @forge:end
def test_native_device_request_is_bounded_and_only_exposes_public_code(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    binary = root / ".forge/local/bin"
    binary.mkdir(parents=True)
    release = binary / "consent"
    executable = binary / "codex"
    executable.write_text(f'''#!/bin/sh
if [ "$2" = status ]; then test -f "{release}"; exit $?; fi
printf 'secret-not-public\\none-time code (expires in 15 minutes)\\nABCD-12345\\n'
while [ ! -f "{release}" ]; do sleep 0.02; done
''')
    executable.chmod(0o755)
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "fixture")
    monkeypatch.setenv("PATH", str(binary) + os.pathsep + os.environ["PATH"])
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("CODEX_ACCESS_TOKEN", raising=False)
    service = CodexAuth(root)
    try:
        assert service.check()["state"] == "auth_required"
        service.start()
        pending = wait(root, "pending")
        assert pending["verification_uri"] == DEVICE_URL
        assert pending["user_code"] == "ABCD-12345"
        assert "secret-not-public" not in json.dumps(pending)
        assert service.start()["user_code"] == "ABCD-12345"
        release.touch()
        result = wait(root, "authenticated")
        assert "user_code" not in result
    finally:
        service.close()


def test_abandoned_or_expired_codes_cannot_be_reused(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "fixture")
    path = root / ".forge/local/codex-auth/status.json"
    write(
        path,
        {
            "state": "pending",
            "reason": "Pending",
            "expires_at": time.time() + 60,
            "user_code": "ABCD-12345",
            "verification_uri": "https://evil.invalid",
        },
    )
    assert public_status(root)["state"] == "failed"
    write(path, {"state": "pending", "reason": "Pending", "expires_at": 0})
    assert public_status(root)["state"] == "expired"
