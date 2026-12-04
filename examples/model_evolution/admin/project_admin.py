"""Independent administrative surface used to exercise multi-container modeling."""

# @forge:component
# id: project_admin
# name: Note Admin
# description: Validate administrative project identifiers.
# container: container:administration
# responsibilities:
# - Reject empty project identifiers before administrative work.
# @forge:end


# @forge:code
# id: validate_project
# name: Validate Project
# description: Reject an empty project identifier.
# component: component:project_admin
# symbol: validate_project
# @forge:end
def validate_project(project: str) -> str:
    """Return a nonempty project identifier."""
    if not project.strip():
        raise ValueError("Project required")
    return project
