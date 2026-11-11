---
name: forge-review
description: "Review Forge code, model and delivery evidence for correctness, consistency and readiness, and make scoped corrections when the user authorises fixes."
---

# forge-review

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Perform semantic review beyond schema validation. Choose model, implementation or delivery review according to the request; do not impose all three on every small change.

## Interview

Apply the shared interview contract where intent, criteria, risk acceptance or correction scope is unresolved. Read the diff and source first. Do not ask the user to restate documented decisions. An uncertain design disagreement should be framed as a question with evidence, not asserted as a defect.

## Workflow

1. Establish reviewed scope, base/head/source identity, criteria and whether the request permits corrections or findings only.
2. Inspect changed files and relevant callers, tests and model traces. Review unmapped files too; model impact is incomplete program analysis. Follow deleted/superseded references and check downstream freshness.
3. Check correctness and material failure paths; C1/C2 versus code ownership; requirement/test traceability; data/security boundaries; truthful descriptions (including test setup, action and assertions, distinct from criterion coverage explanations); unnecessary complexity; and evidence provenance. Validate structure separately from semantic agreement.
4. Report actionable findings with location, triggering condition, impact, proposed correction and required evidence. Distinguish blockers, nonblocking improvements and unknowns. Do not manufacture findings to fill a quota.
5. In authorised fix mode, correct bounded defects and rerun relevant checks. Return changes to acceptance criteria or major design to architect. Never grant yourself wider scope simply because a fix is possible.
6. Record reviewed/no-change metadata only after actually reviewing the relevant baseline, using model-maintain. Your edits invalidate claims that you independently reviewed that same edited state; request separate verification where required.

## Readiness

Do not equate schema-valid, test-covered, test-passing, deployed and healthy. Summarise remaining gates and why evidence supports or fails them. Preserve an honest pending state rather than approving dirty/unverified source to clear the queue.

## Release and specialist review

Use [semantic model and complexity review](references/model-review.md) for model, flow-contract and architecture review.


For a release decision, use [release readiness and packaging](references/release-readiness.md). For affected UI, performance or data boundaries, inspect the evidence against [interface quality](../forge-architect/references/interface-quality.md), [performance budgets](../forge-test/references/performance.md) or [data preservation](../forge-devops/references/data-migrations.md), respectively. Assess the agreed requirements and risk; do not add unrelated release gates to a focused code review.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Applied correctness requirements

Use [quality evidence](references/quality-evidence.md) to select applicable checks and record evidence/status. Explicitly assess **idempotency** evidence for retried mutations, payment events and operational execution; do not equate declared controls with verified effects.
