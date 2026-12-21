"""Authentication lifecycle tests with an explicit substituted native GitHub CLI/provider."""

import hashlib
import json
import os
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest

from forge_cli import cloud_github, github_auth
from forge_cli.common import CliError
from forge_cli.file_records import read, write


def wait_state(root: Path, states: set[str]) -> dict[str, Any]:
    """Wait for an owned background login without assuming thread scheduling order."""
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        value = github_auth.public_status(root)
        if value["state"] in states:
            return value
        time.sleep(0.03)
    pytest.fail(f"GitHub state did not become {states}: {value}")


@pytest.fixture
def native(root: Path, monkeypatch: pytest.MonkeyPatch) -> tuple[Path, Path, list]:
    """Run native subprocesses with substituted GitHub consent and repository access."""
    for key in ("GH_TOKEN", "GITHUB_TOKEN"):
        monkeypatch.delenv(key, raising=False)
    for args in [
        ["init", "-b", "main"],
        ["remote", "add", "origin", "https://github.com/example/private.git"],
    ]:
        subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)
    directory = root / ".forge/local/native-auth-fixture"
    directory.mkdir(parents=True)
    executable = directory / "gh"
    executable.write_text("""#!/bin/sh
if [ "$1 $2" = "auth login" ]; then
  printf 'start\n' >> "$GITHUB_TEST_COUNT"
  printf 'fixture-secret-must-never-leak\n! First copy your one-time code: ABCD-1234\n'
  while [ ! -f "$GITHUB_TEST_RELEASE" ]; do sleep 0.05; done
  exit "${GITHUB_TEST_EXIT:-0}"
fi
exit 0
""")
    executable.chmod(0o755)
    release = directory / "authorize"
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "test-github")
    monkeypatch.setenv("PATH", str(directory) + os.pathsep + os.environ["PATH"])
    monkeypatch.setenv("GITHUB_TEST_RELEASE", str(release))
    monkeypatch.setenv("GITHUB_TEST_COUNT", str(directory / "started"))
    original = subprocess.run

    def run(args: list[str], *a: Any, **kw: Any) -> Any:
        if args[0] == "git" and "ls-remote" in args:
            allowed = release.exists() and os.environ.get("GITHUB_TEST_DENY") != "1"
            return subprocess.CompletedProcess(
                args,
                0 if allowed else 128,
                stdout="sha HEAD" if allowed else "",
                stderr="" if allowed else "fatal: could not read Username",
            )
        return original(args, *a, **kw)

    monkeypatch.setattr(github_auth.subprocess, "run", run)
    from forge_cli import cloud_sync

    synced: list = []
    monkeypatch.setattr(cloud_sync, "synchronize", lambda path: synced.append(path))
    return root, release, synced


# @forge:test_case
# id: worker_github_device_lifecycle
# name: Worker GitHub Device Lifecycle
# description: Exercise real owned subprocesses and atomic records with an explicit substituted
#   GitHub CLI/provider for deduplication, denial, expiry, origin binding and secret exclusion.
# verifies:
# - criterion: criterion:cloud_github_device_login
#   description: Only public expiring codes escape; repository access is checked before success.
# - criterion: criterion:cloud_github_reconnect
#   description: Retry denied/expired login without changing source or starting duplicate requests.
# @forge:end
def test_login_deduplicates_then_verifies_access_without_exposing_native_output(
    native: tuple,
) -> None:
    root, release, synced = native
    service = github_auth.GitHubAuth(root)
    try:
        assert service.check()["state"] == "auth_required"
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(lambda _: service.start(), range(2)))
        pending = wait_state(root, {"pending"})
        assert pending["user_code"] == "ABCD-1234"
        assert pending["verification_uri"] == github_auth.DEVICE_URL
        assert "fixture-secret" not in json.dumps(pending)
        assert (release.parent / "started").read_text().splitlines() == ["start"]
        release.touch()
        wait_state(root, {"authenticated"})
        deadline = time.monotonic() + 2
        while not synced and time.monotonic() < deadline:
            time.sleep(0.02)
        assert synced == [root]
        result = read(github_auth.location(root) / "status.json")
        assert "user_code" not in result and "fixture-secret" not in json.dumps(result)
    finally:
        service.close()


@pytest.mark.parametrize(
    "exit_code,denied,expected", [("1", False, "failed"), ("0", True, "access_denied")]
)
def test_denial_never_claims_repository_access(
    native: tuple, monkeypatch: pytest.MonkeyPatch, exit_code: str, denied: bool, expected: str
) -> None:
    root, release, synced = native
    monkeypatch.setenv("GITHUB_TEST_EXIT", exit_code)
    if denied:
        monkeypatch.setenv("GITHUB_TEST_DENY", "1")
    service = github_auth.GitHubAuth(root)
    try:
        service.start()
        wait_state(root, {"pending"})
        release.touch()
        assert wait_state(root, {expected})["state"] == expected
        assert not synced
    finally:
        service.close()


def test_expiry_and_retry_preserve_one_live_native_request(
    native: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    root, _, _ = native
    monkeypatch.setattr(github_auth, "LOGIN_TIMEOUT", 0.4)
    service = github_auth.GitHubAuth(root)
    try:
        service.start()
        wait_state(root, {"expired"})
        service.close()
        monkeypatch.setattr(github_auth, "LOGIN_TIMEOUT", 600)
        service.start()
        assert wait_state(root, {"pending"})["user_code"] == "ABCD-1234"
    finally:
        service.close()


def test_changed_origin_stops_the_attempt(native: tuple) -> None:
    root, _, synced = native
    service = github_auth.GitHubAuth(root)
    try:
        service.start()
        wait_state(root, {"pending"})
        subprocess.run(
            [
                "git",
                "-C",
                str(root),
                "remote",
                "set-url",
                "origin",
                "https://github.com/example/changed.git",
            ],
            check=True,
        )
        # The new origin does not inherit the old code or its status.
        assert github_auth.public_status(root)["state"] == "unknown"
        service.close()
        assert not synced
    finally:
        service.close()


def test_public_status_pins_destination_and_ignores_credential_fields(native: tuple) -> None:
    root, _, _ = native
    service = github_auth.GitHubAuth(root)
    try:
        service.start()
        wait_state(root, {"pending"})
        path = github_auth.location(root) / "status.json"
        value = read(path)
        write(
            path,
            {**value, "verification_uri": "https://evil.invalid", "oauth_token": "fixture-secret"},
        )
        public = github_auth.public_status(root)
        assert public["verification_uri"] == github_auth.DEVICE_URL
        assert "oauth_token" not in public
    finally:
        service.close()


def test_local_or_foreign_origins_cannot_start_github_login(
    native: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    root, _, _ = native
    monkeypatch.delenv("FORGE_CLOUD_WORKER_ID")
    with pytest.raises(CliError, match="cloud-only"):
        github_auth.GitHubAuth(root).start()
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "worker")
    for url in [
        "https://github.com.evil.invalid/example/repo",
        "https://token@github.com/example/repo",
        "https://gitlab.com/example/repo",
    ]:
        subprocess.run(["git", "-C", str(root), "remote", "set-url", "origin", url], check=True)
        with pytest.raises(CliError, match="github.com"):
            github_auth.GitHubAuth(root).start()


@pytest.mark.parametrize(
    "message,expected",
    [
        ("fatal: could not read Username", True),
        ("Authentication failed", True),
        ("Could not resolve host: github.com", False),
        ("SSL certificate problem", False),
        ("Failed to connect to github.com", False),
    ],
)
def test_auth_rejection_is_distinct_from_transport_failure(message: str, expected: bool) -> None:
    assert github_auth.authentication_error(message) == expected


def test_cli_shows_public_code_on_stderr_and_returns_pending_for_automation(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    replies = iter(
        [
            {"state": "auth_required"},
            {
                "state": "pending",
                "user_code": "ABCD-1234",
                "verification_uri": github_auth.DEVICE_URL,
            },
        ]
    )
    monkeypatch.setattr(cloud_github, "worker_request", lambda *a: next(replies))
    monkeypatch.setattr(cloud_github.sys.stdin, "isatty", lambda: False)
    opened = []
    monkeypatch.setattr(cloud_github.webbrowser, "open", lambda url: opened.append(url))
    assert cloud_github.connect_github(4174, False)["state"] == "pending"
    output = capsys.readouterr()
    assert not output.out and "ABCD-1234" in output.err
    assert opened == [github_auth.DEVICE_URL]


def test_interactive_cli_waits_for_verified_completion(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    replies = iter(
        [
            {"state": "auth_required"},
            {
                "state": "pending",
                "user_code": "ABCD-1234",
                "verification_uri": github_auth.DEVICE_URL,
            },
            {"state": "authenticated"},
        ]
    )
    monkeypatch.setattr(cloud_github, "worker_request", lambda *a: next(replies))
    monkeypatch.setattr(cloud_github.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(cloud_github.time, "sleep", lambda _: None)
    assert cloud_github.connect_github(4174, True)["state"] == "authenticated"
    output = capsys.readouterr()
    assert "Waiting for authorization" in output.err and "Repository access verified" in output.err


def test_deployment_supplied_token_is_not_silently_replaced(
    native: tuple, monkeypatch: pytest.MonkeyPatch
) -> None:
    root, _, _ = native
    monkeypatch.setenv("GH_TOKEN", "fixture-deployment-secret")
    with pytest.raises(CliError, match="deployment secrets") as error:
        github_auth.GitHubAuth(root).start()
    assert "fixture-deployment-secret" not in str(error.value)


@pytest.mark.parametrize("expires", [None, "tomorrow", float("nan")])
def test_malformed_expiry_never_exposes_a_device_code(native: tuple, expires: Any) -> None:
    root, _, _ = native
    target = github_auth.origin(root)
    assert target
    write(
        github_auth.location(root) / "status.json",
        {
            "origin_digest": hashlib.sha256(target[0].encode()).hexdigest(),
            "state": "pending",
            "reason": "waiting",
            "user_code": "ABCD-1234",
            "expires_at": expires,
        },
    )
    value = github_auth.public_status(root)
    assert value["state"] == "failed" and "user_code" not in value


def test_cli_rejects_an_untrusted_verification_destination(monkeypatch: pytest.MonkeyPatch) -> None:
    import io

    class Response(io.BytesIO):
        def __enter__(self) -> "Response":
            return self

        def __exit__(self, *args: Any) -> None:
            self.close()

    class Opener:
        def open(self, request: Any, timeout: int) -> Response:
            assert request.get_header("Origin") == "http://127.0.0.1:4174"
            assert request.get_header("X-forge-observe") == "1"
            return Response(
                json.dumps(
                    {
                        "github": {
                            "state": "pending",
                            "user_code": "ABCD-1234",
                            "verification_uri": "https://evil.invalid",
                        }
                    }
                ).encode()
            )

    monkeypatch.setattr(cloud_github.urllib.request, "build_opener", lambda *a: Opener())
    with pytest.raises(CliError, match="unavailable"):
        cloud_github.worker_request(4174, "github_login")


def test_interrupted_login_without_native_lease_requires_a_new_attempt(native: tuple) -> None:
    root, _, _ = native
    target = github_auth.origin(root)
    assert target
    write(
        github_auth.location(root) / "status.json",
        {
            "origin_digest": hashlib.sha256(target[0].encode()).hexdigest(),
            "state": "pending",
            "reason": "waiting",
            "user_code": "ABCD-1234",
            "expires_at": time.time() + 600,
        },
    )
    value = github_auth.public_status(root)
    assert value["state"] == "failed" and "interrupted" in value["reason"]
    assert "user_code" not in value
    service = github_auth.GitHubAuth(root)
    try:
        service.start()
        assert wait_state(root, {"pending"})["user_code"] == "ABCD-1234"
    finally:
        service.close()


def test_launcher_retains_worker_when_device_login_cannot_start(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def reject(*args: Any) -> None:
        raise CliError("Rotate the deployment secret before using device sign-in.")

    monkeypatch.setattr(cloud_github, "worker_request", reject)
    assert cloud_github.connect_github(4174, True)["state"] == "error"
    assert "Rotate the deployment secret" in capsys.readouterr().err
