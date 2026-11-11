# Application and database migrations

This is distinct from migrating Forge model formats in model-maintain. Architect defines compatibility and data semantics; build implements migrations and transitional behaviour; test verifies preservation; devops controls rollout and recovery.

## Plan compatibility and preservation

Inventory affected schema/data, dependent applications/jobs/clients, volume, traffic, ownership and retention constraints. Define invariants before transformation: which records, relationships, permissions and values must survive, how invalid/duplicate records are handled, and what cannot be reversed. Establish a representative rehearsal dataset without exposing customer data.

Prefer expand/migrate/contract when old and new versions coexist: add compatible structures, deploy compatible reads/writes, backfill, verify, switch consumers, and remove old structures only after the compatibility window. Do not assume every change needs dual writes; if used, specify reconciliation and failure behaviour. Assess table locks, index creation, transaction duration, disk growth and deployment ordering using the actual database/platform capabilities.

Specify restartability and concurrency: durable progress, deterministic batches, safe retries, handling writes during backfill, and prevention of duplicate migration execution. An ORM-generated migration or successful empty-database apply does not prove safe upgrades.

## Implement and rehearse

Test from the supported prior version with representative populated data, including boundary/corrupt cases justified by the existing system. Verify invariants through readback and relevant application behaviour; counts alone miss altered relationships or permissions. Exercise interruption/restart and mixed-version behaviour where applicable. Preserve transformation failures for diagnosis instead of silently dropping rows.

Compare the actual migration plan with expected locks/runtime/resource use. Rehearse restore or forward recovery in an isolated target when material. A backup job succeeding does not prove the backup can restore the affected data within the required window.

## Roll out and recover

Before execution establish the exact target/version, authorised maintenance window, tested artifact, backup/recovery point, monitoring, abort thresholds and rollback limits. Route the operation through the existing CLI script contract, with explicit environment and mutation policy. Reconcile external state after interruption before retrying.

Distinguish reverting application code, reversing schema, restoring data and applying a forward fix. Restore may lose intervening writes; dropping a column may be irreversible. Explain those consequences before the relevant action, and use existing authorisation rather than imposing an unrelated approval ceremony.

After execution verify data invariants, application journeys, access boundaries and operational health on the actual target. Keep the migration record and update affected storage/structure/lifecycle descriptions and runbooks. Do not mark data preservation verified from a code-zero command alone.
