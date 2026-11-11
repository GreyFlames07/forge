"""Independent administrative surface used to exercise multi-container modeling."""

# @forge:component
# id: note_admin
# name: Note Admin
# description: Validate administrative organization identifiers.
# container: container:administration
# responsibilities:
# - Reject empty organization identifiers before administrative work.
# @forge:end

# @forge:code
# id: validate_organization
# name: Validate Organization
# description: Reject an empty organization identifier.
# component: component:note_admin
# symbol: validate_organization
# @forge:end
def validate_organization(organization: str) -> str:
    """Return a nonempty organization identifier."""
    if not organization.strip():
        raise ValueError("Organization required")
    return organization
