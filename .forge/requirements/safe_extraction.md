---
id: safe_extraction
name: Safe Extraction
statement: Read repository model data without executing customer code or escaping the repository.
category: security
acceptance_criteria:
- id: no_execution
  description: Customer module code is never executed during extraction.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: bounded_paths
  description: Reject path traversal and symlink source escape.
  verification:
    required:
    - type: unit.negative
      environment: isolated
---
