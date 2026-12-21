"""Explicit project-owned observation, agent and verification target configuration."""

from pathlib import Path
from typing import Any

from .common import CliError, config, digest, read_object, safe, validate_contract
from .file_records import locked, write


# @forge:code
# id: configure_maintenance_targets
# name: Configure maintenance targets
# description: Validate environment bindings and atomically toggle shared/isolated candidate
#   deployment without silently falling back or authorizing production writes.
# component: component:cli_project
# symbol: settings
# @forge:end
def settings(root: Path) -> dict[str, Any]:
    """Read explicit configuration; absence is disabled, never inferred production access."""
    path = safe(root, ".forge/maintenance.yaml")
    value: dict[str, Any] = (
        read_object(path)
        if path.exists()
        else {
            "version": 1,
            "enabled": False,
            "targets": {},
            "verification": {},
        }
    )
    validate_contract(value, "maintenance")
    operations = config(root).get("operations", {})
    controller = value.get("controller")
    if controller:
        if value["targets"] or value["verification"]:
            raise CliError("A controller cannot run alongside ordinary maintenance targets")
        if controller["environment"].lower() in {"prod", "production"}:
            raise CliError("A repository controller requires a nonproduction environment")
        if (
            operations.get(controller["operation"], {}).get("environment")
            != controller["environment"]
        ):
            raise CliError("Controller operation must bind its declared environment")
    for target in value["targets"].values():
        if target["verification"] not in value["verification"]:
            raise CliError("Unknown maintenance verification target")
        if operations.get(target["observe"], {}).get("environment") != target["environment"]:
            raise CliError("Observation operation must bind its declared environment")
    for profile in value["verification"].values():
        for role in ("regression", "verify"):
            if not profile["operations"][role].startswith("test/"):
                raise CliError("Regression and verification must use configured forge test scripts")
        if profile["environment"] in {v["environment"] for v in value["targets"].values()}:
            raise CliError("Verification and observed environments must be separate")
        if profile["environment"].lower() in {"prod", "production"}:
            raise CliError("Automatic verification cannot target production")
        for operation in profile["operations"].values():
            if operations.get(operation, {}).get("environment") != profile["environment"]:
                raise CliError("Verification operation must bind its declared environment")
    return value


def set_mode(root: Path, target: str, mode: str, expected_digest: str) -> dict[str, Any]:
    """Compare-and-swap a target mode; running jobs keep their captured identity."""
    if mode not in {"shared", "isolated"}:
        raise CliError("Choose shared or isolated deployment")
    with locked(safe(root, ".forge/local/maintenance-config")):
        value = settings(root)
        if digest(value) != expected_digest:
            raise CliError("Maintenance configuration changed; refresh before saving")
        if target not in value["verification"]:
            raise CliError("Unknown verification target")
        value["verification"][target]["mode"] = mode
        write(safe(root, ".forge/maintenance.yaml"), value)
    return {"settings": value, "digest": digest(value)}
