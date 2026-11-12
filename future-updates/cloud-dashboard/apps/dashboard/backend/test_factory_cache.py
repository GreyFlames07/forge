"""Independent cache atomicity and source-document regression checks."""

import json
import sqlite3
from pathlib import Path

import pytest
from test_model import ROOT, git_response, model


def fixture_files() -> dict[str, bytes]:
    """Read the generic authored model, without importing customer code."""
    root = ROOT / "examples/team_notes"
    return {
        p.relative_to(root).as_posix(): p.read_bytes()
        for p in root.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts
    }


# @forge:test_case
# id: independent_factory_cache_regressions
# name: Independent Factory Cache Regressions
# description: Run the real model exporter with substituted GitHub blobs to verify
#   referenced document contents and transaction rollback after corrupt refresh input.
# verifies: []
# @forge:end
def test_referenced_json_inside_source_root_has_real_content(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Fetch referenced JSON even when source enumeration made an empty placeholder."""
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))
    files = fixture_files()
    text = files["src/notes.py"].decode()
    start = text.index("# definition:\n")
    end = text.index("# @forge:end", start)
    files["src/notes.py"] = (
        text[:start] + "# definition:\n#   document: src/note.schema.json\n" + text[end:]
    ).encode()
    document = json.dumps({"type": "object", "properties": {"id": {"type": "integer"}}})
    files["src/note.schema.json"] = document.encode()
    monkeypatch.setattr(
        model,
        "download",
        lambda url, token="", limit=0: git_response(files, url, "a" * 40),
    )
    snapshot = model.load_model("example/notes", "main", "fixture-token")
    assert snapshot["sources"]["src/note.schema.json"] == document
    assert snapshot["structure_previews"]["data_structure:note_record"]["fields"]


def test_failed_refresh_preserves_entire_last_complete_cache(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A new corrupt blob rolls back file changes and the published model together."""
    monkeypatch.setenv("FORGE_DATA_DIR", str(tmp_path))
    files = fixture_files()
    revision = "a" * 40
    corrupt = False

    def download(url: str, token: str = "", limit: int = 0) -> bytes:
        if corrupt and "/git/blobs/" in url:
            return json.dumps({"encoding": "base64", "content": "YmFk"}).encode()
        return git_response(files, url, revision)

    monkeypatch.setattr(model, "download", download)
    first = model.load_model("example/notes", "main", "fixture-token")
    database = next(tmp_path.glob("*.sqlite"))
    with sqlite3.connect(database) as db:
        original_files = db.execute("SELECT * FROM files ORDER BY path").fetchall()
    revision = "b" * 40
    files["src/notes.py"] += b"\n# Changed source\n"
    corrupt = True
    with pytest.raises(ValueError, match="integrity"):
        model.load_model("example/notes", "main", "fixture-token")
    with sqlite3.connect(database) as db:
        current = db.execute("SELECT revision,model FROM current").fetchone()
        assert current[0] == "a" * 40
        assert json.loads(current[1]) == first
        assert db.execute("SELECT * FROM files ORDER BY path").fetchall() == original_files
