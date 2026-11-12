"""Bind a checkout to an authoritative project with durable retry identity."""

import uuid
from pathlib import Path
from typing import Any

from . import services
from .common import CliError, home, read_object, safe, write_private


def bind_project(
    root: Path, organization: str | None, project_id: str | None, name: str | None
) -> dict[str, Any]:
    """Verify a committed binding or create exactly one project for a saved request key."""
    import fcntl

    settings_path = safe(root, ".forge/settings.json")
    lock_path = safe(root, ".forge/local/project-binding.lock")
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        settings = read_object(settings_path)
        existing = settings.get("projectId")
        if existing and project_id and existing != project_id:
            raise CliError("Project already bound; explicitly remove its binding before relinking")
        target = existing or project_id
        if target:
            try:
                target = str(uuid.UUID(target))
            except (ValueError, TypeError, AttributeError) as exc:
                raise CliError("Invalid project UUID") from exc
            result = services.api("/projects/" + target)
            if result.get("id") != target or (
                organization and result.get("organizationId") != organization
            ):
                raise CliError("Project identity or organisation mismatch")
            if name and result.get("name") != name:
                raise CliError(
                    "Already linked to a different project name; init does not rename it"
                )
        else:
            account = (
                read_object(home() / "account.json") if (home() / "account.json").exists() else {}
            )
            selected = organization or account.get("organization")
            workspace = services.choose_workspace(
                services.api("/workspaces")["workspaces"], selected
            )
            request_path = safe(root, ".forge/local/project-create.json")
            pending = (
                read_object(request_path)
                if request_path.exists()
                else {
                    "organization": workspace["id"],
                    "name": name or root.name,
                    "requestId": str(uuid.uuid4()),
                }
            )
            if pending["organization"] != workspace["id"] or (name and pending["name"] != name):
                raise CliError("Project creation pending; retry its original organisation and name")
            write_private(request_path, pending)  # Commit before any mutating request.
            result = services.api(
                "/workspaces/" + workspace["id"] + "/projects",
                {"name": pending["name"], "requestId": pending["requestId"]},
            )
            try:
                target = str(uuid.UUID(result["id"]))
            except (KeyError, ValueError, TypeError, AttributeError) as exc:
                raise CliError("Invalid server project identity") from exc
        settings["projectId"] = target
        settings.pop("localId", None)
        write_private(settings_path, settings)
        safe(root, ".forge/local/project-create.json").unlink(missing_ok=True)
        return {"projectId": target, "name": result.get("name")}


# @forge:code
# id: bind_cli_project
# name: Bind Cli Project
# description: Lock checkout binding, persist a creation request before API calls and atomically
#   save the verified project UUID.
# component: component:cli_project
# @forge:end

# @forge:entity_shape
# entity: entity:local_project_binding
# definition:
#   document: packages/model/schemas/model.schema.json
#   anchor: /$defs/project_settings
# @forge:end

# @forge:storage
# id: project_binding_file
# name: Project Binding File
# description: Observed persistence used by local project binding.
# entity: entity:local_project_binding
# owner: component:cli_project
# store: container:workbench_cli
# kind: filesystem
# location:
#   path: .forge/settings.json
# access_patterns:
# - Lock concurrent binding and persist request identity before remote creation.
# - Atomically replace verified project settings; denied requests preserve prior identity.
# @forge:end
