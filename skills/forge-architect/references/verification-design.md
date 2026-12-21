# User journeys and verification design

Design product acceptance around how users actually use the platform, on connected infrastructure.
Use unit and integration tests to localize faults and cover combinations economically; they cannot
substitute for evidence that the deployed journey works.

## Start with the user journey

For each important outcome identify the actor/role, tenant, initial state and data, user entry
point, steps, expected visible outcome and persistent side effects. Include abandonment,
permission denial and dependency failures where consequential. A successful HTTP response alone
does not prove a job completed or data survived a reload.

Connect existing model records:

`actor -> requirement/criterion -> container/component flow -> data/dependencies -> test_case`

Requirements use supported `applies_to` references; flows describe producers, consumers and
boundaries; tests use `verifies` links to criteria. This is a conceptual traceability chain, not
a promise that every arrow is a first-class schema relation. Use scoped specification/knowledge
prose for journey and workload details the current schema cannot express. Preserve stable IDs.
Do not create invented test annotations or fake source files for planned checks.

## Describe a representative environment

Document the target, deployment topology and material differences from production: application
build/configuration, authentication, routing, database engine/schema, queue/workers, object
storage, caches, external services, resource sizes, autoscaling and dataset shape. Specify setup,
seeded accounts/tenants, cleanup, credentials needed and cost/resource limits. Use isolated test
data and authorized targets; production-like does not mean mutating real customers' data.

Connected acceptance exercises real application entry points and real dependencies across the
journey. Browser flows should use the deployed frontend and backend, actual authentication and
persisted state. API or CLI products use their real client entry points. Verify asynchronous work
through its eventual user-visible result, with bounded polling/timeouts rather than fixed sleeps.

Provider sandboxes are useful but may differ from production semantics and capacity. Record
substitutions and the claims they cannot support. If required infrastructure is unavailable,
mark that acceptance scenario unverified/blocked; do not quietly replace it with mocks and call
it a connected pass. Do not require exact production parity when material equivalence suffices;
explain the remaining risk.

## Give each scenario an implementable design

| Item | Required detail |
|---|---|
| Purpose | Journey, criterion IDs and specific risk/behaviour covered. |
| Setup | Target, build/configuration, users/roles/tenants, seed state and prerequisite services. |
| Actions | Actual user/client steps, inputs, timing and asynchronous boundaries. |
| Oracle | Visible outcome, persisted effects and forbidden side effects; independent observations where possible. |
| Failure coverage | Relevant invalid input, denied access, timeout, duplicate/retry, concurrency and partial failure cases. |
| Isolation | Unique data, parallel-run collisions, cleanup and resource/cost constraints. |
| Execution | Real test source when implemented, native framework and discovered canonical `forge test TARGET -- ARGS` command. |
| Limitations | Mocks/substitutions, environment gaps, manual steps and assumptions that remain unverified. |

Prefer behavioural assertions over internal implementation assertions. Expected outcomes should
come from the requirement, not a second invocation of the code under test. A broad criterion can
need multiple tests: one happy-path link does not prove all actors, failure paths or boundaries.

## Cover the relevant verification dimensions

- Connected end-to-end: primary journeys, multiple roles/tenants, persistence across reload or
  restart where promised, background completion, notifications and relevant external delivery.
- Security: positive/negative authorization, cross-tenant isolation, session lifecycle, abuse
  controls, sensitive-data handling and the applicable security-standard requirements.
- Contracts/integration: real protocol/schema compatibility and dependency behaviour; use these
  to diagnose boundaries, not to claim the whole user journey was exercised.
- Unit/property checks: algorithms, state transitions, invariants and edge cases that are costly
  to enumerate end-to-end. Avoid duplicating every unit combination through the browser.
- Recovery/data: failed dependencies, retry/idempotency, migration compatibility, restart,
  backup/restore and rollback where the feature makes corresponding guarantees.
- User experience: applicable browser/device coverage, accessibility and degraded/error states.

Select dimensions by the changed behaviour and blast radius. Document a meaningful exclusion
instead of generating boilerplate suites for every small change.

## Model workload and capacity explicitly

For load-sensitive journeys specify workload from observed or expected usage, stating estimates:
active users, arrival rate, concurrent sessions, action/read-write mix, session duration, think
time, tenant distribution, data volume/cardinality, payload sizes and hot/cold cache conditions.
Include background jobs and costly user actions rather than hammering only a health endpoint.

Choose scenarios for a reason: baseline/smoke, expected sustained load, peak/burst, prolonged soak,
capacity limits and recovery after overload. State ramp-up, warm-up, measured duration and stop
conditions. Define numeric targets for relevant percentiles (for example p95/p99), throughput,
error rate, queue lag and completion time; choose values with the user/project rather than
inventing a universal latency target. Define denominators and acceptable error categories.

Continue checking business correctness under load: no lost writes, duplicate charges/jobs,
cross-tenant leakage or silent partial success. Correlate failures with native traces, resource
saturation and queue/database metrics. Ensure the load generator is not the bottleneck and
report how test resources differ from production. Protocol-level load can supply volume while
real browser journeys validate experience; one browser per simulated user is not always needed.

## Distinguish design gates from execution gates

At design review, require testable criteria, relevant journey/security/load scenarios, documented
environment fidelity and an implementable oracle. Before implementation exists, proposed scenarios
are valid design artifacts but not implemented coverage. At implementation review, require real
test source and criterion mappings for the accepted scope; flag missing, stale or misleading links.

Use the [verification contract](../../forge/references/verification.md) to declare mandatory check
types and environment requirements on the actual subjects. A system verification policy enables
strict enforcement on normal checks; `--verification` audits legacy models explicitly. The gate
checks typed coverage, real source/targets, declared live dependencies and structured performance
workloads/thresholds. It does not establish journey realism, actual assertion adequacy, actual load
generation or passing execution. Review the test and entrypoint as well as their annotations.

Use explicit file-suite locators when a cohesive native test file provides the evidence. Check
its actual happy/negative assertions and execution selection; do not manufacture a representative
symbol or count a commented-out test. Match criterion types to the behavior tested: a rejection
criterion can require negative coverage, while a complete journey may require success, failure
and persistent outcomes. Supplement source-unit evidence with actual CLI/browser journeys.

Require unit happy/negative cases and add `unit.boundary`/`unit.partition` for constrained input
domains, `unit.property` for meaningful invariants, and explicit exceptions for inapplicable
baselines. Contract scenarios cover consumers, provider verification and error responses. System
scenarios prioritize connected happy/negative/final-state journeys, with critical-path and
pairwise cases where meaningful. Add live security, load, retry/recovery and data-correctness
obligations according to the requirement and risk. Synthetic/canary obligations belong to selected
critical journeys and their native operational tooling, not every internal function.

External agents/CI run the discovered canonical scripts via `forge test`.
For modeled live targets use `forge test --environment PROFILE TARGET -- ARGS`: the CLI requires
the selected environment and a successful project-owned preflight before native handoff. Inspect
the preflight for actual service/configuration/data checks; a live flag alone proves nothing.
Inspect actual output, exit status and native framework/provider reports. Release decisions need applicable
connected results from the intended environment; separate mocked/unit successes do not fulfill
missing end-to-end evidence. Results and run history remain outside the architecture model.
Do not restore a Forge scheduler, runner database or results viewer to enforce this design.

## Mandatory flow design gate

An enabled policy requires all flow verification dimensions in the verification contract;
`required: []` does not opt out. Declare live critical-path, happy/negative, persistence,
pairwise, correctness, security, load/soak, retry/recovery and synthetic/canary obligations.
Use explicit, owned, reviewable exceptions only for genuine non-applicability (for example,
no tenants or no deployed production endpoint). Missing infrastructure or tests remains a gap.

Give every step its own declaration and direct happy/failure test mapping. Give conditional
or fan-out transitions stable ids and map each branch condition/destination directly using
`flow:FLOW_ID/step:STEP_ID/branch:BRANCH_ID`. Whole-flow coverage does not fill child gaps.
Enumerate meaningful failure branches, not only the ideal route. Declare numeric workload
and threshold budgets for each performance obligation; inherited baselines require these too.

Require full conditional coverage: name each atomic predicate in `condition_design`,
write its Boolean combination using `and`/`or`/`not`, and map every feasible truth
vector to live `system.condition` cases. Assert both taken and not-taken outcomes;
one mapped branch or pairwise checks do not substitute. Establish predicate values
from real inputs/state, including those skipped by short-circuit evaluation. Record
infeasible combinations individually with rationale, owner and review trigger.
Decompose decisions above eight predicates rather than silently sampling combinations.
Review source decisions against the model: the CLI cannot infer unmodeled conditions.
