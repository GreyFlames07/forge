---
id: flow_compile_model_pipeline_02
name: Compile pipeline preserves source without executing it
statement: Crawling emits deterministic source evidence without executing source and rejects
  a broken symbol anchor.
applies_to:
- flow:compile_model_pipeline
- flow:compile_model_pipeline/step:read
- flow:compile_model_pipeline/step:extract
- flow:compile_model_pipeline/step:validate
- flow:compile_model_pipeline/step:emit
acceptance_criteria:
- id: flow_compile_model_pipeline_02_behavior
  description: Crawling emits deterministic source evidence without executing source and rejects
    a broken symbol anchor.
  verification:
    required:
    - type: system.happy
      environment: live
    - type: system.negative
      environment: live
    - type: system.persisted_outcome
      environment: live
---
