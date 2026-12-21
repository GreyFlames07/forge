# Quality evidence and applicability

Apply only where the feature exists. Derive observable criteria from product intent; numerical animation preferences are not mandatory correctness rules.

## Quality evidence and applicability

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| DEL01 | Prioritise findings by impact, exposure and affected journeys rather than fixed category severity; accessibility can block a critical journey. |
| DEL02 | Select checks by affected features, stack and deployment; explain not-applicable decisions instead of imposing unrelated work. |
| DEL03 | Preserve existing behaviour unless an intended change is specified and verified. |
| DEL04 | Reuse suitable components/platform facilities; additional dependencies or abstractions require demonstrated need. |
| DEL05 | Verification covers relevant devices, inputs, states and failure paths using complementary automated and manual evidence. |
| DEL06 | Completion separates implemented, verified, failed and unknown outcomes and links material claims to evidence. |
| DEL07 | For idempotency claims inspect sequential/concurrent duplicate, conflicting payload, timeout-after-commit, restart and out-of-order evidence where relevant. Provider fixtures do not prove live provider semantics. |

## Requirement owners

- UI01–UI13 and UX01–UX14: [architect/interface quality](../../forge-architect/references/interface-quality.md); build implements and test verifies.
- M01–M10: [build/motion](../../forge-build/references/motion.md).
- R01–R06 and PAY01–PAY04: [build/reliability](../../forge-build/references/reliability.md).
- PERF01–PERF04: [test/performance](../../forge-test/references/performance.md), with architect budgets and build profiling.
- SEC01–SEC21: [security](../../forge-security/references/security.md).
- OPS01–OPS06: [devops/recovery](../../forge-devops/references/recovery-readiness.md).
- BIZ01–BIZ05: [business/product obligations](../../forge-business/references/product-obligations.md).
- DEL01–DEL07: review owns this evidence contract.

For a repository-wide request inventory runtime products, libraries, scripts/CI, examples, deployment templates and archived code. Apply checks per surface and record exclusions explicitly. Keep evidence in an existing project report or knowledge document, not a new model schema. Unknown environment/identity/policy details stay unverified; they do not prevent unrelated authorised fixes.
