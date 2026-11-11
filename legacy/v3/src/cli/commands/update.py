from __future__ import annotations

import hashlib
import json
import os
import shutil
from argparse import Namespace
from dataclasses import dataclass
from importlib.resources import as_file, files
from pathlib import Path

from cli.commands.base import add_project_dir_arg

MANIFEST_NAME = ".forge-skill-manifest.json"
SKILL_SURFACES = (".claude/skills", ".codex/skills", ".agents/skills", ".copilot/skills")


@dataclass(frozen=True)
class UpdateResult:
    """One file-level skill update decision."""

    action: str
    path: Path


def register_update(subparsers) -> None:
    """Register the skills-only update surface."""
    parser = subparsers.add_parser("update", help="Update Forge-managed project skills")
    parser.add_argument("target", choices=["skills"], help="Managed content to update")
    add_project_dir_arg(parser)
    parser.add_argument("--dry-run", action="store_true", help="Report changes without writing files")
    parser.add_argument("--force", action="store_true", help="Replace locally modified managed skill files")
    parser.set_defaults(func=run)


def run(args: Namespace) -> int:
    """Update project-local skills without touching any other project files."""
    root = Path(args.project_dir).resolve() if args.project_dir else Path.cwd()
    results = update_skills(root, dry_run=args.dry_run, force=args.force)
    for result in results:
        print(f"{result.action}: {result.path.as_posix()}")
    return 0


def update_skills(root: Path, *, dry_run: bool, force: bool) -> list[UpdateResult]:
    """Synchronize every packaged skill using a three-way content manifest."""
    skills_root = root / "forge" / "skills"
    if not (root / "forge" / "system.yaml").is_file():
        raise FileNotFoundError(f"Not a Forge project: {root}")
    available = _packaged_skills()
    selected = sorted(available)
    manifest_path = skills_root / MANIFEST_NAME
    baseline = _read_manifest(manifest_path)
    updated_manifest = dict(baseline)
    results: list[UpdateResult] = []
    for skill_name in selected:
        upstream_keys: set[str] = set()
        with as_file(files("cli").joinpath("resources", "skills", skill_name)) as source:
            for source_path in sorted(path for path in source.rglob("*") if path.is_file()):
                relative = source_path.relative_to(source).as_posix()
                target = skills_root / skill_name / relative
                key = f"{skill_name}/{relative}"
                upstream_keys.add(key)
                source_bytes = _upstream_bytes(source_path)
                upstream = _digest_bytes(source_bytes)
                local = _digest(target) if target.exists() else None
                previous = baseline.get(key)
                if local is None:
                    action = "create"
                elif local == upstream:
                    action = "unchanged"
                elif force:
                    action = "update"
                elif previous == local or previous is None:
                    action = "update"
                elif previous == upstream:
                    action = "preserve"
                else:
                    action = "conflict"
                results.append(UpdateResult(action, target.relative_to(root)))
                if action in {"create", "update"} and not dry_run:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    if source_bytes == source_path.read_bytes():
                        shutil.copy2(source_path, target)
                    else:
                        target.write_bytes(source_bytes)
                if action != "conflict":
                    updated_manifest[key] = upstream
        _remove_retired_skill_files(
            root,
            skills_root,
            skill_name,
            baseline,
            upstream_keys,
            updated_manifest,
            results,
            dry_run=dry_run,
            force=force,
        )
    if not dry_run:
        skills_root.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(json.dumps(updated_manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        _create_missing_skill_surface_links(root, selected)
    return results


def _remove_retired_skill_files(
    root: Path,
    skills_root: Path,
    skill_name: str,
    baseline: dict[str, str],
    upstream_keys: set[str],
    updated_manifest: dict[str, str],
    results: list[UpdateResult],
    *,
    dry_run: bool,
    force: bool,
) -> None:
    """Delete retired, unmodified managed files while preserving local work."""
    prefix = f"{skill_name}/"
    for key in sorted(item for item in baseline if item.startswith(prefix) and item not in upstream_keys):
        target = skills_root / key
        previous = baseline[key]
        local = _digest(target) if target.exists() else None
        if local is None:
            updated_manifest.pop(key, None)
            continue
        action = "delete" if force or local == previous else "preserve"
        results.append(UpdateResult(action, target.relative_to(root)))
        if action == "delete" and not dry_run:
            target.unlink()
        updated_manifest.pop(key, None)


def write_skill_manifest(skills_root: Path) -> None:
    """Record installed package hashes after initial skill scaffolding."""
    manifest: dict[str, str] = {}
    for skill_name in _packaged_skills():
        for path in sorted(item for item in (skills_root / skill_name).rglob("*") if item.is_file()):
            manifest[f"{skill_name}/{path.relative_to(skills_root / skill_name).as_posix()}"] = _digest(path)
    (skills_root / MANIFEST_NAME).write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _packaged_skills() -> set[str]:
    root = files("cli").joinpath("resources", "skills")
    return {item.name for item in root.iterdir() if item.is_dir()}


def _read_manifest(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}
    return {key: item for key, item in value.items() if isinstance(key, str) and isinstance(item, str)} if isinstance(value, dict) else {}


def _digest(path: Path) -> str:
    return _digest_bytes(path.read_bytes())


def _digest_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def _upstream_bytes(path: Path) -> bytes:
    """Apply the same project-relative links used by Forge initialization."""
    if path.name != "SKILL.md":
        return path.read_bytes()
    text = path.read_text(encoding="utf-8")
    text = text.replace("../../SCHEMA_REFERENCE_V4.md", "forge/SCHEMA_REFERENCE_V4.md")
    text = text.replace("../../FRAMEWORK_V4.md", "forge/FRAMEWORK_V4.md")
    text = text.replace("../../USING_FORGE.md", "forge/USING_FORGE.md")
    if "Read before starting:" in text and "forge/USING_FORGE.md" not in text:
        text = text.replace("Read before starting:\n", "Read before starting:\n\n- `forge/USING_FORGE.md`\n", 1)
    return text.encode("utf-8")


def _create_missing_skill_surface_links(root: Path, skill_names: list[str]) -> None:
    """Create agent-surface links for newly added packaged skills."""
    for surface in SKILL_SURFACES:
        surface_root = root / surface
        surface_root.mkdir(parents=True, exist_ok=True)
        for skill_name in skill_names:
            link = surface_root / skill_name
            if not link.exists() and not link.is_symlink():
                link.symlink_to(_relative_target(surface_root, root / "forge" / "skills" / skill_name), target_is_directory=True)

    prompts_root = root / ".github" / "prompts"
    prompts_root.mkdir(parents=True, exist_ok=True)
    for skill_name in skill_names:
        link = prompts_root / f"{skill_name}.prompt.md"
        if not link.exists() and not link.is_symlink():
            link.symlink_to(
                _relative_target(prompts_root, root / "forge" / "skills" / skill_name / "SKILL.md"),
                target_is_directory=False,
            )


def _relative_target(link_parent: Path, destination: Path) -> Path:
    """Return a relative destination suitable for a symlink."""
    return Path(os.path.relpath(destination, start=link_parent))
