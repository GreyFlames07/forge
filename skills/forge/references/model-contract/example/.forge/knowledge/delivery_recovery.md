---
id: delivery_recovery
name: ValidationJob recovery
kind: runbook
relates_to:
- flow:refresh_context
- flow:archive_export
- requirement:bounded_validation
---
# Target delivery recovery

This procedure applies to a future integrated deployment. There is no running
worker in this fixture. Identify the job and project without logging content.
Inspect whether the failure is transient, permanent or ambiguous after a timeout.
Check the provider using the idempotency key before retrying an ambiguous result.
Never reset accepted work blindly. Retain terminal failures for review and replay
only after confirming scope, credentials, destination and duplication risk.
