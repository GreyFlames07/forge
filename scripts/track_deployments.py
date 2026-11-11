"""Launch local Forge targets and persist bounded, credential-free deployment evidence."""

import argparse
import fcntl
import json
import os
import signal
import socket
import subprocess
import time
import uuid
from pathlib import Path
from typing import Any

from forge_cli.monitoring import now, observe_model, private_directory, probe, write_record

ROOT = Path(__file__).resolve().parents[1]
TARGETS = {
    "dashboard": {
        "containers": ["container:dashboard_browser", "container:workbench_cli"],
        "ports": [4174],
        "check_containers": [
            ["container:dashboard_browser"],
            ["container:workbench_cli"],
        ],
        "checks": ["http://127.0.0.1:4174/", "http://127.0.0.1:4174/forge-model.json"],
        "command": [
            "npm",
            "--prefix",
            "apps/dashboard",
            "run",
            "dev",
            "--",
            "--port",
            "4174",
            "--strictPort",
        ],
    },
    "commercial": {
        "containers": ["container:commercial_browser", "container:commercial_api"],
        "ports": [4173, 4175],
        "check_containers": [
            ["container:commercial_browser"],
            ["container:commercial_api"],
        ],
        "checks": ["http://127.0.0.1:4173/", "http://127.0.0.1:4175/readyz"],
        "command": ["npm", "--prefix", "apps/marketing", "run", "dev:local"],
    },
}


class DeploymentInterrupted(Exception):
    """Abort startup without being mistaken for a failed network check."""


def source_identity(root: Path) -> dict[str, str | None]:
    """Capture source revision and dirty state; a dirty checkout has no asserted artifact digest."""

    def git(*args: str) -> bytes:
        return subprocess.check_output(["git", *args], cwd=root, stderr=subprocess.DEVNULL)

    try:
        revision = git("rev-parse", "HEAD").decode().strip()
        dirty = git("status", "--porcelain", "--untracked-files=normal")
        return {
            "revision": revision,
            "tree_state": "dirty" if dirty else "clean",
            "working_tree_digest": None,
        }
    except subprocess.CalledProcessError:
        return {"revision": None, "tree_state": "unknown", "working_tree_digest": None}


# @forge:code
# id: track_local_deployment
# name: Track Local Deployment
# description: Launch fixed local targets, reject occupied ports, capture bounded readiness
#   observations and persist source-bound results without recording credentials.
# component: component:repository_release_tools
# symbol: track
# @forge:end
def _track(root: Path, target: str, action: str, wait_seconds: float = 45) -> dict[str, Any]:
    """Deploy a fixed target or observe existing endpoints without claiming their revision."""
    config = TARGETS[target]
    record: dict[str, Any] = {
        "schema_version": "1.0.0",
        "id": str(uuid.uuid4()),
        "environment": "local",
        "target": target,
        "containers": config["containers"],
        "action": action,
        "started_at": now(),
        "state": "running",
        "checks": [],
    }
    child = None
    if action == "deploy":
        record["source"] = source_identity(root)
    write_record(root, record)
    try:
        if action == "deploy":
            for port in config["ports"]:
                with socket.socket() as connection:
                    connection.settimeout(0.3)
                    if connection.connect_ex(("127.0.0.1", port)) == 0:
                        raise ValueError(
                            "Target port is occupied; use observe for an existing service"
                        )
            log = private_directory(root) / (record["id"] + ".log")
            with log.open("x") as stream:
                os.chmod(log, 0o600)
                child = subprocess.Popen(
                    config["command"],
                    cwd=root,
                    stdout=stream,
                    stderr=stream,
                    start_new_session=True,
                )
            record["pid"] = child.pid
        deadline = time.monotonic() + wait_seconds
        while True:
            record["checks"] = [
                {
                    "url": url,
                    "health": probe(url),
                    "checked_at": now(),
                    "containers": config.get(
                        "check_containers",
                        [config["containers"]] * len(config["checks"]),
                    )[index],
                }
                for index, url in enumerate(config["checks"])
            ]
            if (root / ".forge/containers.yaml").exists():
                record["checks"] = observe_model(
                    root, "local", containers=config["containers"], persist=False
                )["checks"]
                observed_containers = {
                    cid for check in record["checks"] for cid in check["containers"]
                }
                if observed_containers != set(config["containers"]):
                    raise ValueError("Every deployment target needs a declared monitoring check")
            healthy = bool(record["checks"]) and all(
                check["health"] == "healthy" for check in record["checks"]
            )
            if (
                action == "observe"
                or healthy
                or time.monotonic() >= deadline
                or (child and child.poll() is not None)
            ):
                break
            time.sleep(0.5)
        if child and child.poll() is not None:
            healthy = False
        record["state"] = (
            "observed" if action == "observe" else "succeeded" if healthy else "failed"
        )
        if record["state"] == "failed":
            record["message"] = "Target did not pass readiness checks; inspect the private run log."
    except (OSError, ValueError, DeploymentInterrupted) as error:
        record["state"] = "failed"
        record["message"] = (
            str(error) if isinstance(error, ValueError) else "Could not launch target"
        )
    finally:
        if child and record["state"] != "succeeded":
            try:
                os.killpg(child.pid, signal.SIGTERM)
                child.wait(timeout=5)
            except ProcessLookupError:
                pass
            except subprocess.TimeoutExpired:
                os.killpg(child.pid, signal.SIGKILL)
                child.wait()
        record["completed_at"] = now()
        write_record(root, record)
    return record


def track(root: Path, target: str, action: str, wait_seconds: float = 45) -> dict[str, Any]:
    """Serialize direct invocations as well as Forge-run deployments of one target."""
    if target not in TARGETS or action not in ("deploy", "observe"):
        raise ValueError("Unknown target or action")
    lock = private_directory(root) / (target + ".lock")
    if lock.is_symlink():
        raise ValueError("Unsafe lock path")
    with lock.open("a") as stream:
        os.chmod(lock, 0o600)
        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return _track(root, target, action, wait_seconds)


def main() -> int:
    """Run a configured target and optionally emit the canonical Forge script result."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["deploy", "observe"])
    parser.add_argument("--target", choices=[*TARGETS, "model"])
    parser.add_argument("--environment", default=None)
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    run = (
        json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
        if os.environ.get("FORGE_INPUT")
        else None
    )
    if run and args.root.resolve() != ROOT:
        parser.error("Forge-run observations must use the current repository")
    if args.root != ROOT and args.target != "model":
        parser.error("Custom roots support model observations only")
    target = args.target or (run or {}).get("inputs", {}).get("target", "dashboard")
    if target not in (*TARGETS, "model"):
        parser.error("Unknown deployment target")
    if run and run.get("target_deployment"):
        parser.error("This local adapter does not target an existing deployment ID")
    environment = args.environment or (run or {}).get("environment", "local")
    if run and args.environment and args.environment != run["environment"]:
        parser.error("Environment must match the Forge run")
    if target == "model" and args.action != "observe":
        parser.error("Model checks only support observe")
    if target != "model" and environment != "local":
        parser.error("This adapter supports only the local environment")

    def interrupted(signum: int, frame: Any) -> None:
        raise DeploymentInterrupted("Deployment tracking interrupted")

    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    record = (
        observe_model(args.root.resolve(), environment)
        if target == "model"
        else track(ROOT, target, args.action)
    )
    healthy = bool(record["checks"]) and all(
        check["health"] == "healthy" for check in record["checks"]
    )
    succeeded = record["state"] == "succeeded" or (record["state"] == "observed" and healthy)
    if run:
        result = {
            "schema_version": "1.0.0",
            "run_id": run["id"],
            "repository_id": run["repository_id"],
            "environment": run["environment"],
            "actual_sha": run["source"]["actual_sha"],
            "working_tree_digest": run["source"].get("working_tree_digest"),
            "state": "succeeded" if succeeded else "failed",
        }
        if args.action == "deploy":
            result["deployment"] = {
                "id": record["id"],
                "health": "healthy" if healthy else "unhealthy",
            }
        artifact = Path(os.environ["FORGE_OUTPUT_DIR"]) / "deployment.json"
        artifact.write_text(json.dumps(record))
        result["artifacts"] = ["deployment.json"]
        Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
    print(
        json.dumps(
            {
                "id": record["id"],
                "target": target,
                "state": record["state"],
                "health": "healthy" if healthy else "unhealthy",
            }
        )
    )
    return 0 if succeeded else 1


if __name__ == "__main__":
    raise SystemExit(main())
