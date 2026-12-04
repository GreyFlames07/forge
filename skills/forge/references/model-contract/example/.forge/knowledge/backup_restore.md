---
id: backup_restore
name: Backup and restore
kind: runbook
relates_to:
- container:database
- entity:note
- entity:delivery
---
# Target backup and restore

The executable knowledge index uses disposable JSON files. For a production Forge deployment,
quiesce writes or use atomic JSON snapshots, encrypt the copy and test
restoration in an isolated environment. Verify project counts, knowledge revisions
and pending delivery identity before enabling workers. Restoring an old outbox
must not resend already accepted work without reconciliation.
