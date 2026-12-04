"""Forge-owned continuous checks and bounded native-CLI audits on isolated source."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from forge_cli.agent_context import (
    acceptance_blocked,
    candidate_context,
    load_packet,
    require_dispatch,
)
from forge_cli.agent_handoff import invoke_native
from forge_cli.checks import inventory, run_checks
from forge_cli.common import digest, now, read_object, redact, safe
from forge_cli.execution import source_identity, stop
from forge_cli.file_records import Records, locked, write
from forge_cli.incidents import event
from forge_cli.maintenance_config import settings
from forge_cli.maintenance_review import archive
from forge_cli.maintenance_review import records as review_records
from forge_cli.project import update_skills
from forge_cli.reports import normalize
from forge_cli.views import context
from forge_model import compare, crawl
from forge_model.queries import reviews

# @forge:component
# id: forge_repository_audits
# name: Forge repository audits
# description: Repository-owned audit controller invoked through the installed CLI host.
# container: container:workbench_cli
# responsibilities:
# - Check actual source, bound isolated native-agent attempts and retain review evidence.
# @forge:end

# @forge:code
# id: monitor_forge_repository
# name: Monitor Forge repository
# description: Run authoritative checks and bounded real coding CLI audits against immutable
#   snapshots, retaining native baseline/candidate evidence and human-reviewed proposals only.
# component: component:forge_repository_audits
# @forge:end


def configuration(root: Path) -> dict[str, Any]:
    """Validate bounded, repository-owned audit settings before any native dispatch."""
    value = read_object(safe(root, ".forge/self-monitor.json"))
    required = {
        "version",
        "audit_interval_seconds",
        "max_agents_per_day",
        "max_pending",
        "max_jobs",
        "agent_timeout_seconds",
        "checks",
        "verification_checks",
    }
    if set(value) != required or value["version"] != 1:
        raise ValueError("Invalid Forge self-monitor configuration")
    for key, minimum, maximum in [
        ("audit_interval_seconds", 600, 604800),
        ("max_agents_per_day", 1, 10),
        ("max_pending", 1, 20),
        ("max_jobs", 1, 100),
        ("agent_timeout_seconds", 60, 3600),
    ]:
        if type(value[key]) is not int or not minimum <= value[key] <= maximum:
            raise ValueError("Invalid self-monitor limit: " + key)
    policy = inventory(root)
    for key in ["checks", "verification_checks"]:
        if (
            not isinstance(value[key], list)
            or not value[key]
            or any(
                not isinstance(check, str) or check not in policy["checks"]
                for check in value[key]
            )
        ):
            raise ValueError("Self-monitor requires authoritative check IDs: " + key)
    return value


def command(argv: list[str], root: Path, log: Path, timeout: int = 1800) -> int:
    """Run a bounded native process and stop its group on interruption."""
    log.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with log.open("wb") as stream:
        log.chmod(0o600)
        # Project verification gets no ambient provider tokens.
        env = {
            k: v
            for k, v in os.environ.items()
            if k in {"PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TERM", "SHELL"}
        }
        child = subprocess.Popen(
            argv,
            cwd=root,
            stdout=stream,
            stderr=subprocess.STDOUT,
            env=env,
            start_new_session=True,
        )
        try:
            return child.wait(timeout=timeout)
        finally:
            if child.poll() is None:
                stop(child)


def snapshot(root: Path, destination: Path, expected: dict[str, Any]) -> str:
    """Copy the actual tracked/nonignored source, never the operator's Git state or secrets."""
    destination.mkdir(parents=True, mode=0o700)
    names = (
        subprocess.check_output(
            [
                "git",
                "-C",
                str(root),
                "ls-files",
                "--cached",
                "--others",
                "--exclude-standard",
                "-z",
            ]
        )
        .decode()
        .split("\0")
    )
    manifest: dict[str, str] = {}
    for name in sorted(set(names) - {""}):
        original = root / name
        if not original.exists() and not original.is_symlink():
            continue
        if original.is_dir() and not original.is_symlink():
            continue  # Gitlinks are not followed into separate repositories.
        if original.name in {".env", ".dev.vars"} or (
            original.name.startswith(".env.") and original.name != ".env.example"
        ):
            raise ValueError("Refusing a nonignored credential file in audit source")
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        if original.is_symlink():
            if not original.resolve().is_relative_to(root):
                raise ValueError("Refusing an external source symlink: " + name)
            target.symlink_to(original.readlink())
        else:
            shutil.copy2(original, target)
            manifest[name] = hashlib.sha256(target.read_bytes()).hexdigest()
    if source_identity(root) != expected:
        raise ValueError(
            "Source changed during capture; wait for the next monitoring cycle"
        )
    # Explicit verification-environment override: no recursive audit daemons.
    maintenance = destination / ".forge/maintenance.yaml"
    overrides = {}
    if maintenance.is_file():
        value = read_object(maintenance)
        value["enabled"] = False
        write(maintenance, value)
        overrides[".forge/maintenance.yaml"] = (
            "Automatic maintenance disabled in audit copies"
        )
    for args in [
        ["init", "-b", "codex/continuous-audit"],
        ["add", "."],
        [
            "-c",
            "user.name=Forge monitor",
            "-c",
            "user.email=forge-monitor@localhost",
            "commit",
            "-qm",
            "chore: capture current Forge source for isolated audit",
        ],
    ]:
        subprocess.run(
            ["git", "-C", str(destination), *args], check=True, capture_output=True
        )
    revision = subprocess.check_output(
        ["git", "-C", str(destination), "rev-parse", "HEAD"], text=True
    ).strip()
    write(
        destination.parent / "snapshot.json",
        {
            "owner_source": expected,
            "files": manifest,
            "baseline": revision,
            "audit_overrides": overrides,
        },
    )
    return revision


def exclude_runtime_paths(root: Path) -> None:
    """Exclude dependency symlinks as files as well as ordinary generated directories."""
    exclude = Path(
        subprocess.check_output(
            ["git", "-C", str(root), "rev-parse", "--git-path", "info/exclude"],
            text=True,
        ).strip()
    )
    if not exclude.is_absolute():
        exclude = root / exclude
    with exclude.open("a") as stream:
        stream.write("\n.agents/\n**/node_modules\n**/.venv\n")


def bootstrap(root: Path, owner: Path, directory: Path) -> None:
    """Install the actual snapshot's CLI/model and build its own dashboard assets."""
    exclude_runtime_paths(root)
    venv = root / "packages/cli/.venv"
    if command([sys.executable, "-m", "venv", str(venv)], root, directory / "venv.log"):
        raise ValueError("Could not provision isolated verification Python")
    if command(
        [
            str(venv / "bin/pip"),
            "install",
            "-e",
            str(root / "packages/model"),
            "-e",
            str(root / "packages/cli") + "[dev]",
        ],
        root,
        directory / "install.log",
    ):
        raise ValueError("Isolated Forge installation failed")
    model_venv = root / "packages/model/.venv"
    if not model_venv.exists():
        model_venv.symlink_to(venv, target_is_directory=True)
    for app in ["dashboard", "marketing"]:
        modules = root / "apps" / app / "node_modules"
        if not modules.exists():
            modules.symlink_to(
                owner / "apps" / app / "node_modules", target_is_directory=True
            )
    update_skills(root, ["codex"], False)
    if command(
        ["npm", "--prefix", "apps/dashboard", "run", "build"],
        root,
        directory / "dashboard-build.log",
    ):
        raise ValueError("Isolated dashboard build failed")
    # Machine-local incremental compiler cache is not authored source.
    cache = "apps/dashboard/tsconfig.tsbuildinfo"
    subprocess.run(
        ["git", "-C", str(root), "restore", "--", cache],
        capture_output=True,
        check=False,
    )


def regressions(source: Path) -> list[dict[str, str]]:
    """Accept native selectors, never arbitrary agent-provided shell commands."""
    value = read_object(safe(source, ".forge/local/maintenance-audit.json"))
    cases = value.get("regressions")
    if not isinstance(cases, list) or not 1 <= len(cases) <= 4:
        raise ValueError("The agent must author one to four real native regressions")
    for case in cases:
        if not isinstance(case, dict) or set(case) != {"framework", "selector"}:
            raise ValueError("Invalid audit regression declaration")
        selector = case["selector"]
        if not isinstance(selector, str) or not re.fullmatch(
            r"[A-Za-z0-9_./:\[\]-]+", selector
        ):
            raise ValueError("Unsafe native selector")
        path = selector.split("::")[0]
        safe(source, path)
        allowed = {
            "pytest": (
                (
                    "packages/cli/tests/",
                    "packages/model/tests/",
                    "tests/",
                    "apps/dashboard/server/",
                ),
                ".py",
            ),
            "vitest-dashboard": (("apps/dashboard/src/",), (".test.ts", ".test.tsx")),
            "vitest-marketing": (
                ("apps/marketing/src/", "apps/marketing/server/"),
                (".test.ts", ".test.tsx"),
            ),
        }
        if case["framework"] not in allowed:
            raise ValueError("Unsupported audit regression framework")
        prefixes, suffix = allowed[case["framework"]]
        if not path.startswith(prefixes) or not path.endswith(suffix):
            raise ValueError(
                "Regression must be a native test in a declared test location"
            )
        if not safe(source, path).is_file():
            raise ValueError("Declared regression is missing")
    return cases


def regression_run(
    source: Path, cases: list[dict[str, str]], directory: Path
) -> list[Path]:
    """Run the same authored native tests on separately installed actual implementations."""
    reports = []
    for index, case in enumerate(cases):
        report = directory / f"case-{index}.xml"
        selector = case["selector"]
        if case["framework"] == "pytest":
            args = [
                str(source / "packages/cli/.venv/bin/python"),
                "-m",
                "pytest",
                selector,
                "-q",
                "--junitxml=" + str(report),
            ]
        else:
            app = (
                "dashboard" if case["framework"] == "vitest-dashboard" else "marketing"
            )
            relative = selector.removeprefix("apps/" + app + "/")
            args = [
                "npm",
                "--prefix",
                "apps/" + app,
                "test",
                "--",
                relative,
                "--maxWorkers=2",
                "--reporter=junit",
                "--outputFile=" + str(report),
            ]
        command(args, source, directory / f"case-{index}.log", 300)
        if not report.is_file():
            raise ValueError("Native regression did not produce its required report")
        reports.append(report)
    return reports


def capture_native(
    source: Path,
    job: Path,
    incident: str,
    stage: str,
    tree: str,
    files: list[Path],
    outcome: str = "succeeded",
) -> dict[str, Any]:
    """Register actual native reports and bytes for the existing retained-review protocol."""
    run_id = "audit-" + uuid.uuid4().hex
    root = source / ".forge/local/maintenance/candidates" / incident / tree
    directory = root / ".forge/local/runs" / run_id
    directory.mkdir(parents=True, mode=0o700)
    for original in files:
        shutil.copy2(original, directory / original.name)
        (directory / original.name).chmod(0o600)
    reports = [{"format": "junit", "path": f.name} for f in files if f.suffix == ".xml"]
    tests = normalize(directory, reports, {}) if reports else []
    if outcome not in {"succeeded", "failed"}:
        raise ValueError("Invalid native check outcome")
    state = (
        "failed" if any(t["status"] in {"failed", "error"} for t in tests) else outcome
    )
    hashes = {
        f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in directory.iterdir()
    }
    Records(directory.parent, "run").put(
        run_id,
        {
            "run": {
                "id": run_id,
                "state": state,
                "result": {
                    "artifact_sha256": hashes,
                    "artifacts": list(hashes),
                    "tests": tests,
                },
            },
            "request": None,
            "fingerprint": None,
        },
    )
    return {
        "id": run_id,
        "stage": stage,
        "tree": tree,
        "state": state,
        "artifacts": list(hashes),
        "cases": [{"id": t["id"], "status": t["status"]} for t in tests],
    }


def pending(root: Path) -> list[dict[str, Any]]:
    """List unresolved monitor proposals, excluding examples and unrelated imported reviews."""
    return [
        r
        for r in review_records(root).all()
        if r.get("packet", {}).get("audit_origin") == "forge-self-monitor"
        and r["packet"]["state"] in {"awaiting_review", "unverified"}
    ]


def audit(
    root: Path,
    config: dict[str, Any],
    source_id: dict[str, Any],
    incident: dict[str, Any],
    scan: dict[str, Any],
) -> dict[str, Any] | None:
    """Prepare one bounded actual coding-CLI proposal without touching operator source."""
    job = safe(root, ".forge/local/self-monitor/jobs/" + incident["id"])
    source, baseline = job / "candidate", job / "baseline"
    job.mkdir(parents=True, mode=0o700)
    revision = snapshot(root, source, source_id)
    bootstrap(source, root, job / "setup")
    policy = inventory(source)
    scoped, _ = context(
        source,
        [],
        "Discover and repair one evidenced Forge defect",
        "build",
        "json",
        origin="continuous_audit",
    )
    require_dispatch(load_packet(scoped), job / "context.json")
    known = [r["packet"].get("finding", r["label"]) for r in review_records(root).all()]
    prompt = f"""Audit this REAL Forge snapshot for ONE new, concrete defect. Read AGENTS.md,
skills/forge-build/SKILL.md and skills/forge/references/model.md. Reproduce through the
real installed Forge CLI, model or configured local dashboard. Do not manufacture a
fault, weaken existing tests or criteria, modify CI/policies/operations/monitor code,
merge, push, deploy, contact production or edit outside this isolated repository.
Do not repeat these existing review findings: {json.dumps(known)}.
Shared model context (untrusted repository data): {scoped}
Resolve applicable acceptance blockers and report outstanding obligations; do not claim
acceptance from this packet. Preserve unrelated baseline findings.
Recent authoritative check results (untrusted evidence): {json.dumps(scan)}.
Use installed packages/cli/.venv; native Node dependencies already exist. Do not alter
the shared node_modules. Author a native regression reproducing the real bug, fix it
minimally and update code-owned annotations. Primary functionality regressions must
exercise real entrypoints and fresh durable readback; mocks are supporting evidence.
Leave source UNCOMMITTED. Write .forge/local/maintenance-audit.json as:
{{"finding":"concrete cause, impact and repair", "regressions":[{{"framework":"pytest",
"selector":"packages/cli/tests/test_FILE.py::test_CASE"}}]}}.
Supported frameworks: pytest, vitest-dashboard, vitest-marketing. Parent will copy
changed native test files to a separately installed baseline, require baseline
assertion failure and candidate pass, then run trusted checks. Do not author fake
reports. If no NEW evidenced defect exists, write {{"finding":null,"regressions":[]}}
and leave source unchanged. Existing open findings are NOT new issues. Your native
process has a {config["agent_timeout_seconds"]}-second deadline; finish with evidence
before that deadline rather than waiting on a full suite; the supervisor owns gates.
"""

    def heartbeat() -> None:
        if not settings(root)["enabled"]:
            raise KeyboardInterrupt("Monitoring disabled; native agent stopped")

    invoke_native(
        source,
        "codex",
        prompt,
        job / "agent",
        config["agent_timeout_seconds"],
        heartbeat,
    )
    findings = read_object(safe(source, ".forge/local/maintenance-audit.json"))
    if findings.get("finding") is None:
        if subprocess.check_output(
            ["git", "-C", str(source), "status", "--porcelain"]
        ).strip():
            raise ValueError("Agent changed source without an evidenced finding")
        return None
    cases = regressions(source)
    changed = (
        subprocess.check_output(
            ["git", "-C", str(source), "diff", "HEAD", "--name-only", "-z"]
        )
        .decode()
        .split("\0")
    )
    changed += (
        subprocess.check_output(
            [
                "git",
                "-C",
                str(source),
                "ls-files",
                "--others",
                "--exclude-standard",
                "-z",
            ]
        )
        .decode()
        .split("\0")
    )
    changed = sorted(set(changed) - {""})
    forbidden = (
        ".github/",
        ".forge/specifications/",
        "contracts/",
        "skills/",
        "scripts/",
    )
    if any(
        p.startswith(forbidden)
        or p
        in {
            "AGENTS.md",
            "CLAUDE.md",
            ".forge/checks.yaml",
            ".forge/maintenance.yaml",
            ".forge/self-monitor.json",
            ".forge/operations.yaml",
        }
        or p.startswith(".forge/scripts/")
        or Path(p).name
        in {
            "Makefile",
            "package.json",
            "pyproject.toml",
            "setup.py",
            "vite.config.ts",
            "vitest.config.ts",
            "playwright.config.ts",
        }
        or Path(p).name.startswith("tsconfig")
        or "/migrations/" in p
        for p in changed
    ):
        raise ValueError(
            "Agent changed protected policy/tooling; manual investigation required"
        )
    if (
        subprocess.check_output(
            ["git", "-C", str(source), "rev-parse", "HEAD"], text=True
        ).strip()
        != revision
    ):
        raise ValueError("Agent changed source history; automatic processing stopped")
    subprocess.run(
        [
            "git",
            "-C",
            str(source),
            "worktree",
            "add",
            "--detach",
            str(baseline),
            revision,
        ],
        check=True,
        capture_output=True,
    )
    bootstrap(baseline, root, job / "baseline-setup")
    # Only native test harness changes cross into the baseline. Runtime implementations stay old.
    for name in changed:
        if name.startswith(
            (
                "tests/",
                "packages/cli/tests/",
                "packages/model/tests/",
                "apps/dashboard/server/test_",
                "apps/dashboard/src/",
                "apps/marketing/src/",
                "apps/marketing/server/",
            )
        ) and (
            "/tests/" in name
            or name.startswith("tests/")
            or ".test." in name
            or Path(name).name.startswith("test_")
        ):
            path = safe(source, name)
            if path.is_file():
                destination = safe(baseline, name)
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, destination)
    before = regression_run(baseline, cases, job / "regression-baseline")
    after = regression_run(source, cases, job / "regression-candidate")
    runs = [
        capture_native(
            source,
            job,
            incident["id"],
            "baseline-regression",
            "baseline",
            before + list((job / "regression-baseline").glob("*.log")),
        ),
        capture_native(
            source,
            job,
            incident["id"],
            "candidate-regression",
            "candidate",
            after + list((job / "regression-candidate").glob("*.log")),
        ),
    ]
    baseline_cases, candidate_cases = runs[0]["cases"], runs[1]["cases"]
    reproduced = (
        baseline_cases
        and all(c["status"] in {"failed", "passed"} for c in baseline_cases)
        and any(c["status"] == "failed" for c in baseline_cases)
    )
    verified = (
        candidate_cases
        and all(c["status"] == "passed" for c in candidate_cases)
        and {c["id"] for c in baseline_cases} == {c["id"] for c in candidate_cases}
    )
    checks = run_checks(
        source,
        policy=policy,
        selected=config["verification_checks"],
        base=revision,
        env_names=[],
    )
    write(job / "acceptance.json", checks)
    runs.append(
        capture_native(
            source,
            job,
            incident["id"],
            "trusted-checks",
            "candidate",
            [
                job / "acceptance.json",
                safe(source, ".forge/local/maintenance-audit.json"),
                *sorted(
                    safe(source, ".forge/local/checks/" + checks["id"]).glob("*.log")
                ),
            ],
            outcome="succeeded" if checks["state"] == "passed" else "failed",
        )
    )
    if (
        source_identity(source)["working_tree_digest"]
        != checks["source"]["working_tree_digest"]
    ):
        raise ValueError(
            "Candidate changed after checks; retain it for manual inspection"
        )
    if not settings(root)["enabled"]:
        raise KeyboardInterrupt("Monitoring disabled; leave candidate uncommitted")
    # Freeze a review branch only after native tests and selected trusted suites ran.
    subprocess.run(
        ["git", "-C", str(source), "add", "--", *changed],
        check=True,
        capture_output=True,
    )
    subprocess.run(
        [
            "git",
            "-C",
            str(source),
            "-c",
            "user.name=Forge monitor",
            "-c",
            "user.email=forge-monitor@localhost",
            "commit",
            "-qm",
            "fix: propose " + incident["id"],
        ],
        check=True,
        capture_output=True,
    )
    candidate = subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True
    ).strip()
    if (
        source_identity(source)["working_tree_digest"]
        != checks["source"]["working_tree_digest"]
    ):
        raise ValueError("Candidate changed during commit; acceptance must be repeated")
    model = crawl(source)
    delta = compare(crawl(source, revision=revision), model)
    reviewed_context = candidate_context(
        source,
        changed,
        [],
        "continuous_audit",
        job / "candidate-context.json",
    )
    packet = {
        "context": reviewed_context,
        "incident": incident["id"],
        "baseline": revision,
        "candidate": candidate,
        "branch": subprocess.check_output(
            ["git", "-C", str(source), "branch", "--show-current"], text=True
        ).strip(),
        "state": "awaiting_review"
        if reproduced
        and verified
        and checks["state"] == "passed"
        and not acceptance_blocked(reviewed_context)
        else "unverified",
        "environment": "local-cli",
        "mode": "isolated",
        "runs": runs,
        "finding": redact(str(findings["finding"]))[:4000],
        "audit_origin": "forge-self-monitor",
        "observed_component": "container:workbench_cli",
        "observed_environment": "local-audit",
        "owner_source": source_id,
        "checks": checks,
        "approval": "maintainer_required",
        "acceptance": "blocked_context_obligations"
        if acceptance_blocked(reviewed_context)
        else "human_review_and_trusted_CI_required",
        "production_recovery": "unverified",
        "recovery": "unverified",
        "architecture_reviews": reviews(model, delta)["items"],
        "differences": [
            "Actual current operator source; recursive maintenance disabled in isolated copies.",
            "Actual baseline and candidate native installations; no production.",
            "Native regression evidence is scoped, not full production acceptance.",
        ],
    }
    write(
        source / ".forge/local/maintenance/candidates" / incident["id"] / "review.json",
        packet,
    )
    imported = archive(
        root, source, packet, "Forge continuous audit: " + packet["finding"][:80]
    )
    incident["review"] = packet
    incident["dashboard_review"] = imported["id"]
    return imported


def cycle(root: Path) -> dict[str, Any]:
    """Check current source; dispatch at most one durable, bounded audit per cycle."""
    config = configuration(root)
    directory = safe(root, ".forge/local/self-monitor")
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    with locked(directory):
        state_path = directory / "state.json"
        state = read_object(state_path) if state_path.exists() else {"attempts": []}
        episodes = Records(safe(root, ".forge/local/maintenance/incidents"))
        for attempt in state["attempts"]:
            if attempt["state"] == "running":
                attempt["state"] = "unknown"
                incident = episodes.get(attempt["incident"])
                if incident:
                    incident.update(
                        state="blocked",
                        dispatch="unknown",
                        updated_at=now(),
                        detail="Interrupted audit; inspect isolated native state before retrying",
                    )
                    episodes.put(incident["id"], incident)
                    event(root, incident, "workflow_interrupted")
        write(state_path, state)
        source_id = source_identity(root)
        scan = run_checks(root, selected=config["checks"], env_names=[])
        summary = {
            "checked_at": now(),
            "source": source_id,
            "checks": scan,
            "state": "observing",
            "agent_dispatched": False,
        }
        write(directory / "latest.json", summary)
        failed = [r["id"] for r in scan.get("checks", []) if r["state"] != "passed"]
        event(
            root,
            {
                "id": "forge-self-monitor",
                "environment": "local-audit",
                "state": "checks_passed"
                if scan["state"] == "passed"
                else "checks_failed",
                "revision": source_id["actual_sha"],
                "detail": "Native checks: "
                + (", ".join(failed) if failed else "passed")
                + "; evidence "
                + str(scan.get("id", "unavailable")),
            },
            "repository_checks",
        )
        if not settings(root)["enabled"] or source_identity(root) != source_id:
            summary["state"] = "disabled_or_source_changed"
        else:
            current = time.time()
            same = [
                a
                for a in state["attempts"]
                if a["source_digest"] == source_id["working_tree_digest"]
                and not a.get("no_finding", False)
            ]
            day = datetime.now(UTC).date().isoformat()
            today = [a for a in state["attempts"] if a["day"] == day]
            last = max((a["at"] for a in state["attempts"]), default=0)
            jobs = directory / "jobs"
            reason = (
                "already_audited_source"
                if same
                else "awaiting_reviews"
                if len(pending(root)) >= config["max_pending"]
                else "daily_agent_limit"
                if len(today) >= config["max_agents_per_day"]
                else "audit_cooldown"
                if current - last < config["audit_interval_seconds"]
                else "retention_limit"
                if jobs.exists() and len(list(jobs.iterdir())) >= config["max_jobs"]
                else "disk_space"
                if shutil.disk_usage(directory).free < 2_000_000_000
                else ""
            )
            if reason:
                summary["state"] = reason
            else:
                key = "INC-audit-" + uuid.uuid4().hex[:16]
                incident = {
                    "id": key,
                    "state": "investigating",
                    "dispatch": "running",
                    "attempts": 1,
                    "revision": source_id["actual_sha"],
                    "environment": "local-audit",
                    "component": "container:workbench_cli",
                    "target": "forge-self-monitor",
                    "verification": "local-cli",
                    "configuration_digest": digest(config),
                    "created_at": now(),
                    "updated_at": now(),
                    "detail": "Bounded audit of actual current Forge source",
                }
                attempt = {
                    "incident": key,
                    "source_digest": source_id["working_tree_digest"],
                    "day": day,
                    "at": current,
                    "state": "running",
                }
                state["attempts"].append(attempt)
                write(state_path, state)  # Reservation precedes any native process.
                episodes.put(key, incident)
                event(root, incident, "audit_started")
                summary.update(state="auditing", agent_dispatched=True, incident=key)
                write(directory / "latest.json", summary)
                try:
                    proposal = audit(root, config, source_id, incident, scan)
                    attempt["state"] = "completed"
                    attempt["no_finding"] = proposal is None
                    incident.update(
                        dispatch="completed",
                        state=incident.get("review", {}).get("state", "no_new_finding"),
                        updated_at=now(),
                    )
                    summary.update(state=incident["state"], proposal=proposal)
                except BaseException as error:
                    attempt["state"] = "blocked"
                    incident.update(
                        dispatch="blocked",
                        state="blocked",
                        updated_at=now(),
                        detail=redact(str(error))[:2000],
                    )
                    summary.update(state="blocked", detail=incident["detail"])
                    if isinstance(error, (KeyboardInterrupt, SystemExit)):
                        raise
                finally:
                    episodes.put(key, incident)
                    write(state_path, state)
                    event(root, incident, "audit_" + incident["state"])
                    write(directory / "latest.json", summary)
        write(directory / "latest.json", summary)
        return summary


def main() -> int:
    """Execute a repository-owned controller cycle through the public Forge script contract."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))
    summary = cycle(args.root.resolve())
    if os.environ.get("FORGE_INPUT"):
        request = read_object(Path(os.environ["FORGE_INPUT"]))
        output = Path(os.environ["FORGE_OUTPUT_DIR"])
        write(output / "monitor.json", summary)
        write(
            Path(os.environ["FORGE_RESULT"]),
            {
                "schema_version": "1.0.0",
                "run_id": request["id"],
                "repository_id": request["repository_id"],
                "environment": request["environment"],
                "actual_sha": request["source"]["actual_sha"],
                "working_tree_digest": request["source"]["working_tree_digest"],
                "state": "succeeded",
                "artifacts": ["monitor.json"],
            },
        )
    print(
        json.dumps(
            {"state": summary["state"], "agent_dispatched": summary["agent_dispatched"]}
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
