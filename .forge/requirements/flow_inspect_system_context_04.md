---
id: flow_inspect_system_context_04
name: Real model inspection retains context through a failed refresh and recovers
statement: A failed HTTP refresh retains the rendered model and a later successful refresh
  clears the error.
applies_to:
- flow:inspect_system_context
- flow:inspect_system_context/step:request
- flow:inspect_system_context/step:inspect
acceptance_criteria:
- id: flow_inspect_system_context_04_behavior
  description: A failed HTTP refresh retains the rendered model and a later successful refresh
    clears the error.
  verification:
    required:
    - type: system.negative
      environment: live
    - type: resilience.recovery
      environment: live
---
