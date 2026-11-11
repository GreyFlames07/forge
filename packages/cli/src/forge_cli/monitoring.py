"""Portable declared HTTP observations invoked by customer project scripts."""

import argparse
import hashlib
import json
import os
import time
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener

from forge_model.schema import load_schema

from .common import CliError, config, read_object, safe


class NoRedirect(HTTPRedirectHandler):
    """Never forward readiness probes to another service."""

    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


def now() -> str:
    """Return an explicit UTC observation timestamp."""
    return datetime.now(UTC).isoformat()


def probe(url: str, expect: dict[str, Any] | None = None) -> str:
    """Check an explicitly configured URL without proxies, redirects or body capture."""
    try:
        with build_opener(ProxyHandler({}), NoRedirect()).open(url, timeout=2) as response:
            expected = expect or {}
            if response.status != expected.get("status", 200):
                return "unhealthy"
            if "json" in expected:
                body = response.read(65_537)
                if len(body) > 65_536:
                    return "unhealthy"
                actual = json.loads(body)
                if not isinstance(actual, dict) or any(
                    key not in actual
                    or type(actual[key]) is not type(value)
                    or actual[key] != value
                    for key, value in expected["json"].items()
                ):
                    return "unhealthy"
            return "healthy"
    except (URLError, OSError, TimeoutError, ValueError, UnicodeError):
        return "unhealthy"


# @forge:code
# id: observe_declared_monitoring
# name: Observe Declared HTTP Monitoring
# description: Validate environment-scoped checks and record expiring HTTP observations
#   without launching services.
# component: component:cli_runner
# symbol: observe_model
# @forge:end
def observe_model(
    root: Path,
    environment: str,
    containers: list[str] | None = None,
    persist: bool = True,
) -> dict[str, Any]:
    """Observe explicitly declared HTTP checks without launching or attributing services."""
    from jsonschema import Draft202012Validator

    schema = load_schema()
    validator = Draft202012Validator({"$ref": "#/$defs/deployment", "$defs": schema["$defs"]})
    document = read_object(safe(root, ".forge/containers.yaml"))
    pending: list[tuple[str, str, dict[str, Any]]] = []
    for container in document.get("containers", []):
        if containers is not None and "container:" + container["id"] not in containers:
            continue
        for deployment in container.get("deployment", []):
            if deployment.get("environment") != environment or "monitoring" not in deployment:
                continue
            if not validator.is_valid(deployment):
                raise ValueError("Invalid monitoring declaration")
            endpoint = deployment["endpoint"]
            parsed = urlsplit(endpoint)
            _ = parsed.port  # Reject malformed and out-of-range ports before any probes.
            if (
                not parsed.hostname
                or parsed.username
                or parsed.password
                or parsed.query
                or parsed.fragment
                or parsed.path not in ("", "/")
            ):
                raise ValueError("Monitoring endpoint must be a credential-free HTTP(S) origin")
            checks = deployment["monitoring"]["checks"]
            if len({check["id"] for check in checks}) != len(checks):
                raise ValueError("Monitoring check IDs must be unique within a deployment")
            for check in checks:
                pending.append(
                    (
                        "container:" + container["id"],
                        endpoint.rstrip("/") + check["path"],
                        check,
                    )
                )
    if not pending:
        raise ValueError("No HTTP monitoring checks declared for this environment")
    if len(pending) > 20:
        raise ValueError("This observer supports at most 20 checks per invocation")
    record: dict[str, Any] = {
        "schema_version": "1.0.0",
        "id": str(uuid.uuid4()),
        "environment": environment,
        "target": "model",
        "action": "observe",
        "containers": sorted({item[0] for item in pending}),
        "state": "observed",
        "started_at": now(),
        "checks": [],
    }
    for container_id, url, check in pending:
        start = time.monotonic()
        health = probe(url, check["expect"]) if "expect" in check else probe(url)
        fingerprint = hashlib.sha256(
            json.dumps(
                [container_id, environment, url, check],
                sort_keys=True,
                separators=(",", ":"),
            ).encode()
        ).hexdigest()
        observed = datetime.now(UTC)
        record["checks"].append(
            {
                "id": check["id"],
                "configuration": check,
                "fingerprint": fingerprint,
                "observer": "customer-runner",
                "containers": [container_id],
                "url": url,
                "health": health,
                "checked_at": observed.isoformat(),
                "expires_at": (
                    observed + timedelta(seconds=check["stale_after_seconds"])
                ).isoformat(),
                "duration_ms": round((time.monotonic() - start) * 1000),
            }
        )
    record["completed_at"] = now()
    if persist:
        write_record(root, record)
    return record


def private_directory(root: Path) -> Path:
    """Create the local evidence directory without following repository symlinks."""
    directory = root
    for part in (".forge", "local", "deployments"):
        directory /= part
        if directory.is_symlink():
            raise ValueError("Deployment evidence path must not contain symlinks")
        directory.mkdir(exist_ok=True, mode=0o700)
    return directory


def write_record(root: Path, record: dict[str, Any]) -> None:
    """Atomically save one run; no logs or environment values enter the record."""
    directory = private_directory(root)
    path = directory / (record["id"] + ".json")
    temporary = directory / (record["id"] + ".tmp")
    with temporary.open("x") as stream:
        os.chmod(temporary, 0o600)
        json.dump(record, stream)
    temporary.replace(path)


# @forge:code
# id: run_project_observation
# name: Run Project Observation
# description: Dispatch only the project observation script with a fixed root and environment.
# component: component:cli_dashboard
# symbol: run_project
# @forge:end
def observation_plan(root: Path, environment: str) -> tuple[dict[str, Any], Any]:
    """Resolve the configured environment through the same discovery contract as CLI."""
    from .discovery import resolve
    from .main import parser

    matches = [
        key
        for key, settings in config(root).get("operations", {}).items()
        if (key == "observe" or key.startswith("observe/"))
        and settings.get("environment") == environment
    ]
    if len(matches) != 1:
        raise CliError("Configure exactly one observe operation for environment " + environment)
    args = parser().parse_args(["run", "observe"])
    args.selectors = matches[0].split("/")[1:]
    args.script_args = []
    plan = resolve(root, args)
    return plan, args


def run_project(root: Path, environment: str) -> bool:
    """Submit the same validated, durable operation as forge run observe --selector."""
    from .execution import submit

    plan, args = observation_plan(root, environment)
    run = submit(root, plan, args)
    if not run.get("result"):
        raise CliError(run.get("error", "Observation did not produce a valid result"))
    return run["state"] == "succeeded"


def main() -> int:
    """Observe the current customer project or dispatch its installed entry point."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--environment")
    parser.add_argument("--project-script", action="store_true")
    args = parser.parse_args()
    root = args.root.resolve()
    run = read_object(Path(os.environ["FORGE_INPUT"])) if os.environ.get("FORGE_INPUT") else None
    environment = args.environment or (run or {}).get("environment") or "local"
    selected = os.environ.get("FORGE_OBSERVATION_ENVIRONMENT")
    if selected and environment != selected:
        raise CliError("Observer script environment does not match the dashboard selection")
    if run and args.environment and environment != run["environment"]:
        raise CliError("Environment must match the Forge run")
    if run and run.get("target_deployment"):
        raise CliError("Observations target an environment, not a deployment ID")
    if args.project_script:
        healthy = run_project(root, environment)
        print(json.dumps({"state": "observed", "health": "healthy" if healthy else "unhealthy"}))
        return 0 if healthy else 1
    record = observe_model(root, environment)
    healthy = all(check["health"] == "healthy" for check in record["checks"])
    if run:
        artifact = Path(os.environ["FORGE_OUTPUT_DIR"]) / "deployment.json"
        artifact.write_text(json.dumps(record))
        result = {
            "schema_version": "1.0.0",
            "run_id": run["id"],
            "repository_id": run["repository_id"],
            "environment": run["environment"],
            "actual_sha": run["source"]["actual_sha"],
            "working_tree_digest": run["source"].get("working_tree_digest"),
            "state": "succeeded" if healthy else "failed",
            "artifacts": ["deployment.json"],
        }
        Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
    print(
        json.dumps(
            {
                "id": record["id"],
                "state": "observed",
                "health": "healthy" if healthy else "unhealthy",
            }
        )
    )
    return 0 if run or healthy else 1


if __name__ == "__main__":
    raise SystemExit(main())
