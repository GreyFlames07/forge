---

id: hydration_validation
name: Hydration validation and review
kind: explanation
relates_to:
- system:forge_model
- test_case:self_model_runtime_coverage
- test_case:local_self_model_preview
---

> Historical verification below predates the local-runner simplification. Remote executors, signed production approvals, mutation locks and automatic monitoring are retired; see packages/cli/README.md and contracts/execution/README.md for current behavior.
# Validation of repository hydration

## Delivered model

Current runtime roots have source-owned component/code/test records. The runtime-coverage regression walks every supported source file under all declared container roots and fails if extraction omits it. The file inventory separately accounts for archives, examples, contracts, generated references, build configuration and unsupported assets. Coverage is at file and cohesive component level; private functions do not each become architecture records.

The dashboard defaults to the root Forge model. The real local endpoint returns `system:forge_model`, and the new Chromium test verifies identity, core containers, no model errors, source previews and rendering on desktop and narrow layouts. Explicit `FORGE_MODEL_ROOT` overrides remain available.

## Self-review corrections

- Preserved existing IDs and requirements, corrected stale dashboard descriptions and linked observed tests to existing criteria.
- Kept the billing timer inside its actual Express process.
- Corrected publication to describe an in-process model-library call, not a separate running model service.
- Distinguished `deviceRoutes` token issuance from `identityRoutes` approval, session revocation and installation management.
- Placed snapshot file persistence beside the command that actually writes it.
- Made pending/unknown remote execution a separate terminal observation in the component flow; it does not claim collected success or release its mutation lock.
- Added explicit source-supported actors, callable interfaces and named data contracts. Native/contract definitions retain their source authority; the extractor does not claim to type-check TypeScript or SQL.

## Checks

| Check | Observed result |
| --- | --- |
| Canonical crawl and generated local model | No errors or warnings; informational exclusions, unsupported profiles and native-language verification limits remain explicit. |
| `make model-check` | Passed: lint, types, 219 tests, example/self-model smoke and isolated wheel verification. |
| Dashboard Vitest and exporter tests | 101 browser/unit tests and 4 Python exporter tests passed. |
| Dashboard TypeScript and production build | Passed. |
| Chromium suite with isolated output and two workers | 50 passed, 1 intentional reduced-motion skip, 1 existing desktop animation assertion failed; the real self-model test passed in both layouts. |
| Focused repeat of the animation case | Same desktop failure; narrow reduced-motion case passed. |
| `make marketing-check` | Passed: 120 tests, 41 database-gated skips, TypeScript and build. |
| `npm --prefix apps/marketing run test:integration` | Passed: all 161 tests with disposable PostgreSQL, including the previously gated cases. |
| `make cli-check` | Passed: lint, types, 337 tests, distribution builds, clean-wheel onboarding/execution and final self-model validation. |

Local evidence logs are retained under `.forge/local/hydration/` and are generated artifacts, not authored acceptance results.

One existing browser test, `apps/dashboard/e2e/header.spec.ts` / “shared architecture controls never squash when adding the container picker”, failed twice on desktop: its immediate animation-event collection was empty when it expected `container-picker`. Its fixture replaces the model endpoint, so it does not exercise the changed self-model. Hydration did not alter that test's behavior or the header animation implementation. Narrow reduced-motion coverage of that case passes. This remains an explicit UI verification finding, not a model-validation failure.

Tests here are local. Provider substitutes and disposable PostgreSQL do not verify live GitHub App authorization, Stripe/Supabase configuration, deployed permissions or the OS keychain. No independent review or production readiness is claimed.
