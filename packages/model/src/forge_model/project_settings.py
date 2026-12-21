"""Read the single JSON project descriptor, with legacy YAML compatibility."""

import json
from typing import Any

from .schema import schema_errors
from .source import ModelInputError, Repository, parse_yaml


def project_record(repository: Repository) -> dict[str, Any]:
    """Translate machine-managed settings into the stable model snapshot contract."""
    if not repository.exists(".forge/settings.json"):
        value = parse_yaml(repository.read(".forge/project.yaml"))
    else:
        text = repository.read(".forge/settings.json")
        try:
            json.loads(text)
        except ValueError as exc:
            raise ModelInputError("settings.json must contain JSON") from exc
        settings = parse_yaml(text)
        errors = schema_errors(settings, "project_settings")
        if errors:
            raise ModelInputError("project_settings: " + "; ".join(errors))
        project_id = settings.get("projectId")
        model = settings["model"]
        value = {
            "schema_version": "1.0.0",
            **model,
            "repository_id": ("project_" + project_id.replace("-", "_"))
            if project_id
            else settings.get("localId"),
        }
        if repository.exists(".forge/project.yaml"):
            legacy = parse_yaml(repository.read(".forge/project.yaml"))
            if legacy != value:
                raise ModelInputError(
                    "Conflicting settings.json and project.yaml; resolve migration"
                )
    errors = schema_errors(value, "project")
    if errors:
        raise ModelInputError("project: " + "; ".join(errors))
    return dict(value)


# @forge:code
# id: read_model_project_settings
# name: Read Model Project Settings
# description: Validate settings and reconcile the compatibility descriptor without
#   inventing project identity.
# component: component:model_engine
# verification:
#   required: []
# @forge:end
