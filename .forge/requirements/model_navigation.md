---
id: model_navigation
name: Model Navigation and Maintenance
statement: Expose shared model queries and explicit source-bound maintenance through the CLI.
acceptance_criteria:
- id: model_queries
  description: Explain trace paths, compare revisions including implementation-only changes,
    retain deleted-item impact, and report unresolved review work.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: model_maintenance
  description: Preview metadata changes, reject stale writes, and preserve explicit review
    rationale without claiming automatic semantic verification.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: snapshot_compatibility
  description: Upgrade snapshot 1.0 to 1.1 without losing authored data or inventing file
    hashes.
  verification:
    required:
    - type: unit.happy
      environment: isolated
---
