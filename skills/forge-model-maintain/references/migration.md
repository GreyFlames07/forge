# Preservation-first migration

Use for Forge authored formats, source annotations, snapshots and managed resources, not application database migrations.

1. Inspect installed/target versions, Git status, `.forge/`, legacy `forge/`, settings/model descriptors, IDs, references, extensions and skill edits. Inventory what must survive and establish a recoverable copy or authorised Git checkpoint without discarding unrelated changes.
2. Identify the exact supported mapping. Generated snapshot 1.0 to 1.1 migration has a deterministic helper; this does not imply that every old authored project format has an automatic converter. Inspect installed `forge-model migrate --help` for the supported snapshot invocation. Missing source fingerprints stay unavailable, not fabricated.
3. For authored migrations, explain source/target records, ownership changes, deprecated fields and unresolved intent. Map IDs/links/history explicitly, preserving customer content and unknown extensions. Ask only for consequential mapping decisions that evidence cannot establish.
4. Preview changes in an isolated copy where practical. Do not initialise over competing roots. Update source-owned annotations and linked documents with the owning records; keep runtime logs out of authored files.
5. Validate the target model and compare the preservation inventory, stable IDs, references, decisions, extensions and native project behaviour. Report unsupported/dropped information explicitly. Schema validity alone is not proof of preservation.
6. Make the target root authoritative only when preservation is established and the cutover is authorised. Do not delete the legacy root until the user accepts preservation evidence. Keep rollback instructions with the migration result.
7. Managed skill updates use `forge update skills --dry-run` and conflict reporting. The old forge-migrate/forge-operations entry points are compatibility redirects to maintain/devops, not additional authorities. Do not delete custom copies automatically.
