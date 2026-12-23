"""Preview and migrate authored storage without changing the canonical model or customer source."""

import json
import tempfile
from pathlib import Path
from typing import Any

import yaml

from .authored import markdown
from .engine import crawl
from .extract import extract
from .source import ModelInputError, Repository, parse_yaml


class OverlayRepository(Repository):
    """Validate planned authoring files without writing or copying the customer repository."""

    def __init__(self, root: Path, changes: dict[str, str | None]) -> None:
        super().__init__(root)
        self.changes = changes

    def exists(self, path: str) -> bool:
        self.safe_path(path)
        return self.changes[path] is not None if path in self.changes else super().exists(path)

    def read(self, path: str) -> str:
        self.safe_path(path)
        if path not in self.changes:
            return super().read(path)
        text = self.changes[path]
        if text is None:
            raise ModelInputError("Planned source removed: " + path)
        return text

    def paths(self, directory: str, ignore_patterns: list[str] | None = None) -> list[str]:
        found = set(super().paths(directory, ignore_patterns))
        found.update(
            p
            for p, value in self.changes.items()
            if p.startswith(directory + "/") and value is not None
        )
        return sorted(p for p in found if self.changes.get(p, "") is not None)


def document(front: dict[str, Any], body: str) -> str:
    """Serialize frontmatter without altering the authoritative Markdown body."""
    return "---\n" + yaml.safe_dump(front, sort_keys=False, allow_unicode=True) + "---\n" + body


# @forge:code
# id: migrate_authored_layout
# name: Migrate authored model layout
# description: Preview a lossless split-file migration, verify its input digest and
#   keep exact original files in a local backup before applying with rollback on failure.
# component: component:model_engine
# symbol: migrate_layout
# verification:
#   required: []
# @forge:end
def migrate_layout(
    root: Path,
    write: bool = False,
    expected_digest: str | None = None,
) -> dict[str, Any]:
    """Move legacy records into individual files after validating a read-only overlay."""
    root = root.resolve()
    repository = Repository(root)
    before = crawl(root)
    if any(f.severity == "error" for f in before.findings):
        raise ModelInputError("Fix model errors before migrating its layout")
    digest = before.source["input_digest"]
    if write and expected_digest != digest:
        raise ModelInputError("Input changed or digest missing; preview the layout migration again")
    changes: dict[str, str | None] = {}

    def create(path: str, text: str) -> None:
        repository.safe_path(path)
        if path in changes or repository.exists(path):
            raise ModelInputError("Migration destination already exists: " + path)
        changes[path] = text

    for plural, kinds in [
        ("containers", ["container", "flow"]),
        ("entities", ["entity"]),
        ("decisions", ["decision"]),
    ]:
        path = f".forge/{plural}.yaml"
        if not repository.exists(path):
            continue
        envelope = parse_yaml(repository.read(path))
        for kind in kinds:
            for item in envelope[{"entity": "entities"}.get(kind, kind + "s")]:
                record = dict(item)
                folder = {"entity": "entities"}.get(kind, kind + "s")
                if kind == "decision":
                    body = record.pop("description")
                    text = document(record, body)
                    suffix = ".md"
                else:
                    text = yaml.safe_dump(
                        {"schema_version": "1.0.0", kind: record},
                        sort_keys=False,
                        allow_unicode=True,
                    )
                    suffix = ".yaml"
                create(f".forge/{folder}/{record['id']}{suffix}", text)
        changes[path] = None
    for path in repository.paths(".forge/specifications"):
        if not path.endswith(".md") or path not in {v["file"] for v in before.locations.values()}:
            continue
        front, body = markdown(repository.read(path))
        references = []
        modified = False
        for item in front["requirements"]:
            if isinstance(item, str):
                references.append(item)
                continue
            requirement = dict(item)
            rationale = requirement.pop("rationale", "")
            create(f".forge/requirements/{requirement['id']}.md", document(requirement, rationale))
            references.append("requirement:" + requirement["id"])
            modified = True
        if modified:
            front["requirements"] = references
            changes[path] = document(front, body)
    proposed = extract(OverlayRepository(root, changes))
    if any(f.severity == "error" for f in proposed.findings) or proposed.model != before.model:
        raise ModelInputError("Migration would change model meaning or produce invalid sources")
    report: dict[str, Any] = {
        "layout": "individual-files-v1",
        "written": False,
        "expected_digest": digest,
        "changes": [
            {"path": p, "action": "remove" if text is None else "write"}
            for p, text in sorted(changes.items())
        ],
        "preserves": "Canonical records, stable IDs, relationships and document bodies",
    }
    if not write or not changes:
        return report
    if crawl(root).source["input_digest"] != digest:
        raise ModelInputError("Repository changed during migration; preview again")
    originals = {p: repository.read(p) if repository.exists(p) else None for p in changes}
    original_bytes = {
        p: repository.safe_path(p).read_bytes() for p, text in originals.items() if text is not None
    }
    modes = {
        p: repository.safe_path(p).stat().st_mode
        for p, text in originals.items()
        if text is not None
    }
    backup = ".forge/local/layout-migrations/" + digest
    backup_root = repository.safe_path(backup)
    backup_root.mkdir(parents=True, exist_ok=False, mode=0o700)
    for path, original in originals.items():
        if original is not None:
            target = repository.safe_path(backup + "/" + path.removeprefix(".forge/"))
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(original_bytes[path])
            target.chmod(modes[path])
    (backup_root / "plan.json").write_text(json.dumps(report, indent=2) + "\n")

    def replace(path: str, text: str | bytes | None) -> None:
        target = repository.safe_path(path)
        if text is None:
            target.unlink(missing_ok=True)
            return
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="wb", dir=target.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(text.encode("utf-8") if isinstance(text, str) else text)
        try:
            temporary.chmod(modes.get(path, 0o644))
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)

    touched = []
    try:
        # Write destinations first; remove the old aggregate only after all writes complete.
        for path in sorted(changes, key=lambda p: changes[p] is None):
            if repository.exists(path) != (originals[path] is not None):
                raise ModelInputError("Migration destination changed: " + path)
            if originals[path] is not None and repository.read(path) != originals[path]:
                raise ModelInputError("Migration source changed: " + path)
            replace(path, changes[path])
            touched.append(path)
        after = crawl(root)
        if after.model != before.model or any(f.severity == "error" for f in after.findings):
            raise ModelInputError("Migrated model failed validation; originals restored")
    except BaseException:
        for path in reversed(touched):
            replace(path, original_bytes.get(path))
        raise
    report.update(written=True, backup=backup)
    return report
