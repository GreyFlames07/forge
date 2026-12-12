# Forge repository layout

## Ostire onboarding readiness — 9 December 2026

The current gates are in `.forge/knowledge/onboarding-readiness.md`; dated evidence
is recorded there by reference to the readiness report and private native logs.
Local onboarding, private remote-worker acceptance and public commercial launch are
separate gates. Historical scaffold and verification notes below retain their dates
and must not be read as current product status.

## Self-maintenance remedies — 30 November 2026

- [x] Record agreed scope, customer-owned CLI-agent runner, environment deployment-mode toggle, real verification and maintainer approval boundaries in `.forge/specifications/self_maintenance.md`.
- [x] Record existing implementation seams and dependency-ordered increments in `.forge/knowledge/self-maintenance-design.md`.
- [x] Correct stale JSON/SQLite, periodic-monitoring, retired remote-launch and execution-security guidance.
- [x] Bind queued scripts and candidate verification to actual executed bytes; retain rejecting regression evidence.
- [x] Implement complete changed-file analysis, native constraints and obligation-aware context.
- [x] Unify product check inventory and trusted candidate-bound acceptance.
- [x] Implement persistent monitoring, incident deduplication and bounded native-agent CLI dispatch.
- [x] Implement per-target shared/isolated toggle, actual dev verification and maintainer review packet.
- [ ] Rehearse configured-environment upgrade/interruption/restore with data, permissions and replay assertions.

Runtime and generic connected local infrastructure verification are implemented.
Configured customer/provider recovery remains unverified. Native branch protection
and maintainer review are required before trusting unattended acceptance.

## Repository layout baseline

- [x] Archive internal historical source, packaging, skills, fixtures and workflows together.
- [x] Preserve existing edits and relocate the reference submodule correctly.
- [x] Scaffold Forge products and root documentation/tooling.
- [x] Verify legacy tests, lint, types, CLI and package installation.

Ostire remains final acceptance after general Forge development.

## Verification

- Full `make legacy-check` passed: 55 tests, Ruff, mypy, compilation, source/wheel builds, distribution checks, fresh-wheel installation and init smoke tests.
- Legacy CLI help works from its recreated virtual environment.
- All archived tracked files match the prior baseline or the three preserved pre-existing edits.
- Submodule relocation verified with `git submodule status`; root `.gitmodules` points to the archived path.
- Root CI validates the legacy package; original publishing workflow is archived and inactive.
- Forge directories are documented scaffolds only; no product implementation is claimed.

## Repository boundaries and customer workspace clarification

- [x] Preserve the existing Marketing prototype; use `apps/marketing/` for the commercial product.
- [x] Add recipes, execution/licensing contracts and Forge deployment asset boundaries.
- [x] Document CLI model/schema/skill/template bundling and customer `.forge/scripts/`.
- [x] Keep the archived layout unchanged and require explicit Forge workspace migration.

## Product model implementation

- [x] Publish core 1.0.0 machine-readable record and snapshot schemas.
- [x] Add a generic runnable example with C1–C4, data, flows, specs, decisions and test links.
- [x] Add valid/invalid schema and relationship fixtures, including isolated Git history cases.
- [x] Implement source/document extraction, relationship validation and generated navigation.
- [x] Complete final product-model/package verification and record evidence in `docs/product-model-implementation.md`.

This milestone does not complete the dashboard, execution contracts or older-format migration.

## Model queries and maintenance

- [x] Shared upstream/downstream trace APIs and CLI with explanatory paths.
- [x] Revision/snapshot comparisons, per-file fingerprints and inferred impact.
- [x] Review queues and explicit update/review/no-change recording with stale-write checks.
- [x] Multi-container evolution example covering partial models, changes, deletion and history.
- [x] Explicit snapshot 1.0-to-1.1 migration and compatibility policy; authored core unchanged.
- [x] Final model, installed-package and dashboard compatibility verification: 198 model/example tests on Python 3.11 and 3.14, installed-command smoke tests, and dashboard checks.
