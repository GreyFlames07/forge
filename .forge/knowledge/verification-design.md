---
id: verification_design
name: Forge verification design and environment fidelity
kind: explanation
relates_to:
- requirement:verification_contract
- requirement:canonical_native_entrypoints
- component:model_engine
- component:cli_dashboard
---

# Verification design

Verification policy 1.0.0 enforces obligations beside implementation and criteria.
Components and containers aggregate child gaps. Snapshot exchange and agent-context
interfaces require consumer, provider and error contract checks. Whole-file suites
use an explicit file locator; individual cases retain symbol locators.

## Environment fidelity

| Profile | Actual infrastructure and evidence |
|---|---|
| `isolated` | Native unit/contract frameworks, controlled inputs and permitted substitutions. No claim of connected system acceptance. |
| `local_process` | Real CLI processes, filesystem/Git and temporary Python viewers. Compilation persists its returned snapshot; invalid inputs and forbidden HTTP operations fail. |
| `local_browser` | Chromium and actual viewer backends. The outage journey stops and restarts a real temporary viewer, retains the loaded model and reloads persisted data without route interception. |
| `local_distribution` | Built static website, actual native archives and HTTP artifact delivery, installed interpreter/CLI, packaged viewer and temporary user homes. |
| `public_release` | Actual public GitHub manifest and matching archive's signed HTTPS redirect. This checks hosting, not whether a published runtime contains current unshipped source changes. |

Distribution acceptance changes the configurable artifact origin to loopback HTTP.
It serves actual files and exercises actual installer/archive/runtime behavior.
Public HTTPS is checked separately. The controlled upgrade changes the version of
the same application build to exercise transactions and preservation; it does not
claim deployment of different features.

`preflight_live` boots and reads a real temporary viewer and cleans it up. Each
connected test owns service readiness, bounded requests and cleanup. Missing
toolchains/assets/services fail; no silent mocked fallback is permitted. Aggregate
`local` and `context` scripts also declare their live environment in metadata.

## Capacity

The initial local viewer gate uses four concurrent protocol clients for three
seconds against 120 authored containers. It checks correct error-free snapshots,
p95 refresh latency at most five seconds and unchanged authored bytes. This is a
bounded capacity smoke check, not production sizing, a long soak or a source-heavy
dataset benchmark. Browser acceptance independently exercises the real UI/backend.

## Explicit applicability

Presentation-only wrappers with no rejection contract exempt `unit.negative`;
their content, semantics and prop forwarding are tested. Interactive controls
exercise disabled, closed, missing-provider or empty-result cases. Bootstrap-only
modules delegate mounting and use real browser startup instead of artificial unit
reimplementations. Native verification harnesses establish their positive contract
through actual builds/services; independent rejection/orchestration behavior still
has isolated tests. Each exception records its owner and review trigger and remains
visible in findings. These are applicability decisions, not external approval or
waivers for missing infrastructure. Revisit them when behavior changes.

Focused native aliases are excluded from default inventory selection to avoid
repeating aggregate suites. Explicit selection executes them. CI/agents own runtime
reports; the architecture model contains neither execution results nor run history.

## Required flow dimensions

Every flow now inherits live happy/negative/persistence, critical-path, pairwise, data correctness,
allowed/denied/cross-tenant/ZAP security, load/soak, retry/recovery and synthetic/canary obligations.
Empty declarations cannot suppress them. Every step requires direct happy/failure coverage;
conditional or fan-out transitions require stable branch identities and direct coverage.
Performance needs explicit numeric workload and thresholds. Missing tests and budgets remain
validation errors, even when older minimum obligations were mapped. Local-only applicability
exceptions are authored with rationale, owner and review condition; they do not waive missing
infrastructure or claim passing execution. The model is intentionally not verification-ready
until the remaining applicable coverage and performance design gaps are implemented.

## Full conditional decisions

Conditional edges declare atomic predicates and safe Boolean logic. Every feasible truth
vector, including not-taken outcomes, gets a mandatory live `system.condition` subject.
Infeasible vectors need individual owned rationale and review triggers. Case discovery
exposes predicate values and expected transition outcome; tests own assertions of both.
The compilation flow explicitly models the error-finding predicate, success/failure edges
and all four branch truth cases, mapped to its actual broken/repaired CLI journey.
This is model-level full conditional design coverage, not measured source branch coverage.

The connected enforcement regression runs via `forge test --environment local_process local_system`
and the context acceptance inventory. It boots real CLI/viewer processes in a temporary project,
removes/restores coverage, reads actual HTTP findings, executes all Boolean vectors through the
native target, rejects substitutes and unsafe expressions, stops the actual service to prove
preflight failure, and restarts it to prove recovery and authored-data preservation. The fixture
intentionally retains unrelated baseline gaps; the test never declares global product readiness.
