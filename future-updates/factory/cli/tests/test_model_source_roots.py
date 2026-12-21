"""Public CLI exports preserve ownership for equivalent repository-relative roots."""

import json
import subprocess
import sys
from pathlib import Path

import pytest


# @forge:test_case
# id: cli_relative_source_root_ownership
# name: Relative source root ownership
# description: Export a real on-disk project through the installed CLI for canonical,
#   dotted and repository-wide source roots, then read the persisted snapshot and
#   assert component inference and code ownership. Commit the isolated fixture and
#   read a historical trace through the real model CLI to verify the same ownership.
# symbol: test_model_export_accepts_equivalent_source_roots
# verifies:
# - criterion: criterion:model_queries
#   description: Historical traces retain component ownership for equivalent safe roots.
# @forge:end
@pytest.mark.parametrize(
    "source_roots", [["src"], ["src/"], ["./src"], ["src/."], ["."], ["src", "./src"]]
)
def test_model_export_accepts_equivalent_source_roots(
    tmp_path: Path, source_roots: list[str]
) -> None:
    """Valid path spellings must resolve to the same architectural owner."""
    authored = tmp_path / ".forge"
    authored.mkdir()
    files = {
        "settings.json": {
            "version": 1,
            "localId": "root_example",
            "model": {"id": "example", "system": "system:example"},
        },
        "system.yaml": {
            "schema_version": "1.0.0",
            "system": {
                "id": "example",
                "name": "Example",
                "purpose": "Demonstrate ownership",
                "boundary": "Local helper",
                "actors": [],
                "external_systems": [],
            },
        },
        "containers.yaml": {
            "schema_version": "1.0.0",
            "containers": [
                {
                    "id": "application",
                    "name": "Application",
                    "system": "system:example",
                    "kind": "application",
                    "responsibilities": ["Read notes"],
                    "source_roots": source_roots,
                }
            ],
            "flows": [],
        },
        "crawler.yaml": {
            "schema_version": "1.0.0",
            "test_roots": [],
            "ignore_patterns": [".forge/**"],
            "comment_profiles": {".py": ["#"]},
        },
    }
    for name, value in files.items():
        (authored / name).write_text(json.dumps(value))
    source = tmp_path / "src/notes.py"
    source.parent.mkdir()
    source.write_text(
        "# @forge:component\n# id: notes\n# name: Notes\n"
        "# description: Read local notes.\n# responsibilities: [Read notes]\n# @forge:end\n"
        "# @forge:code\n# id: read_note\n# name: Read note\n"
        "# description: Return a local note.\n# component: component:notes\n"
        "# symbol: read_note\n# @forge:end\n"
        "def read_note() -> str:\n    return 'note'\n"
    )
    output = authored / "local/snapshot.json"
    output.parent.mkdir()
    result = subprocess.run(
        [
            sys.executable,
            "-m",
            "forge_cli",
            "--project",
            str(tmp_path),
            "model",
            "export",
            "--output",
            str(output),
        ],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        timeout=30,
    )
    snapshot = json.loads(output.read_text())["snapshot"]
    assert result.returncode == 0, (result.stderr, snapshot["findings"])
    assert not [f for f in snapshot["findings"] if f["severity"] == "error"]
    assert snapshot["model"]["component"][0]["container"] == "container:application"
    assert snapshot["model"]["code"][0]["file"] == "src/notes.py"
    assert snapshot["locations"]["code:read_note"]["file"] == "src/notes.py"
    assert snapshot["model"]["container"][0]["source_roots"] == source_roots

    (authored / ".gitignore").write_text("local/\n")
    for arguments in (["init"], ["add", ".forge", "src"], ["commit", "-m", "Fixture"]):
        subprocess.run(
            [
                "git",
                "-c",
                "user.name=Forge Test",
                "-c",
                "user.email=forge-test@example.invalid",
                "-c",
                "commit.gpgsign=false",
                "-c",
                "core.hooksPath=/dev/null",
                *arguments,
            ],
            cwd=tmp_path,
            capture_output=True,
            text=True,
            check=True,
            timeout=10,
        )
    historical = authored / "local/historical.json"
    with historical.open("w") as stream:
        traced = subprocess.run(
            [
                sys.executable,
                "-m",
                "forge_model",
                "trace",
                "component:notes",
                "--root",
                str(tmp_path),
                "--revision",
                "HEAD",
            ],
            cwd=tmp_path,
            stdout=stream,
            stderr=subprocess.PIPE,
            text=True,
            timeout=30,
        )
    trace = json.loads(historical.read_text())
    assert traced.returncode == 0, (traced.stderr, trace)
    assert trace["record"]["container"] == "container:application"
    assert any(row["ref"] == "code:read_note" for row in trace["paths"]["downstream"])


# @forge:test_case
# id: normalized_source_root_conflicts
# symbol: test_equivalent_roots_cannot_hide_conflicting_owners
# name: Normalized source root conflicts
# description: Give two containers equivalent or overlapping roots, then crawl a real
#   source file and require an explicit ambiguous-root finding after normalization.
# verifies: []
# @forge:end
@pytest.mark.parametrize("roots", [("src", "./src"), (".", "src")])
def test_equivalent_roots_cannot_hide_conflicting_owners(
    root: Path, roots: tuple[str, str]
) -> None:
    from forge_model import crawl

    (root / "src").mkdir()
    (root / "src/example.py").write_text('print("customer source")\n')
    (root / ".forge/containers.yaml").write_text(
        json.dumps(
            {
                "schema_version": "1.0.0",
                "containers": [
                    {
                        "id": f"owner_{index}",
                        "name": f"Owner {index}",
                        "system": "system:project",
                        "kind": "application",
                        "responsibilities": [],
                        "source_roots": [path],
                    }
                    for index, path in enumerate(roots)
                ],
                "flows": [],
            }
        )
    )
    assert any(f.code == "ambiguous_roots" for f in crawl(root).findings)
