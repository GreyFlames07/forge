"""Explicit authored metadata maintenance with preview and stale-input protection."""

import difflib
import re
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import yaml

from .engine import crawl
from .queries import records
from .source import ModelInputError, Repository, parse_yaml

NAMESPACE = "org.forge.maintenance"


def find_record(payload: dict[str, Any], ref: str, source_kind: str) -> dict[str, Any]:
    """Select a typed nested item; identical IDs of other kinds cannot be confused."""
    kind, identity = ref.split(":", 1)
    if "/step:" in ref:
        kind, identity = "step", ref.split("/step:", 1)[1]
    candidates: list[tuple[str, dict[str, Any]]] = []

    def visit(record: dict[str, Any], current: str) -> None:
        candidates.append((current, record))
        fields = {
            "system": {"actors": "actor", "external_systems": "external_system"},
            "specification": {"requirements": "requirement"},
            "requirement": {"acceptance_criteria": "criterion"},
            "flow": {"steps": "step"},
        }
        for field, child_kind in fields.get(current, {}).items():
            for child in record.get(field, []):
                if isinstance(child, dict):
                    visit(child, child_kind)

    if source_kind == "envelope":
        for field, current in {
            "system": "system",
            "containers": "container",
            "flows": "flow",
            "entities": "entity",
            "decisions": "decision",
        }.items():
            values = payload.get(field, [])
            for value in [values] if isinstance(values, dict) else values:
                if (
                    kind == "step"
                    and current == "flow"
                    and value["id"] != ref.split(":", 1)[1].split("/")[0]
                ):
                    continue
                visit(value, current)
    else:
        visit(payload, source_kind)
    matches = [
        record for current, record in candidates if current == kind and record.get("id") == identity
    ]
    if len(matches) != 1:
        raise ModelInputError("Authored item is missing or ambiguous; edit its source explicitly")
    return matches[0]


# @forge:code
# id: maintain_model
# name: Maintain Model
# description: Record update/review metadata with rationale and source identity.
# component: component:model_engine
# symbol: maintain
# verification:
#   required: []
# @forge:end
def maintain(
    root: Path,
    ref: str,
    action: str,
    reason: str,
    actor: str,
    write: bool = False,
    expected_digest: str | None = None,
) -> dict[str, Any]:
    """Record an update, review, or justified no-change review on one authored item.

    Reviews require a clean committed baseline. Writes require the input digest
    returned by the preview so a later edit cannot silently invalidate the action.
    """
    if action not in {"update", "review", "no_change"} or not reason.strip() or not actor.strip():
        raise ModelInputError("Provide update/review/no_change, a reason and an actor")
    result = crawl(root)
    if any(f.severity == "error" for f in result.findings):
        raise ModelInputError("Fix model errors before recording maintenance")
    live = records(result)
    if ref not in live:
        raise ModelInputError("Maintenance requires a live item")
    if action != "update" and result.source["tree_state"] != "clean":
        raise ModelInputError("Commit the intended changes before reviewing their exact revision")
    if write and expected_digest != result.source["input_digest"]:
        raise ModelInputError(
            "Input changed or digest missing; preview and supply --expected-digest"
        )
    repository = Repository(root)
    location = result.locations[ref]
    path = repository.safe_path(location["file"])
    original = repository.read(location["file"])
    prefix, suffix, comment = "", "", ""
    if path.suffix == ".md":
        front, suffix = original[4:].split("\n---\n", 1)
        payload = parse_yaml(front)
        source_kind = next(
            (
                kind
                for folder, kind in [
                    ("specifications", "specification"),
                    ("requirements", "requirement"),
                    ("decisions", "decision"),
                ]
                if f"/{folder}/" in location["file"]
            ),
            "document",
        )
        prefix = "---\n"
        suffix = "---\n" + suffix
    elif path.suffix in {".yaml", ".yml"}:
        payload = parse_yaml(original)
        source_kind = "envelope"
        for kind in ("container", "flow", "entity"):
            if kind in payload:
                source_kind = kind
                break
        if source_kind != "envelope":
            payload = payload[source_kind]
            prefix = "schema_version: 1.0.0\n" + source_kind + ":\n"
    else:
        lines = original.splitlines(keepends=True)
        start = location["line"] - 1
        marker = re.match(r"^(\s*(?:#|//)\s*)@forge:(\w+)", lines[start])
        if not marker:
            raise ModelInputError("Unsupported annotation comment profile for maintenance")
        comment, source_kind = marker.groups()
        end = next(i for i in range(start + 1, len(lines)) if "@forge:end" in lines[i])
        payload = parse_yaml("".join(line[len(comment) :] for line in lines[start + 1 : end]))
        prefix, suffix = "".join(lines[: start + 1]), "".join(lines[end:])
    record = find_record(payload, ref, source_kind)
    now = datetime.now(timezone.utc).isoformat()
    if action == "update":
        record["updated_at"] = now
    else:
        record["reviewed_at"] = now
        record["reviewed_revision"] = result.source["revision"]
    extensions = record.setdefault("extensions", {})
    existing = extensions.get(NAMESPACE)
    if existing and existing.get("schema_version") != "1.0.0":
        raise ModelInputError("Unsupported maintenance extension version; refusing to overwrite")
    extensions[NAMESPACE] = {
        "schema_version": "1.0.0",
        "action": action,
        "reason": reason,
        "actor": actor,
        "recorded_at": now,
        "revision": result.source["revision"],
        "input_digest": result.source["input_digest"],
    }
    body = yaml.safe_dump(payload, sort_keys=False, allow_unicode=True)
    if path.suffix in {".yaml", ".yml"} and source_kind != "envelope":
        body = "".join("  " + line for line in body.splitlines(keepends=True))
    if comment:
        body = "".join(comment + line for line in body.splitlines(keepends=True))
    replacement = prefix + body + suffix
    diff = "".join(
        difflib.unified_diff(
            original.splitlines(keepends=True),
            replacement.splitlines(keepends=True),
            fromfile=location["file"],
            tofile=location["file"],
        )
    )
    if write:
        # Recheck the complete inspected input set immediately before replacing the file.
        if crawl(root).source["input_digest"] != expected_digest or path.read_text() != original:
            raise ModelInputError("Repository changed during maintenance; preview again")
        mode = path.stat().st_mode
        with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(replacement)
        try:
            temporary.chmod(mode)
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)
    return {
        "ref": ref,
        "action": action,
        "written": write,
        "diff": diff,
        "expected_digest": result.source["input_digest"],
        "source": result.source,
        "note": "Commit written review metadata; a dirty tree remains subject to review.",
    }
