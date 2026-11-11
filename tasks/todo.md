# V4 repository layout

- [x] Archive internal historical source, packaging, skills, fixtures and workflows together.
- [x] Preserve existing edits and relocate the reference submodule correctly.
- [x] Scaffold V4 products and root documentation/tooling.
- [x] Verify legacy tests, lint, types, CLI and package installation.

Ostire remains final acceptance after general V4 development.

## Verification

- Full `make legacy-check` passed: 55 tests, Ruff, mypy, compilation, source/wheel builds, distribution checks, fresh-wheel installation and init smoke tests.
- Legacy CLI help works from its recreated virtual environment.
- All archived tracked files match the prior baseline or the three preserved pre-existing edits.
- Submodule relocation verified with `git submodule status`; root `.gitmodules` points to the archived path.
- Root CI validates the legacy package; original publishing workflow is archived and inactive.
- V4 directories are documented scaffolds only; no product implementation is claimed.

## Repository boundaries and customer workspace clarification

- [x] Preserve the existing Marketing prototype; use `apps/marketing/` for the commercial product.
- [x] Add recipes, execution/licensing contracts and Forge deployment asset boundaries.
- [x] Document CLI model/schema/skill/template bundling and customer `.forge/scripts/`.
- [x] Keep the archived layout unchanged and require explicit V4 workspace migration.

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
