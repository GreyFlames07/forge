# Operational correctness

Apply only where the feature exists. Derive observable criteria from product intent; numerical animation preferences are not mandatory correctness rules.

## Operational correctness

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| OPS01 | Critical data has backup/recovery procedures tied to agreed data-loss and recovery expectations. |
| OPS02 | Rehearse restoration and verify recovered data and application behaviour; a successful backup job is not restore evidence. |
| OPS03 | Public DNS does not reference abandoned resources another party can claim. |
| OPS04 | Deployment artifacts do not expose repository metadata, secrets or private files; source-map publication follows an explicit policy. |
| OPS05 | Production payment/refund checks use an explicitly authorised procedure, reconciliation and cleanup; checklist selection does not authorise real charges. |
| OPS06 | Operational retries preserve idempotency identity for the same logical request, reconcile uncertain provider state and use cross-host concurrency controls where necessary. A local lock is not distributed idempotency. |
