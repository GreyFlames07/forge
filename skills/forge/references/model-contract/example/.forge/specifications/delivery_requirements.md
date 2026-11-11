---
id: delivery_requirements
name: Delivery requirements
applies_to:
- container:worker
requirements:
- id: digest_isolation
  name: Digest isolation
  statement: Only published notes in the requested organization may enter a digest.
  category: security
  applies_to:
  - component:digest_policy
  acceptance_criteria:
  - id: digest_excludes_foreign
    description: Exclude foreign, draft and archived records.
  - id: digest_order
    description: Return a stable order and avoid mutating input records.
- id: bounded_delivery
  name: Bounded delivery
  statement: Retry transient delivery failures at most three times and keep terminal outcomes immutable.
  category: quality
  applies_to:
  - component:delivery_policy
  acceptance_criteria:
  - id: retry_limit
    description: The third unsuccessful attempt becomes failed.
  - id: accepted_terminal
    description: Provider acceptance becomes terminal and cannot be retried.
  - id: permanent_failure
    description: A permanent failure becomes failed on the first attempt.
  - id: delivery_scope
    description: Reject attempts to update another organization job.
- id: idempotent_exports
  name: Idempotent exports
  statement: Use organization, note ID and revision as the durable export identity.
  category: functional
  applies_to:
  - container:worker
  acceptance_criteria:
  - id: stable_export_identity
    description: Retrying an export does not create a second artifact for the same revision.
---
# Delivery requirements

Local helpers verify selection and attempt policy. Real SMTP/WebDAV delivery,
scheduling, job claiming, deduplication and durable retries are target obligations.
No credentials or external accounts are needed to execute this example.
