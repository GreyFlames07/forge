---
id: individual_file_authoring
name: Independently readable model records
statement: Store containers, container flows, entities, decisions and requirements in independent
  files while preserving canonical relationships and backward-compatible reads. Provide bounded,
  explainable agent discovery with explicit expansion.
acceptance_criteria:
- id: individual_files_preserve_model
  description: Migrating valid aggregate authoring retains the exact canonical model, IDs,
    scope inheritance, references, source locations and historical Git readability.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: layout_migration_safety
  description: Migration previews do not write; applying requires unchanged input, refuses
    destination conflicts, backs up original bytes and rolls back application failures.
  verification:
    required:
    - type: unit.negative
      environment: isolated
- id: compact_agent_discovery
  description: Native CLI discovery returns bounded source pointers, relevant requirements
    and decisions with explanations, reports missing/truncated results and expands a selected
    record without dumping unrelated document bodies.
  verification:
    required:
    - type: unit.happy
      environment: isolated
    - type: system.happy
      environment: live
---
