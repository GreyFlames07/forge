---
id: knowledge_access
name: Knowledge access
applies_to:
- system:forge_workspace
requirements:
- id: project_isolation
  name: Tenant Isolation
  statement: A member cannot read another project's knowledge documents.
  category: security
  applies_to:
  - component:knowledge_repository
  acceptance_criteria:
  - id: prevent_cross_project_access
    description: Deny a different project without returning note contents.
  - id: allow_owned_document
    description: Return the requested note when its project matches.
---
# Knowledge access

Project ownership is enforced at the storage boundary.
