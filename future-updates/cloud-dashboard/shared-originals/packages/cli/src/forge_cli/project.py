"""Safe project initialization, managed skills and diagnostic checks."""

import hashlib
import importlib.resources
import json
import os
import shutil
from pathlib import Path
from typing import Any

import yaml
from forge_model.engine import crawl

from .common import CliError, config, now, read_object, safe, write_private
from .discovery import discover

AGENTS = {"codex": ".agents/skills", "claude": ".claude/skills"}

# @forge:component
# id: cli_project
# name: CLI Project Lifecycle
# description: Initialize projects, manage bundled skills and diagnose project readiness.
# container: container:workbench_cli
# responsibilities:
# - Preserve existing files and report managed-skill conflicts.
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
    for agent in selected:
        for folder in sorted(source.iterdir()):
            if not (folder / "SKILL.md").is_file():
                continue
            for item in sorted(folder.rglob("*")):
                if not item.is_file():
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
    return {"changed": changes, "conflicts": conflicts, "dry_run": dry_run}


# @forge:code
# id: initialize_cli_project
# name: Initialize CLI Project
# description: Create only missing model and execution files and install managed agent skills.
# component: component:cli_project
# symbol: initialize
# @forge:end
def initialize(
    root: Path, agents: list[str] | None, dashboard: str | None, dry_run: bool
) -> dict[str, Any]:
    """Serialize descriptor migration and preserve concurrent project bindings."""
    import fcntl

    if (root / "forge/system.yaml").exists():
        raise CliError("Legacy forge/ detected; use the migration skill before initializing V4")
    if dry_run:
        return _initialize(root, agents, dashboard, dry_run)
    lock_path = safe(root, ".forge/local/project-binding.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        return _initialize(root, agents, dashboard, dry_run)


def _initialize(
    root: Path, agents: list[str] | None, dashboard: str | None, dry_run: bool
) -> dict[str, Any]:
    """Initialize a valid minimal model without replacing customer-owned files."""
    if (root / "forge/system.yaml").exists():
        raise CliError("Legacy forge/ detected; use the migration skill before initializing V4")
    if dashboard:
        from .services import validate_url

        validate_url(dashboard)
    import uuid

    settings_path = safe(root, ".forge/settings.json")
    legacy_path = safe(root, ".forge/project.yaml")
    settings_planned = not settings_path.exists()
    if not settings_path.exists():
        legacy = (
            read_object(legacy_path)
            if legacy_path.exists()
            else {
                "schema_version": "1.0.0",
                "id": "project",
                "repository_id": "repo_" + uuid.uuid4().hex,
                "system": "system:project",
            }
        )
        settings = {
            "version": 1,
            "localId": legacy["repository_id"],
            "model": {
                k: v for k, v in legacy.items() if k not in {"schema_version", "repository_id"}
            },
        }
        if not dry_run:
            write_private(settings_path, settings)
            legacy_path.unlink(missing_ok=True)
    elif legacy_path.exists():
        from forge_model.project_settings import project_record
        from forge_model.source import Repository

        project_record(
            Repository(root)
        )  # Reject contradictory identities before deleting anything.
        if not dry_run:
            legacy_path.unlink()
    records = {
        "system.yaml": {
            "schema_version": "1.0.0",
            "system": {
                "id": "project",
                "name": root.name,
                "purpose": "To be established with the operator.",
                "boundary": "To be established with the operator.",
                "actors": [],
                "external_systems": [],
            },
        },
        "containers.yaml": {"schema_version": "1.0.0", "containers": [], "flows": []},
        "entities.yaml": {"schema_version": "1.0.0", "entities": []},
        "decisions.yaml": {"schema_version": "1.0.0", "decisions": []},
        "operations.yaml": {
            "schema_version": "1.0.0",
            "operations": {},
            "dashboard": {"url": dashboard} if dashboard else {},
        },
    }
    observer = safe(root, ".forge/scripts/observe/dev.sh")
    observer_group = safe(root, ".forge/scripts/observe")
    install_observer = (
        not observer.exists()
        and not observer_group.exists()
        and not safe(root, ".forge/scripts/observe.sh").exists()
    )
    planned = ([".forge/settings.json"] if settings_planned else []) + [
        f".forge/{name}" for name in records if not safe(root, f".forge/{name}").exists()
    ]
    if not safe(root, ".forge/tickets").exists():
        planned.append(".forge/tickets/")
    if install_observer:
        planned.append(".forge/scripts/observe/dev.sh")
    if not dry_run:
        if install_observer:
            checkout = (
                Path(__file__).resolve().parents[4] / "packages/cli/templates/project/observe.sh"
            )
            template = (
                checkout if checkout.is_file() else resources() / "templates/project/observe.sh"
            )
            observer.parent.mkdir(parents=True, exist_ok=True)
            with observer.open("x") as stream:
                stream.write(template.read_text())
            observer.chmod(0o755)
        for name, record in records.items():
            path = safe(root, f".forge/{name}")
            path.parent.mkdir(parents=True, exist_ok=True)
            if not path.exists():
                with path.open("x") as stream:
                    yaml.safe_dump(record, stream, sort_keys=False)
        if install_observer:
            cfg = config(root)
            cfg.setdefault("operations", {}).setdefault(
                "observe/dev", {"environment": "dev", "timeout": "60s"}
            )
            safe(root, ".forge/operations.yaml").write_text(yaml.safe_dump(cfg, sort_keys=False))
        if dashboard:
            cfg = config(root)
            existing = cfg.get("dashboard", {}).get("url")
            if existing and existing != dashboard:
                raise CliError(
                    "Project already has another dashboard; edit operations.yaml explicitly"
                )
            cfg.setdefault("dashboard", {})["url"] = dashboard
            safe(root, ".forge/operations.yaml").write_text(yaml.safe_dump(cfg, sort_keys=False))
        for folder in ("scripts/test", "scripts/deploy", "knowledge", "specifications", "tickets"):
            safe(root, f".forge/{folder}").mkdir(parents=True, exist_ok=True)
        ignore = safe(root, ".forge/.gitignore")
        previous = ignore.read_text() if ignore.exists() else ""
        if "local/" not in previous.splitlines():
            ignore.write_text(
                previous + ("\n" if previous and not previous.endswith("\n") else "") + "local/\n"
            )
    skills = update_skills(root, agents, dry_run)
    return {"created": planned, "skills": skills, "dry_run": dry_run}


def doctor(root: Path, remote: bool = False) -> dict[str, Any]:
    """Check configuration and prerequisites without executing project operation scripts."""
    checks: list[dict[str, Any]] = []
    for name in ("git", "bash"):
        checks.append({"check": name, "ok": bool(shutil.which(name))})
    try:
        cfg = config(root)
        scripts = discover(root)
        for name, path in scripts.items():
            if path.endswith("/"):
                discover(root, name)
        checks.append({"check": "scripts", "ok": True})
        for key, settings in cfg.get("operations", {}).items():
            for binary in settings.get("requires", []):
                checks.append({"check": f"{key}: {binary}", "ok": bool(shutil.which(binary))})
        if remote:
            from .services import request

            url = cfg.get("dashboard", {}).get("url")
            if not url:
                raise CliError("No hosted dashboard configured")
            result = request(
                url.rstrip("/") + "/api/health", token=os.environ.get("FORGE_DASHBOARD_TOKEN")
            )
            checks.append({"check": "hosted dashboard", "ok": result.get("status") == "ok"})
    except (ValueError, OSError) as exc:
        checks.append({"check": "configuration", "ok": False, "detail": str(exc)})
    model_result = crawl(root)
    errors = [f.message for f in model_result.findings if f.severity == "error"]
    checks.append({"check": "model", "ok": not errors, "findings": errors})
    managed = safe(root, ".forge/local/managed-skills.json")
    checks.append({"check": "managed skills", "ok": managed.exists()})
    return {"ok": all(c["ok"] is not False for c in checks), "checks": checks, "observed_at": now()}


def status(root: Path) -> dict[str, Any]:
    """Show known local state without presenting cached observations as live health."""
    from .store import Store

    result = crawl(root)
    return {
        "project": result.model.get("project"),
        "dashboard": config(root).get("dashboard", {}),
        "model": {
            "source": result.source,
            "freshness": result.freshness,
            "errors": sum(f.severity == "error" for f in result.findings),
        },
        "runs": [
            {
                k: r.get(k)
                for k in (
                    "id",
                    "operation",
                    "selector",
                    "state",
                    "environment",
                    "updated_at",
                )
            }
            for r in Store(root).list()[:10]
        ],
        "observed_at": now(),
    }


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
