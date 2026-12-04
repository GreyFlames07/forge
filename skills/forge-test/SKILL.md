---
name: forge-test
description: "Design and run trustworthy unit and infrastructure end-to-end verification, including independent acceptance checks requested by architect or build, with criterion-linked evidence."
---

# forge-test

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Authority

Own test design, test code and evidence assessment. Architect calls this skill for testability and verification planning; build calls it for acceptance verification. Users may invoke it directly. Read [testing practice and anti-false-pass rules](references/testing.md) before substantive test authoring.

Do not edit implementation or weaken protected expectations/criteria during independent verification. Report an implementation defect to build, intent conflict to architect and environment blocker to devops. A demonstrable test defect may be fixed with its reason and a rerun; retain the previous failure evidence.

## Interview

Apply the shared interview method to unresolved expected behaviour, material boundaries, representative infrastructure, allowed external effects and time/cost limits. Derive questions from criteria and observed code. A missing oracle is a design question, not permission to copy the implementation's result into the assertion.

## Workflow

Infrastructure E2E is the primary functionality acceptance obligation. Before
implementation, author a runnable test for each affected complete user journey
against the user's configured environment. Exercise the actual browser/API/CLI
entrypoint, all relevant services/workers/provider sandboxes, persistence and
fresh-session readback in one connected execution. Browser tests with intercepted
application/provider responses plus separate database/API tests do not satisfy
this obligation. Unit and integration tests supplement these journeys.

Record required flow steps, service identities, durable readbacks, native case
IDs and trace artifacts before running. Each required journey maps to one primary
native case that executes its full chain; supporting unit/integration cases remain
separate. Verify the deployed candidate revision.
Author or reuse the environment's `.forge/scripts/test/<selector>.sh` dispatcher,
declare it in `.forge/operations.yaml`, and execute acceptance with
`forge test --<selector>`. Verify discovery, resolved environment, native reports
and persisted run evidence. Do not claim that a direct native-framework invocation
also tested Forge's command and script wiring.
Expose substituted dependencies and missing steps. If target access is absent,
still author the runnable journey and record the prerequisite as blocked; never
silently replace it with mocks or call feature functionality verified. Local
infrastructure is appropriate when it is the actual configured product environment
(for example Forge's CLI), with its verification scope stated explicitly.

1. Establish criteria, affected flow, exact revision and verification scope. Draft a compact charter for substantial verification: obligations, independent oracle, unit/end-to-end split, environment/dependencies, isolation/cleanup, evidence and known exclusions. Reuse existing native test organisation.
2. Design direct unit verification of real functions and rules, with explicit expectations, boundary/negative cases and properties where valuable. Isolate dependencies only when needed; do not mock the logic under test.
3. Exercise critical end-to-end behaviour through real application entrypoints on actual authorised infrastructure with real persistence and relevant service boundaries. A local container stack is real local integration evidence, not proof of hosted deployment. External-provider sandboxes must be real sandboxes, and all substitutes must be disclosed.
4. Prove assertions discriminate correct from incorrect behaviour with a targeted negative control, known regression or isolated mutation where material. Never alter shared infrastructure or the acceptance baseline merely to manufacture a failing control.
5. Run native frameworks; retain their genuine reports and map stable test IDs to criteria with coverage explanations. Use Forge scripts for execution/collection when configured. Never manufacture passed cases from command exit zero.
6. Inspect failures, skips, retries, missing tests and evidence identity. Report unit, integration, infrastructure end-to-end and remaining acceptance coverage separately. Re-execute meaningful checks after fixes rather than repeatedly rerunning until green.
7. Return reproducible failure packets or evidence-backed results. A dependency outage is blocked verification, not a passing scenario. Missing infrastructure verification stays open.

## Verification report

State what was verified and against which deployment/source, test counts including skips/retries, artifacts, control results, uncovered criteria and failure routing. Update test-owned `verifies` links without storing execution results inside the documentation model.

## Specialist verification

- Browser/UI changes: verify [interaction and accessibility](../forge-architect/references/interface-quality.md) through real journeys as well as automated checks.
- Performance claims: use [performance budgets and comparable measurements](references/performance.md).
- Data/schema upgrades: use [migration preservation and interruption scenarios](../forge-devops/references/data-migrations.md).
- Release artifacts: verify [clean installation and supported upgrades](../forge-review/references/release-readiness.md).

Use the same independent-oracle and evidence rules for these checks. Report missing environments or unsupported coverage without substituting a weaker passing claim.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Machine-readable execution results

Every implementation language uses the CLI execution result contract. Read the
installed CLI reference's uniform test outcomes guidance. Keep genuine native
reports, emit `result.json` identity from `FORGE_INPUT`, and map stable native IDs
to authored `test_case:<id>` through operation `case_tests`. Use the supported native
adapters or emit validated language-neutral cases with passed/failed/skipped/error,
duration (null if unknown), timestamp and optional sanitized failure details.
Preserve failed results on nonzero exits; never infer a pass from a command exit,
a criterion link, missing results or skipped-only evidence. Test the adapter's
failure/error and malformed-output paths as well as passing results.

## Applied correctness requirements

Verify **idempotency** with repeated and concurrent requests, changed payload under one key, timeout after commit, process restart and delayed/out-of-order events as applicable. Assert durable effects, not just status codes. Use [reliability/payment obligations](../forge-build/references/reliability.md), [motion](../forge-build/references/motion.md) and [quality evidence](../forge-review/references/quality-evidence.md); distinguish real persistence from substituted providers.
