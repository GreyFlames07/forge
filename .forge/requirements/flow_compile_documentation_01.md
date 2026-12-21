---
id: flow_compile_documentation_01
name: Compile documentation reports invalid source and recovers
statement: The real model CLI rejects an invalid symbol, then emits and persists a clean snapshot
  after repair.
applies_to:
- flow:compile_documentation
- flow:compile_documentation/step:compile
acceptance_criteria:
- id: flow_compile_documentation_01_behavior
  description: The real model CLI rejects an invalid symbol, then emits and persists a clean
    snapshot after repair.
  verification:
    required:
    - type: system.happy
      environment: live
    - type: system.negative
      environment: live
    - type: system.persisted_outcome
      environment: live
---
