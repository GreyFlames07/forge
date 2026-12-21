---
name: forge-build
description: "Implement an agreed Forge change with developer tests, source-owned annotations and model reconciliation; invoke independent verification for consequential behaviour."
---

# forge-build

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Build a coherent outcome, including material rejection/recovery paths and runtime handoffs. Prefer reuse and implement complete flows. Read the current design/criteria and relevant knowledge before implementation; use [testing practice](../forge-test/references/testing.md) when choosing developer tests.

## Interview and scope

Apply the shared maximal-information method before consequential implementation choices. Inspect current patterns first. Clarify incompatible criteria, missing expected behaviour, destructive data changes or ambiguous ownership. Continue independent safe work while awaiting an answer; do not substitute your assumption for a required user decision.

## Workflow

1. Establish the authorised change, affected source/model scope and baseline. Trace requirements through flows, code and tests. Identify both modeled and unmodelled changed files.
2. Choose the smallest implementation: reuse existing behaviour, platform/framework facilities and established dependencies before new abstractions. Do not weaken error handling or isolation in the name of simplicity.
3. Implement meaningful increments with focused unit tests of actual logic and boundaries. Ask test for verification design early when expected behaviour or infrastructure is uncertain. Keep tests in native project locations.
4. Maintain C3/C4 and test-owned annotations beside code; reconcile affected central records and supporting documents. Route contradicted design back to architect rather than silently rewriting the approved intent.
5. Run relevant native checks and actual CLI scripts where configured. Diagnose failures by layer; preserve failing evidence before changing code. Do not replace a real dependency with a mock and then claim end-to-end success.
6. Run verification proportional to the change using the existing agent and native test harness. Use independent verification when required by the project or the risk warrants it; a separate evaluator must actually perform checks before claiming independence. Do not require a separate agent or a fixed delivery pipeline for ordinary tickets.
7. Address findings within scope, rerun affected checks, and use model-maintain for freshness/review acknowledgements. Follow the user's Git workflow; do not commit or deploy solely to satisfy a bookkeeping condition.

## Scope and delivery discipline

Before implementation, map the affected flow steps to source files, components/code, input/output structures, persistence and tests. Check configured source roots and comment profiles so annotations are actually extracted; do not assume a nearby annotation is discoverable. Keep the map proportional to the change and use current schema kinds.

Inspect Git status, base revision and repository contribution rules. Preserve unrelated edits. Keep authorised branches/commits/PRs focused on one coherent outcome; include implementation, relevant tests and model changes together where they form one change. Verify before committing and inspect the final diff for generated noise and secrets. Follow existing authorisation for publishing or history changes, rather than imposing a new approval ceremony.

For refactors establish observable baseline behaviour first. For deliberate implementation limits document the actual ceiling and upgrade trigger where maintainers will find them; do not invent performance thresholds. Remove only code made unused by this change and report unrelated cleanup separately.

## Guardrails

Do not own test authority by adjusting acceptance criteria, expected results or skip conditions until code passes. A genuine test defect is diagnosed and handed to test with evidence. Keep temporary debugging code out of the delivered change. Local passing unit tests are not release/deployment evidence.

## Implementation modes

- Defects and unexplained failures: use [debugging and regression repair](references/debugging.md).
- UI changes: use [interface quality and accessibility](../forge-architect/references/interface-quality.md), especially build and verification guidance.
- Measured performance problems: use [profiling and performance verification](../forge-test/references/performance.md).
- Changes to existing application data: use [migration implementation and rehearsal](../forge-devops/references/data-migrations.md).

Load these when applicable, not as extra mandatory phases for unrelated work.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Test output integration

Define the affected complete user journeys before coding and author or update
their runnable infrastructure E2E tests as part of delivery. Use user-selected
environments and actual participating services/persistence. Unit and separately
mocked browser/API tests cannot replace this acceptance. Verify exact deployed
source, durable readbacks and cleanup, or explicitly leave functionality
acceptance blocked when its real target/dependency is unavailable.

For project acceptance, author or reuse `.forge/scripts/test/<selector>.sh` and
the matching environment-bound `.forge/operations.yaml` entry. The script must
execute the native connected test and retain genuine reports under `FORGE_OUTPUT_DIR`.
Run it using `forge test --<selector>` and inspect the recorded run. A native
pytest/Playwright invocation alone does not prove the Forge command/script/report
handoff. Keep generic unit-test commands native; do not replace configured project
acceptance with a direct call to Forge's internal Python runner.

Keep tests and reports in their native framework. Where dashboard evidence is useful,
import reports or emit the optional result contract and explicit case mappings. Do
not require every test to run through Forge. Preserve failures and unknown metadata;
model annotations describe tests while execution results remain separate.

## Applied correctness requirements

Use [reliability and explicit idempotency](references/reliability.md) for mutations, retries, persistence and payments; [motion correctness](references/motion.md) for animated interfaces. Apply the [quality evidence contract](../forge-review/references/quality-evidence.md), including preservation and reuse.
