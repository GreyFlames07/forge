---
id: delivery_requirements
name: ValidationJob requirements
applies_to:
- container:worker
requirements:
- id: context_isolation
  name: Context isolation
  statement: Only published knowledge documents in the requested project may enter a context.
  category: security
  applies_to:
  - component:context_policy
  acceptance_criteria:
  - id: context_excludes_foreign
    description: Exclude foreign, draft and archived records.
  - id: context_order
    description: Return a stable order and avoid mutating input records.
- id: bounded_validation
  name: Bounded delivery
  statement: Retry transient delivery failures at most three times and keep terminal outcomes immutable.
  category: quality
  applies_to:
  - component:validation_policy
  acceptance_criteria:
  - id: retry_limit
    description: The third unsuccessful attempt becomes failed.
  - id: accepted_terminal
    description: Provider acceptance becomes terminal and cannot be retried.
  - id: permanent_failure
    description: A permanent failure becomes failed on the first attempt.
  - id: validation_scope
    description: Reject attempts to update another project job.
- id: idempotent_exports
  name: Idempotent exports
  statement: Use project, note ID and revision as the durable export identity.
  category: functional
  applies_to:
  - container:worker
  acceptance_criteria:
  - id: stable_export_identity
    description: Retrying an export does not create a second artifact for the same revision.
---
# ValidationJob requirements

Local helpers verify selection and attempt policy. Real native verification CLI/local artifact storage delivery,
scheduling, job claiming, deduplication and durable retries are target obligations.
No credentials or external accounts are needed to execute this example.
