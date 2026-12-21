"""Local script execution with logs, cancellation and optional structured evidence."""

import fcntl
import hashlib
import os
import signal
import subprocess
import sys
import time
import uuid
from pathlib import Path
from typing import Any

from forge_model.inventory import fingerprints
from forge_model.project_settings import project_record
from forge_model.source import Repository

from .common import CliError, digest, now, safe, write_private
from .evidence import validate_result
from .store import TERMINAL, Store

# @forge:component
# id: cli_runner
# name: CLI Runner
# description: Run customer-owned Bash scripts with basic local process controls.
# container: container:workbench_cli
# responsibilities:
# - Bind execution and evidence to source and target identity with bounded process lifetimes.
# - Record process results without managing deployment or provider lifecycles.
# @forge:end


def source_identity(root: Path, fingerprint_files: bool = True) -> dict[str, Any]:
    """Record Git commit and the content of nonignored working-tree files."""
    repo = Repository(root)
    sha = repo.git("rev-parse", "HEAD").strip() or None
    dirty = bool(repo.git("status", "--porcelain", "--untracked-files=all").strip())
    if not fingerprint_files:
        return {"actual_sha": sha, "dirty": dirty, "working_tree_digest": None}
    fingerprint = digest(fingerprints(repo))
    dirty = bool(repo.git("status", "--porcelain", "--untracked-files=all").strip())
    return {
        "actual_sha": sha,
        "dirty": dirty,
        "working_tree_digest": fingerprint if sha else None,
    }


# @forge:code
# id: execute_cli_operation
# name: Execute CLI Operation
# description: Reserve a source-bound run and execute once with cancellation and evidence gates.
# component: component:cli_runner
# symbol: submit
# @forge:end
def submit(root: Path, plan: dict[str, Any], args: Any) -> dict[str, Any]:
    """Record one local invocation and launch the configured script."""
    source = source_identity(
        root, fingerprint_files=plan["operation"] == "test" or "maintenance" in plan
    )
    repo = Repository(root)
    resolved_ref = None
    if plan["requested_ref"]:
        resolved_ref = repo.git(
            "rev-parse", "--verify", "--end-of-options", plan["requested_ref"] + "^{commit}"
        ).strip()
        if not resolved_ref:
            raise CliError("Requested ref cannot be resolved locally; fetch it explicitly first")
        if resolved_ref != source["actual_sha"]:
            raise CliError(
                "Local execution uses the working tree; check out the requested ref first"
            )
    script_bytes = safe(root, plan["script"]).read_bytes()
    project_config = project_record(Repository(root))
    run = {
        **plan,
        "schema_version": "1.0.0",
        "id": str(uuid.uuid4()),
        "state": "queued",
        "repository_id": project_config["repository_id"],
        "source": source,
        "resolved_ref": resolved_ref,
        "created_at": now(),
        "updated_at": now(),
        "script_digest": hashlib.sha256(script_bytes).hexdigest(),
    }
    fingerprint = digest({**plan, "source": source, "script_digest": run["script_digest"]})
    run["invocation_digest"] = fingerprint
    if args.dry_run:
        return {"dry_run": True, **run}
    store = Store(root)
    saved = store.reserve(run, args.request_id or run["id"], fingerprint)
    if saved["id"] != run["id"]:
        return saved
    directory = store.directory(run["id"])
    write_private(directory / "input.json", run)
    if args.detach:
        try:
            with (directory / "worker.log").open("ab") as log:
                subprocess.Popen(
                    [sys.executable, "-m", "forge_cli.worker", str(root), run["id"]],
                    stdin=subprocess.DEVNULL,
                    stdout=log,
                    stderr=log,
                    start_new_session=True,
                )
        except OSError:
            return store.update(
                run["id"], state="failed", error="Could not launch local script worker"
            )
        return saved
    return execute(root, run["id"])


def environment(run: dict[str, Any], directory: Path) -> dict[str, str]:
    """Pass structured identity through files and explicit environment variables."""
    env = os.environ.copy()
    if "maintenance" in run:
        allowed = {"PATH", "HOME", "TMPDIR", "LANG", "LC_ALL", "TERM", "SHELL"}
        allowed.update(run.get("maintenance_env_names", []))
        env = {key: value for key, value in env.items() if key in allowed}
    env.update(
        {
            "FORGE_PYTHON": sys.executable,
            "FORGE_INPUT": str(directory / "input.json"),
            "FORGE_OUTPUT_DIR": str(directory),
            "FORGE_RESULT": str(directory / "result.json"),
            "FORGE_RUN_ID": run["id"],
            "FORGE_ENVIRONMENT": run.get("environment") or "",
        }
    )
    return env


def execute(root: Path, run_id: str) -> dict[str, Any]:
    """Serialize observations across CLI and dashboard processes, then run normally."""
    store = Store(root)
    if store.get(run_id)["operation"] != "observe":
        return _execute(root, run_id)
    with safe(root, ".forge/local/observe.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return store.update(run_id, state="failed", error="An observation is already running")
        return _execute(root, run_id)


def _execute(root: Path, run_id: str) -> dict[str, Any]:
    """Run one reserved local script."""
    store = Store(root)
    directory = store.directory(run_id)
    with (directory / "worker.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return store.get(run_id)
        run = store.get(run_id)
        if run["state"] != "queued":
            return run
        run = store.update(run_id, state="running")
        started = time.monotonic()
        process = None
        try:
            if (directory / "cancel").exists():
                return store.update(run_id, state="cancelled")
            script = safe(root, run["script"])
            if hashlib.sha256(script.read_bytes()).hexdigest() != run["script_digest"]:
                raise CliError("Script changed after submission; reserve a new invocation")
            if (run["operation"] == "test" or "maintenance" in run) and source_identity(
                root
            ) != run["source"]:
                raise CliError(
                    "Working tree changed after submission; rerun tests for current source"
                )
            with (directory / "output.log").open("wb") as log:
                process = subprocess.Popen(
                    ["bash", "--", str(safe(root, run["script"])), *run["arguments"]],
                    cwd=root,
                    env=environment(run, directory),
                    stdin=subprocess.DEVNULL,
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    start_new_session=True,
                )
                while process.poll() is None:
                    cancelled = (directory / "cancel").exists()
                    expired = time.monotonic() - started >= run["timeout"]
                    if cancelled or expired:
                        stop(process)
                        return store.update(run_id, state="cancelled" if cancelled else "timed-out")
                    time.sleep(0.05)
            # Project scripts are trusted code, not a sandbox. Detect ordinary
            # concurrent edits before interpreting their results as acceptance.
            if hashlib.sha256(script.read_bytes()).hexdigest() != run["script_digest"]:
                raise CliError("Script changed during execution; evidence is not source verified")
            if (run["operation"] == "test" or "maintenance" in run) and source_identity(
                root
            ) != run["source"]:
                raise CliError("Source changed during verification; rerun the candidate checks")
            if process.returncode:
                if (directory / "result.json").is_file():
                    result = validate_result(run, directory)
                    if result["state"] != "failed":
                        raise CliError("Nonzero exit contradicts successful result")
                    return store.update(
                        run_id, state="failed", process_exit=process.returncode, result=result
                    )
                return store.update(
                    run_id,
                    state="failed",
                    process_exit=process.returncode,
                    error="Script exited unsuccessfully",
                )
            if (directory / "result.json").exists() or (directory / "result.json").is_symlink():
                result = validate_result(run, directory)
                return store.update(run_id, state=result["state"], process_exit=0, result=result)
            if run["operation"] == "observe":
                raise CliError("Monitoring script must produce result.json")
            return store.update(run_id, state="succeeded", process_exit=0)
        except KeyboardInterrupt:
            if process is not None:
                stop(process)
            return store.update(run_id, state="cancelled")
        except (CliError, OSError, ValueError) as exc:
            return store.update(run_id, state="failed", error=str(exc))


def stop(process: subprocess.Popen[bytes]) -> None:
    """Terminate the owned group, including descendants after their parent exits."""
    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        process.wait(timeout=2)
        return
    try:
        process.wait(timeout=2)
    except subprocess.TimeoutExpired:
        pass
    # A parent may exit on TERM while a descendant ignores it; still kill the group.
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    process.wait(timeout=2)


def inspect(root: Path, run_id: str, action: str = "inspect") -> dict[str, Any]:
    """Inspect or request cancellation of one local script."""
    store = Store(root)
    run = store.get(run_id)
    if run["state"] in TERMINAL:
        return run
    directory = store.directory(run_id)
    if run["state"] == "running":
        with (directory / "worker.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                pass
            else:
                # Re-read under the lock: the worker may have just completed.
                current = store.get(run_id)
                if current["state"] == "running":
                    return store.update(
                        run_id,
                        state="unknown",
                        error="Script supervisor exited; inspect local effects",
                    )
                return current
    if action == "cancel":
        (directory / "cancel").touch(mode=0o600)
        return {**run, "cancellation_requested": True}

    return run


def exit_code(run: dict[str, Any]) -> int:
    """Map final results to stable CLI exit codes."""
    return {"succeeded": 0, "failed": 1, "cancelled": 130, "timed-out": 124, "unknown": 3}.get(
        run.get("state", ""), 0
    )


# @forge:code
# id: dispatch_reserved_run
# name: Dispatch Reserved Run
# description: Execute a selected local script once with process-group cancellation
#   and bounded runtime.
# component: component:cli_runner
# symbol: execute
# @forge:end

# @forge:entity_shape
# entity: entity:execution_run
# definition:
#   fields:
#   - name: id
#     "type": string
#     required: true
#   - name: operation
#     "type": string
#     required: true
#   - name: state
#     "type": string
#     required: true
#   - name: repository_id
#     "type": string
#     required: true
#   - name: script
#     "type": string
#     required: true
#   - name: script_digest
#     "type": string
#     required: true
#   - name: invocation_digest
#     "type": string
#     required: true
#   - name: created_at
#     "type": datetime
#     required: true
#   - name: updated_at
#     "type": datetime
#     required: true
# @forge:end

# @forge:data_structure
# id: execution_result
# name: Execution Result
# description: Customer script result with run/source/target identity, native reports and artifact
#   paths.
# component: component:cli_runner
# kind: response
# definition:
#   document: contracts/execution/result.schema.json
# @forge:end

# @forge:flow
# id: execute_project_operation
# name: Execute Project Operation
# description: Launch one explicit local script and collect optional evidence.
# level: component
# scope: container:workbench_cli
# trigger:
#   description: Developer selects a project script.
# inputs: []
# outcomes:
# - Local process status, logs and optional validated evidence.
# steps:
# - id: resolve
#   name: Resolve
#   description: Select one contained script and validate inputs.
#   performs: component:cli_discovery
#   inputs: []
#   outputs: []
#   code: [code:resolve_cli_operation]
#   next:
#   - step: reserve
# - id: reserve
#   name: Record invocation
#   description: Deduplicate explicit request identity and record source metadata.
#   performs: component:cli_runner
#   inputs: []
#   outputs: []
#   code: [code:execute_cli_operation]
#   next:
#   - step: dispatch
# - id: dispatch
#   name: Run script
#   description: Run local Bash with timeout and cancellation.
#   performs: component:cli_runner
#   inputs: []
#   outputs: []
#   code: [code:dispatch_reserved_run]
#   next:
#   - step: collect
# - id: collect
#   name: Read optional evidence
#   description: Validate any supplied structured evidence without inventing missing results.
#   performs: component:cli_runner
#   inputs: []
#   outputs: []
#   code: [code:validate_run_evidence]
#   next:
#   - step: persist
# - id: persist
#   name: Record completion
#   description: Preserve process result and any validated evidence in local history.
#   performs: component:cli_run_store
#   inputs: []
#   outputs: []
#   code: [code:persist_cli_runs]
#   next: []
# @forge:end
