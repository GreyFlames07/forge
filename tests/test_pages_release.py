"""Release-discovery boundaries; GitHub HTTP responses are explicitly substituted here."""

import importlib.util
import json
import urllib.error
from pathlib import Path
from typing import Any

import pytest

SPEC = importlib.util.spec_from_file_location(
    "fetch_pages_release",
    Path(__file__).resolve().parents[1] / "scripts/fetch_pages_release.py",
)
assert SPEC and SPEC.loader
release = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(release)


def fixture_release() -> tuple[dict[str, Any], dict[str, bytes]]:
    """Provide a complete four-platform release with bounded manifest bytes."""
    assets = []
    responses = {}
    for platform in release.PLATFORMS:
        name = platform + ".txt"
        url = f"https://github.com/example/forge/releases/download/v0.1.0/{name}"
        archive = f"forge-0.1.0-{platform}.tar.gz"
        assets += [{"name": name, "browser_download_url": url}, {"name": archive}]
        responses[url] = f"0.1.0\n{archive}\n{'a' * 64}\n".encode()
    return {"tag_name": "v0.1.0", "assets": assets}, responses


def test_stage_complete_release(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Stage all platform manifests and keep API credentials off public asset requests."""
    metadata, responses = fixture_release()
    calls = []

    def read(url: str, limit: int, token: str | None = None) -> bytes:
        calls.append((url, token))
        return json.dumps(metadata).encode() if "api.github.com" in url else responses[url]

    monkeypatch.setattr(release, "read_url", read)
    output = tmp_path / "manifests"
    assert release.prepare("example/forge", output, "private-api-token")["available"]
    assert len(list(output.glob("*.txt"))) == 4
    assert calls[0][1] == "private-api-token"
    assert all(token is None for _, token in calls[1:])


@pytest.mark.parametrize("fault", ["missing", "wrong_version", "foreign_url", "missing_archive"])
def test_reject_incomplete_release(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, fault: str
) -> None:
    """Fail before writing any manifests when release identity or completeness is uncertain."""
    metadata, responses = fixture_release()
    if fault == "missing":
        metadata["assets"].pop(0)
    elif fault == "wrong_version":
        metadata["tag_name"] = "v0.2.0"
    elif fault == "foreign_url":
        metadata["assets"][0]["browser_download_url"] = "https://foreign.example/manifest"
    else:
        metadata["assets"].pop(1)
    monkeypatch.setattr(
        release,
        "read_url",
        lambda url, *_: (
            json.dumps(metadata).encode() if "api.github.com" in url else responses[url]
        ),
    )
    output = tmp_path / "manifests"
    with pytest.raises(ValueError):
        release.prepare("example/forge", output)
    assert not list(output.glob("*.txt"))


def test_first_publication_has_no_installer(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A missing release is explicit; other HTTP failures are not silently treated as absence."""

    def unavailable(url: str, *_: Any) -> bytes:
        raise urllib.error.HTTPError(url, 404, "Not found", {}, None)

    monkeypatch.setattr(release, "read_url", unavailable)
    assert not release.prepare("example/forge", tmp_path / "empty")["available"]
# @forge:test_case
# description: Substitute explicit GitHub API and asset bytes to check complete release
#   staging, identity mismatches, missing assets, unpublished state and credential
#   separation.
# id: pages_release_discovery
# name: Pages Release Discovery
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:prepare_pages_release_metadata
#   types:
#   - unit.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_stage_complete_release
# @forge:end


def test_api_failure_is_not_reported_as_unpublished(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Keep service/authentication failures visible instead of silently disabling installation."""

    def failing(url: str, *_: Any) -> bytes:
        raise urllib.error.HTTPError(url, 503, "Unavailable", {}, None)

    monkeypatch.setattr(release, "read_url", failing)
    with pytest.raises(urllib.error.HTTPError):
        release.prepare("example/forge", tmp_path / "failed")


# @forge:test_case
# id: coverage_tests_test_pages_release_test_reject_incomplete_release
# name: test_pages_release.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: isolated
#   profile: isolated
# execution:
#   target: repository_unit
# covers:
# - subject: code:prepare_pages_release_metadata
#   types:
#   - unit.negative
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_reject_incomplete_release
# @forge:end
