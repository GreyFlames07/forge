"""One atomically replaced branch model and current file set; no revision archive."""

import base64
import fnmatch
import hashlib
import json
import os
import sqlite3
import tempfile
import urllib.parse
from collections.abc import Callable
from pathlib import Path, PurePosixPath
from typing import Any

from forge_model.dashboard import export_snapshot
from forge_model.extract import DEFAULT_CONFIG
from forge_model.schema import load_schema
from forge_model.source import parse_yaml

MAX_FILES = 20000
MAX_BYTES = 128 * 1024 * 1024


# @forge:code
# id: update_cloud_branch_model
# name: Update Cloud Branch Model
# description: Reuse unchanged blobs and annotations while replacing the current branch model.
# component: component:cloud_model_reader
# @forge:end
def update_model(
    repository: str,
    branch: str,
    revision: str,
    token: str,
    download: Callable[..., bytes],
) -> dict[str, Any]:
    """Update after caller authorization; failure preserves the last complete model."""
    directory = Path(os.environ.get("FORGE_DATA_DIR", str(Path.home() / ".forge-cloud")))
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    key = hashlib.sha256((repository.lower() + "\n" + branch).encode()).hexdigest()
    path = directory / (key + ".sqlite")
    # Schema/engine fingerprint also invalidates caches on an application upgrade.
    import forge_model

    engine = Path(forge_model.__file__).parent
    fingerprint = hashlib.sha256(
        b"".join(p.read_bytes() for p in sorted(engine.glob("*.py")))
        + json.dumps(load_schema(), sort_keys=True).encode()
        + Path(__file__).read_bytes()
    ).hexdigest()
    with sqlite3.connect(path, timeout=55) as db:
        os.chmod(path, 0o600)
        db.execute(
            "CREATE TABLE IF NOT EXISTS current "
            "(id INTEGER PRIMARY KEY, revision TEXT, engine TEXT, model TEXT, annotations TEXT)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, sha TEXT, content BLOB)"
        )
        db.execute("BEGIN IMMEDIATE")
        previous = db.execute(
            "SELECT revision,engine,model,annotations FROM current WHERE id=1"
        ).fetchone()
        if previous and previous[0] != revision:
            head = json.loads(
                download(
                    "https://api.github.com/repos/"
                    + repository
                    + "/branches/"
                    + urllib.parse.quote(branch, safe=""),
                    token,
                    2 * 1024 * 1024,
                )
            )
            revision = head["commit"]["sha"]
            if (
                not isinstance(revision, str)
                or len(revision) != 40
                or any(c not in "abcdef0123456789" for c in revision)
            ):
                raise ValueError("Invalid branch revision")
        if previous and previous[0] == revision and previous[1] == fingerprint:
            return json.loads(previous[2])
        base = "https://api.github.com/repos/" + repository

        def tree(sha: str, prefix: str = "") -> list[dict[str, Any]]:
            result = json.loads(
                download(base + "/git/trees/" + sha + "?recursive=1", token, 8 * 1024 * 1024)
            )
            if not result.get("truncated"):
                return [{**item, "path": prefix + item["path"]} for item in result["tree"]]
            # GitHub truncates recursive responses: walk complete subtrees instead.
            direct = json.loads(download(base + "/git/trees/" + sha, token, 8 * 1024 * 1024))
            if direct.get("truncated"):
                raise ValueError("Repository tree exceeds supported limits")
            output = []
            for item in direct["tree"]:
                if item["type"] == "tree":
                    output.extend(tree(item["sha"], prefix + item["path"] + "/"))
                else:
                    output.append({**item, "path": prefix + item["path"]})
                if len(output) > 200000:
                    raise ValueError("Repository exceeds supported file count")
            return output

        records = tree(revision)
        eligible = {}
        for record in records:
            name = record["path"]
            parts = PurePosixPath(name)
            if parts.is_absolute() or ".." in parts.parts or "\\" in name:
                raise ValueError("Unsafe repository path")
            if record.get("type") != "blob" or record.get("mode") not in {
                "100644",
                "100755",
            }:
                continue
            if ".git" in parts.parts or parts.parts[:2] == (".forge", "local"):
                continue
            eligible[name] = record
        fetched = {}
        fetched_bytes = 0

        def content_for(name: str) -> bytes:
            nonlocal fetched_bytes
            record = eligible[name]
            sha = record["sha"]
            if name in fetched:
                return fetched[name]
            if record.get("size", MAX_BYTES) > 2_000_000:
                raise ValueError("Model input exceeds the engine file limit")
            saved = db.execute("SELECT sha,content FROM files WHERE path=?", (name,)).fetchone()
            if saved and saved[0] == sha:
                content = saved[1]
            else:
                blob = json.loads(download(base + "/git/blobs/" + sha, token, 4 * 1024 * 1024))
                if blob.get("encoding") != "base64":
                    raise ValueError("Unsupported Git blob")
                content = base64.b64decode(blob["content"])
                actual = hashlib.sha1(
                    b"blob " + str(len(content)).encode() + b"\0" + content
                ).hexdigest()
                if actual != sha or len(content) != record.get("size"):
                    raise ValueError("Git blob integrity failure")
                db.execute("INSERT OR REPLACE INTO files VALUES (?,?,?)", (name, sha, content))
            fetched[name] = content
            fetched_bytes += len(content)
            if fetched_bytes > MAX_BYTES:
                raise ValueError("Model inputs exceed supported size")
            return content

        containers = parse_yaml(content_for(".forge/containers.yaml").decode())
        config = (
            parse_yaml(content_for(".forge/crawler.yaml").decode())
            if ".forge/crawler.yaml" in eligible
            else DEFAULT_CONFIG
        )
        roots = [
            root.rstrip("/") for item in containers["containers"] for root in item["source_roots"]
        ] + config["test_roots"]
        files = [
            record
            for name, record in eligible.items()
            if name.startswith(".forge/")
            or (
                any(name.startswith(root + "/") for root in roots)
                and not any(fnmatch.fnmatch(name, pattern) for pattern in config["ignore_patterns"])
            )
        ]
        if len(files) > MAX_FILES:
            raise ValueError("Model inputs exceed supported file count")
        cache = json.loads(previous[3]) if previous and previous[1] == fingerprint else {}
        current_paths = set()
        with tempfile.TemporaryDirectory(prefix="forge-model-") as temp:
            root = Path(temp)
            for record in files:
                name = record["path"]
                current_paths.add(name)
                content = (
                    content_for(name)
                    if name.startswith(".forge/")
                    or PurePosixPath(name).suffix in config["comment_profiles"]
                    else b""
                )
                target = root / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(content)
            snapshot = export_snapshot(root, history_limit=0, annotation_cache=cache)
            # Fetch explicitly referenced documents, including those outside source roots.
            documents_added = False
            for item in snapshot["model"].get("data_structure", []):
                name = item.get("definition", {}).get("document")
                if name and name in eligible and name not in fetched:
                    content = content_for(name)
                    target = root / name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(content)
                    current_paths.add(name)
                    documents_added = True
            if documents_added:
                snapshot = export_snapshot(root, history_limit=0, annotation_cache=cache)
            for (name,) in db.execute("SELECT path FROM files").fetchall():
                if name not in current_paths:
                    db.execute("DELETE FROM files WHERE path=?", (name,))
        snapshot["source"].update(
            repository=repository,
            branch=branch,
            revision=revision,
            history_available=False,
            tree_state="clean",
        )
        db.execute(
            "INSERT OR REPLACE INTO current VALUES (1,?,?,?,?)",
            (revision, fingerprint, json.dumps(snapshot), json.dumps(cache)),
        )
        return snapshot
