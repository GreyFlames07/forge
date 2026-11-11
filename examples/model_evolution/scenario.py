"""Run model evolution in an isolated Git repository; never modify this example."""

import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import yaml

from forge_model import compare, crawl, reviews, trace
from forge_model.maintenance import maintain


def git(root: Path, *args: str) -> str:
    """Run a checked command only in the temporary example repository."""
    return subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True,
                          text=True).stdout.strip()


def commit(root: Path, message: str) -> str:
    """Save one scenario stage using the example's local identity."""
    git(root, "add", ".")
    git(root, "commit", "-m", message)
    return git(root, "rev-parse", "HEAD")


def run() -> dict:
    """Exercise partial coverage, changes, deletion, supersession and explicit review."""
    with tempfile.TemporaryDirectory(prefix="forge-evolution-") as directory:
        root = Path(directory)
        shutil.copytree(Path(__file__).parent, root, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", "local"))
        git(root, "init")
        git(root, "config", "user.name", "Example reviewer")
        git(root, "config", "user.email", "example@example.invalid")
        first = commit(root, "Baseline")
        before = crawl(root)
        spec = root / ".forge/specifications/note_access.md"
        spec.write_text(spec.read_text().replace(
            "A member cannot read another organization's notes.",
            "A member cannot read another organization's notes; denied reads reveal no contents."
        ))
        source = root / "src/evolution_notes.py"
        source.write_text(source.read_text().replace("# id: fetch_note\n", "# id: fetch_owned_note\n"))
        decisions = root / ".forge/decisions.yaml"
        data = yaml.safe_load(decisions.read_text())
        data["decisions"].append({"id": "new_read_strategy", "from": "requirement:tenant_isolation",
                                  "to": "code:fetch_owned_note", "description": "Keep scoped SQL after clarifying denial.",
                                  "supersedes": ["decision:scope_note_reads"]})
        decisions.write_text(yaml.safe_dump(data, sort_keys=False))
        knowledge = root / ".forge/knowledge/isolation.md"
        knowledge.write_text(knowledge.read_text().replace("decision:scope_note_reads", "decision:new_read_strategy"))
        commit(root, "Clarify requirement and replace implementation identity")
        after = crawl(root)
        assert not [f for f in after.findings if f.severity == "error"]
        delta = compare(before, after)
        assert any(row["change"] == "removed" for row in delta["changes"])
        assert any(row["change"] == "added" for row in delta["changes"])
        assert any(row["revision"] == first for row in after.history)
        pending = reviews(after, delta)
        preview = maintain(root, "code:fetch_owned_note", "no_change",
                           "Existing scoped SQL denies unknown or foreign notes without contents.",
                           "Example reviewer")
        maintain(root, "code:fetch_owned_note", "no_change",
                 "Existing scoped SQL denies unknown or foreign notes without contents.",
                 "Example reviewer", True, preview["expected_digest"])
        commit(root, "Record explicit review")
        final = crawl(root)
        assert final.freshness["code:fetch_owned_note"] == "reviewed"
        return {"containers": len(final.model["container"]),
                "partial_coverage_visible": any(f.code == "coverage" for f in final.findings),
                "changes": [{"ref": r["ref"], "change": r["change"]} for r in delta["changes"]],
                "history_resolved": bool(after.history), "review_queue_before": pending["unresolved"],
                "reviewed": final.freshness["code:fetch_owned_note"],
                "trace": trace(final, "code:fetch_owned_note", "upstream")["paths"]}


if __name__ == "__main__":
    print(json.dumps(run(), indent=2, sort_keys=True))
