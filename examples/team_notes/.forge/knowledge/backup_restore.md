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

The local database is disposable memory. For a future file-backed deployment,
quiesce writes or use SQLite's online backup mechanism, encrypt the copy and test
restoration in an isolated environment. Verify organization counts, note revisions
and pending delivery identity before enabling workers. Restoring an old outbox
must not resend already accepted work without reconciliation.
