---
id: validate_records
name: Validate Records
statement: Reject malformed records and broken live relationships while preserving authored
  data.
acceptance_criteria:
- id: schema_integrity
  description: Every public schema has positive/negative fixtures and unsupported core versions
    fail.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: trace_integrity
  description: Derive test-to-criterion reverse navigation from only test-owned links.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: history_integrity
  description: A superseded decision resolves to the original relationship and target at the
    historical commit.
  verification:
    required:
    - type: unit.happy
      environment: isolated
---
