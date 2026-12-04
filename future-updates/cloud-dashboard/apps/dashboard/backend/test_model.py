"""Contract tests for incremental branch loading and bounded untrusted Git blobs."""

import base64
import hashlib
import importlib.util
import io
import json
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).parent))

SPEC = importlib.util.spec_from_file_location("cloud_model", Path(__file__).with_name("model.py"))
assert SPEC and SPEC.loader
model = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(model)
ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture(autouse=True)
def isolated_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Never read or write a developer's persistent branch cache in tests."""
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path / "cache"))


def test_head_check_authorizes_without_loading_model(monkeypatch: pytest.MonkeyPatch) -> None:
    """A head probe requests only the authorized branch record, without Git blobs."""
    calls: list[tuple[str, str]] = []

    def download(url: str, token: str = "", limit: int = 0) -> bytes:
        calls.append((url, token))
        return json.dumps({"commit": {"sha": "a" * 40}}).encode()

    monkeypatch.setattr(model, "download", download)
    assert model.load_model("example/notes", "feature/work", "secret", True) == {
        "revision": "a" * 40
    }
    assert calls == [
        ("https://api.github.com/repos/example/notes/branches/feature%2Fwork", "secret")
    ]


def git_response(files: dict[str, bytes], url: str, revision: str) -> bytes:
    """Model real Git tree/blob contracts while keeping provider traffic substituted."""
    blobs = {
        hashlib.sha1(b"blob " + str(len(content)).encode() + b"\0" + content).hexdigest(): content
        for content in files.values()
    }
    if "/branches/" in url:
        return json.dumps({"commit": {"sha": revision}}).encode()
    if "/git/trees/" in url:
        return json.dumps(
            {
                "truncated": False,
                "tree": [
                    {
                        "path": name,
                        "type": "blob",
                        "mode": "100644",
                        "size": len(content),
                        "sha": hashlib.sha1(
                            b"blob " + str(len(content)).encode() + b"\0" + content
                        ).hexdigest(),
                    }
                    for name, content in files.items()
                ],
            }
        ).encode()
    content = blobs[url.rsplit("/", 1)[1]]
    return json.dumps(
        {"encoding": "base64", "content": base64.b64encode(content).decode()}
    ).encode()


# @forge:test_case
# id: branch_model_read
# name: Read Current GitHub Branch
# description: Compile generic files at changing branch revisions through a substituted transport.
# verifies:
# - criterion: criterion:incremental_model_integrity
#   description: Reuse the same head and download changed blobs while reflecting deletions.
# - criterion: criterion:flow_read_published_model_25_behavior
#   description: Resolve one branch commit and compile that revision using the shared engine.
# - criterion: criterion:snapshot_read_integrity
#   description: Bind returned provenance to the requested repository and resolved commit.
# @forge:end
def test_branch_moves_recompile_current_revision(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """Reuse unchanged blobs and model, delete removed inputs, and check authorization each time."""
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))
    example = ROOT / "examples/team_notes"
    files = {
        p.relative_to(example).as_posix(): p.read_bytes()
        for p in example.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts
    }
    revision = "a" * 40
    calls = []

    def download(url: str, token: str = "", limit: int = 0) -> bytes:
        calls.append(url)
        if "/branches/" in url:
            return json.dumps({"commit": {"sha": revision}}).encode()
        blobs = {
            hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest(): data
            for data in files.values()
        }
        if "/git/trees/" in url:
            return json.dumps(
                {
                    "truncated": False,
                    "tree": [
                        {
                            "path": name,
                            "type": "blob",
                            "mode": "100644",
                            "sha": hashlib.sha1(
                                b"blob " + str(len(data)).encode() + b"\0" + data
                            ).hexdigest(),
                            "size": len(data),
                        }
                        for name, data in files.items()
                    ],
                }
            ).encode()
        data = blobs[url.rsplit("/", 1)[1]]
        return json.dumps(
            {"encoding": "base64", "content": base64.b64encode(data).decode()}
        ).encode()

    monkeypatch.setattr(model, "download", download)
    first = model.load_model("example/notes", "feature/model", "private-token")
    assert first["source"]["revision"] == revision
    assert first["model"]["system"]["id"] == "team_notes"
    assert "src/notes.py" in first["sources"]
    before = len(calls)
    assert model.load_model("example/notes", "feature/model") == first
    assert len(calls) == before + 1  # authorization still happens on cache hit
    revision = "b" * 40
    files["src/notes.py"] += b"\n# changed source\n"
    before = len([url for url in calls if "/git/blobs/" in url])
    updated = model.load_model("example/notes", "feature/model")
    assert updated["source"]["revision"] == revision
    assert len([url for url in calls if "/git/blobs/" in url]) == before + 1
    assert "changed source" in updated["sources"]["src/notes.py"]
    revision = "c" * 40
    del files["src/notes.py"]
    assert "src/notes.py" not in model.load_model("example/notes", "feature/model")["sources"]


@pytest.mark.parametrize(
    "repository,branch",
    [
        ("../bad", "main"),
        ("a/b", "../secret"),
        ("a/b", "-option"),
        ("https://evil/x", "main"),
    ],
)
def test_invalid_locator_never_contacts_network(
    repository: str, branch: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Only a GitHub repository and literal source branch can enter the reader."""

    def fail(*args: Any) -> bytes:
        raise AssertionError("Network should not be used")

    monkeypatch.setattr(model, "download", fail)
    with pytest.raises(ValueError):
        model.load_model(repository, branch)


def test_failed_refresh_keeps_previous_model(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """An unauthorized read cannot use a previously cached private model."""
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))

    def denied(*args: Any) -> bytes:
        raise ValueError("denied")

    monkeypatch.setattr(model, "download", denied)
    with pytest.raises(ValueError, match="denied"):
        model.load_model("example/notes", "main")
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("name", ["../outside", "/absolute", "repo/../../outside", "repo/a\\b"])
def test_tree_rejects_traversal(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, name: str) -> None:
    """Git tree paths cannot escape the private compilation directory."""
    import model_cache

    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))

    def download(*args: Any) -> bytes:
        return json.dumps(
            {
                "tree": [
                    {
                        "path": name,
                        "type": "blob",
                        "mode": "100644",
                        "sha": "a" * 40,
                        "size": 1,
                    }
                ]
            }
        ).encode()

    with pytest.raises(ValueError, match="Unsafe repository path"):
        model_cache.update_model("example/notes", "main", "b" * 40, "", download)


def test_api_redirects_never_forward_credentials(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The blob reader has no archive redirect path; credentials stay on GitHub API."""
    import urllib.error

    calls = []

    class Transport:
        def open(self, request: Any, timeout: int) -> io.BytesIO:
            calls.append(request)
            raise urllib.error.HTTPError(
                request.full_url,
                302,
                "redirect",
                {"Location": "https://evil.example/private"},
                None,
            )

    monkeypatch.setattr(model.urllib.request, "build_opener", lambda *args: Transport())
    with pytest.raises(ValueError):
        model.download("https://api.github.com/repos/example/notes/branches/main", "private")
    assert len(calls) == 1
