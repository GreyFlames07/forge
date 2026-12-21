---
id: flow_inspect_system_context_03
name: Local preview exports the forge self-model instead of the bundled example
statement: Chromium requests the real local exporter, checks Forge identity and source content,
  and renders the system.
applies_to:
- flow:inspect_system_context
- flow:inspect_system_context/step:request
- flow:inspect_system_context/step:export
- flow:inspect_system_context/step:inspect
acceptance_criteria:
- id: flow_inspect_system_context_03_behavior
  description: Chromium requests the real local exporter, checks Forge identity and source
    content, and renders the system.
  verification:
    required:
    - type: system.happy
      environment: live
---
