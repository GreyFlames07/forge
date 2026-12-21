"""Model-only project initialization and conflict-aware skill installation."""

import hashlib
import importlib.resources
import json
import shutil
import uuid
from pathlib import Path
from typing import Any

import yaml
from forge_model import crawl
from forge_model.project_settings import project_record
from forge_model.source import Repository

from .common import CliError, now, read_object, safe, write_private

AGENTS = {"codex": ".agents/skills", "claude": ".claude/skills"}
RETIRED_SKILLS = {
    "forge-business",
    "forge-security",
    "forge-test",
    "forge-build",
    "forge-migrate",
    "forge-devops",
    "forge-operations",
    "forge-ticket",
}
# @forge:component
# id: cli_project
# name: Model project lifecycle
# description: Initialize model files and preserve customer-owned content and managed
#   skill edits.
# container: container:workbench_cli
# responsibilities:
# - Initialize model descriptors without replacing customer-owned files.
# - Install canonical model skills with edit-conflict detection.
# - Report local model validity and freshness without inspecting runtime jobs.
# verification:
#   required: []
# @forge:end


def resources() -> Path:
    """Locate generated package resources or canonical sources in an editable checkout."""
    packaged = Path(str(importlib.resources.files("forge_cli"))) / "resources"
    return packaged


def skill_source() -> Path:
    """Use canonical skills during development and generated copies in distributions."""
    checkout = Path(__file__).resolve().parents[4]
    return (
        checkout / "skills" if (checkout / "skills/README.md").is_file() else resources() / "skills"
    )


def update_skills(root: Path, agents: list[str] | None, dry_run: bool) -> dict[str, Any]:
    """Update only unmodified managed files, reporting every conflict."""
    manifest_path = safe(root, ".forge/local/managed-skills.json")
    prior = read_object(manifest_path) if manifest_path.exists() else {"files": {}, "agents": []}
    selected = agents or prior.get("agents") or ["codex"]
    unknown = set(selected) - AGENTS.keys()
    if unknown:
        raise CliError(f"Unsupported agents: {', '.join(sorted(unknown))}")
    source = skill_source()
    if not source.exists() or not list(source.glob("*/SKILL.md")):
        raise CliError("This installation does not contain canonical skills")
    changes = []
    conflicts = []
    files = dict(prior.get("files", {}))
    removed = []
    for relative, expected in sorted(files.copy().items()):
        parts = Path(relative).parts
        if (
            len(parts) < 4
            or "/".join(parts[:2]) not in {AGENTS[agent] for agent in selected}
            or parts[2] not in RETIRED_SKILLS
        ):
            continue
        destination = safe(root, relative)
        if destination.exists():
            if hashlib.sha256(destination.read_bytes()).hexdigest() != expected:
                conflicts.append(relative)
                continue
            removed.append(relative)
            if not dry_run:
                destination.unlink()
        if not dry_run:
            del files[relative]
    for agent in selected:
        for folder in sorted(source.iterdir()):
            if not (folder / "SKILL.md").is_file():
                continue
            for item in sorted(folder.rglob("*")):
                # pip compiles Python examples/helpers inside installed resources.
                # These interpreter caches are not canonical agent guidance.
                if (
                    not item.is_file()
                    or "__pycache__" in item.relative_to(folder).parts
                    or item.suffix in {".pyc", ".pyo"}
                ):
                    continue
                relative = f"{AGENTS[agent]}/{folder.name}/{item.relative_to(folder)}"
                destination = safe(root, relative)
                content = item.read_bytes()
                expected = hashlib.sha256(content).hexdigest()
                actual = (
                    hashlib.sha256(destination.read_bytes()).hexdigest()
                    if destination.exists()
                    else None
                )
                if actual == expected:
                    files[relative] = expected
                    continue
                if actual is not None and actual != files.get(relative):
                    conflicts.append(relative)
                    continue
                changes.append(relative)
                if not dry_run:
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    destination.write_bytes(content)
                    files[relative] = expected
    if not dry_run:
        write_private(
            manifest_path,
            {"files": files, "agents": sorted(set(selected) | set(prior.get("agents", [])))},
        )
    return {"changed": changes, "removed": removed, "conflicts": conflicts, "dry_run": dry_run}


def diagnostics(root: Path, output: Path) -> dict[str, Any]:
    """Export only allowlisted support metadata, excluding source/config/log contents."""
    import platform

    from . import __version__

    report = {
        "version": __version__,
        "python": platform.python_version(),
        "platform": platform.system(),
        "observed_at": now(),
        "binaries": {name: bool(shutil.which(name)) for name in ("git", "bash")},
    }
    with output.open("x") as stream:
        json.dump(report, stream, indent=2)
    output.chmod(0o600)
    return {"output": str(output), "includes_source": False, "includes_logs": False}


# @forge:code
# id: initialize_cli_project
# name: Initialize model project
# description: Create missing architecture records and model-focused guidance without
#   execution files or overwriting customer content.
# component: component:cli_project
# symbol: initialize
# verification:
#   required: []
# @forge:end
def initialize(
    root: Path, agents: list[str] | None = None, dry_run: bool = False
) -> dict[str, Any]:
    """Initialize model files and skills without scheduling or configuring execution."""
    if (root / "forge/system.yaml").exists():
        raise CliError("Legacy forge/ detected; use model migration before initialization")
    settings = safe(root, ".forge/settings.json")
    legacy = safe(root, ".forge/project.yaml")
    planned: list[str] = []
    if not settings.exists():
        identity = (
            read_object(legacy)
            if legacy.exists()
            else {
                "id": "project",
                "system": "system:project",
                "repository_id": "repo_" + uuid.uuid4().hex,
            }
        )
        planned.append(".forge/settings.json")
        if not dry_run:
            write_private(
                settings,
                {
                    "version": 1,
                    "localId": identity["repository_id"],
                    "model": {
                        key: value
                        for key, value in identity.items()
                        if key not in {"schema_version", "repository_id"}
                    },
                },
            )
    descriptor = project_record(Repository(root)) if settings.exists() else identity
    system_id = str(descriptor["system"]).removeprefix("system:")
    records = {
        "system.yaml": {
            "schema_version": "1.0.0",
            "system": {
                "id": system_id,
                "name": root.name,
                "purpose": "To be established through architecture and requirements.",
                "boundary": "To be established through architecture and requirements.",
                "actors": [],
                "external_systems": [],
                "verification_policy": {
                    "schema_version": "1.0.0",
                    "types": {},
                    "environments": {},
                },
            },
        },
    }
    for name, value in records.items():
        target = safe(root, f".forge/{name}")
        if target.exists():
            continue
        planned.append(f".forge/{name}")
        if not dry_run:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(yaml.safe_dump(value, sort_keys=False))
    if not dry_run:
        for name in (
            "containers",
            "flows",
            "entities",
            "decisions",
            "requirements",
            "specifications",
            "knowledge",
        ):
            safe(root, ".forge/" + name).mkdir(parents=True, exist_ok=True)
    return {
        "project": str(root),
        "created": planned,
        "skills": update_skills(root, agents, dry_run),
        "dry_run": dry_run,
    }


def status(root: Path, verification_strict: bool = False) -> dict[str, Any]:
    """Describe the model without touching jobs, operation configuration or credentials."""
    result = crawl(root, verification_strict=verification_strict)
    return {
        "project": result.model.get("project"),
        "model": {
            "source": result.source,
            "freshness": result.freshness,
            "errors": sum(f.severity == "error" for f in result.findings),
            "warnings": sum(f.severity == "warning" for f in result.findings),
            "findings": result.to_dict()["findings"],
        },
        "observed_at": now(),
    }


def doctor(root: Path, verification_strict: bool = False) -> dict[str, Any]:
    """Check local model prerequisites; no providers or runtime services are contacted."""
    observed = status(root, verification_strict)
    checks = [
        {"check": "git", "ok": shutil.which("git") is not None},
        {"check": "model", "ok": observed["model"]["errors"] == 0},
    ]
    return {"ok": all(item["ok"] for item in checks), "checks": checks, "model": observed["model"]}
