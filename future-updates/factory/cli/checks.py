"""One project-owned acceptance inventory consumed by native local and CI runners."""

import fnmatch
import hashlib
import os
import subprocess
import uuid
from pathlib import Path
from typing import Any

from forge_model import crawl
from forge_model.queries import reviews
from forge_model.source import Repository, parse_yaml
from forge_model.source_facts import dependency_findings

from .common import CliError, digest, now, read_object, safe, validate_contract
from .execution import source_identity, stop
from .file_records import write


def inventory(root: Path, revision: str | None = None) -> dict[str, Any]:
    """Load a versioned inventory, optionally from the trusted base commit."""
    value = (
        parse_yaml(Repository(root, revision).read(".forge/checks.yaml"))
        if revision
        else read_object(safe(root, ".forge/checks.yaml"))
    )
    validate_contract(value, "checks")
    return value


# @forge:code
# id: run_project_acceptance
# name: Run project acceptance
# description: Execute one trusted project inventory, enforce dependency/review obligations,
#   retain logs and reject source changes while awaiting maintainer review of protected edits.
# component: component:cli_runner
# symbol: run_checks
# @forge:end
def run_checks(
    root: Path,
    policy: dict[str, Any] | None = None,
    selected: list[str] | None = None,
    base: str | None = None,
    env_names: list[str] | None = None,
) -> dict[str, Any]:
    """Run native commands, retaining candidate identity and explicit authority limits."""
    policy = policy or inventory(root, base)
    validate_contract(policy, "checks")
    keys = selected if selected is not None else list(policy["checks"])
    if not keys or set(keys) - policy["checks"].keys():
        raise CliError("Select configured acceptance checks")
    source = source_identity(root)
    directory = safe(root, ".forge/local/checks/" + str(uuid.uuid4()))
    directory.mkdir(parents=True, mode=0o700)
    rows: list[dict[str, Any]] = []
    for key in keys:
        item = policy["checks"][key]
        cwd = safe(root, item.get("cwd", "."))
        log = directory / (key + ".log")
        state, code = "failed", None
        with log.open("wb") as stream:
            try:
                child = subprocess.Popen(
                    item["command"],
                    cwd=cwd,
                    stdout=stream,
                    stderr=subprocess.STDOUT,
                    start_new_session=True,
                    env=(
                        None
                        if env_names is None
                        else {
                            k: v
                            for k, v in os.environ.items()
                            if k in {"PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TERM", "SHELL"}
                            or k in env_names
                        }
                    ),
                )
                try:
                    code = child.wait(timeout=item.get("timeout_seconds", 1800))
                    state = "passed" if code == 0 else "failed"
                except (subprocess.TimeoutExpired, KeyboardInterrupt):
                    stop(child)
                    state = "timed-out"
            except OSError:
                stream.write(b"Configured check could not start.\n")
        log.chmod(0o600)
        rows.append(
            {
                "id": key,
                "kind": item["kind"],
                "state": state,
                "exit_code": code,
                "artifact": log.name,
                "sha256": hashlib.sha256(log.read_bytes()).hexdigest(),
            }
        )
    dependencies = dependency_findings(root, policy.get("dependencies", []))
    model = crawl(root)
    unresolved = {
        ref: reviews(model, scope=ref)["unresolved"] for ref in policy.get("review_refs", [])
    }
    changed: list[str] = []
    if base:
        changed = [
            p
            for p in Repository(root).git("diff", "--name-only", "-z", base, "--").split("\0")
            if p
        ]
        changed += [
            p
            for p in Repository(root)
            .git("ls-files", "-z", "--others", "--exclude-standard")
            .split("\0")
            if p
        ]
    protected = sorted(
        p
        for p in changed
        if any(fnmatch.fnmatch(p, pattern) for pattern in policy.get("protected_paths", []))
    )
    valid = (
        source["actual_sha"] is not None
        and all(row["state"] == "passed" for row in rows)
        and not dependencies
        and not any(unresolved.values())
        and not any(f.severity == "error" for f in model.findings)
        and source == source_identity(root)
    )
    result = {
        "id": directory.name,
        "source": source,
        "policy_digest": digest(policy),
        "completed_at": now(),
        "state": "passed" if valid else "failed",
        "checks": rows,
        "dependencies": dependencies,
        "reviews": unresolved,
        "protected_changes": protected,
        "maintainer_review_required": bool(protected),
        "acceptance_authority": "local-checks",
        "functionality_verified": False,
        "infrastructure_e2e": "requires_connected_journey_evidence",
        "source_unchanged": source == source_identity(root),
    }
    write(directory / "result.json", result)
    return result
