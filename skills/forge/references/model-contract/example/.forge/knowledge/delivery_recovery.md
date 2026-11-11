---
id: delivery_recovery
name: Delivery recovery
kind: runbook
relates_to:
- flow:daily_digest
- flow:archive_export
- requirement:bounded_delivery
---
# Target delivery recovery

This procedure applies to a future integrated deployment. There is no running
worker in this fixture. Identify the job and organization without logging content.
Inspect whether the failure is transient, permanent or ambiguous after a timeout.
Check the provider using the idempotency key before retrying an ambiguous result.
Never reset accepted work blindly. Retain terminal failures for review and replay
only after confirming scope, credentials, destination and duplication risk.
