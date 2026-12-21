---
id: source_design_integrity
name: Source design integrity
statement: Preserve repository-wide source identity and check declared dependency boundaries
  with native syntax tools.
acceptance_criteria:
- id: repository_inventory
  description: Out-of-root additions, edits, deletion and renames are visible in source comparison;
    ignored private runtime state is excluded.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: native_source_contracts
  description: Native AST and compiler failures identify invalid symbols and incompatible
    types.
  verification:
    required:
    - type: contract.provider
      environment: isolated
    - type: contract.error
      environment: isolated
- id: declared_dependency_boundaries
  description: Inspect real imports and reject forbidden dependencies without matching strings
    or comments.
  verification:
    required:
    - type: unit.happy
      environment: isolated
    - type: unit.negative
      environment: isolated
---
