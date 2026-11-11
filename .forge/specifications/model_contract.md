---
id: model_contract
name: Model Contract
applies_to:
- system:forge_model
requirements:
- id: validate_records
  name: Validate Records
  statement: Reject malformed records and broken live relationships while preserving
    authored data.
  acceptance_criteria:
  - id: schema_integrity
    description: Every public schema has positive/negative fixtures and unsupported
      core versions fail.
  - id: trace_integrity
    description: Derive test-to-criterion reverse navigation from only test-owned
      links.
  - id: history_integrity
    description: A superseded decision resolves to the original relationship and target
      at the historical commit.
- id: freshness_propagation
  name: Freshness Propagation
  statement: Flag downstream review when upstream changes are newer than its update or review.
  acceptance_criteria:
  - id: upstream_review
    description: Follow transitive upstream dependencies and compare timezone-aware update times;
      later downstream edits do not count as reviews and unknown dates are never fabricated.
- id: model_navigation
  name: Model Navigation and Maintenance
  statement: Expose shared model queries and explicit source-bound maintenance through the CLI.
  acceptance_criteria:
  - id: model_queries
    description: Explain trace paths, compare revisions including implementation-only changes,
      retain deleted-item impact, and report unresolved review work.
  - id: model_maintenance
    description: Preview metadata changes, reject stale writes, and preserve explicit review
      rationale without claiming automatic semantic verification.
  - id: snapshot_compatibility
    description: Upgrade snapshot 1.0 to 1.1 without losing authored data or inventing file hashes.
- id: safe_extraction
  name: Safe Extraction
  statement: Read repository model data without executing customer code or escaping
    the repository.
  category: security
  acceptance_criteria:
  - id: no_execution
    description: Customer module code is never executed during extraction.
  - id: bounded_paths
    description: Reject path traversal and symlink source escape.
---
# Model contract

This specification scopes the implemented model tooling, not every Forge product.
