---
id: note_access
name: Note Access
applies_to:
- system:team_notes
requirements:
- id: tenant_isolation
  name: Tenant Isolation
  statement: A member cannot read another organization's notes.
  category: security
  applies_to:
  - component:note_repository
  acceptance_criteria:
  - id: prevent_cross_organization_access
    description: Deny a different organization without returning note contents.
  - id: allow_owned_note
    description: Return the requested note when its organization matches.
---
# Note access

Organization ownership is enforced at the storage boundary.
