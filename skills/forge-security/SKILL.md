---
name: forge-security
description: "Review and improve security across Forge architecture and implementation, translating threats and common agent omissions into scoped controls and verification obligations."
---

# forge-security

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Review declared controls against actual enforcement and make authorised security improvements. Read [security review prompts](references/security.md) for relevant threat areas, not as a mandatory checklist for every change.

## Interview

Use the shared interview contract to establish trust boundaries, attacker capabilities, sensitive data, tenant model, privileged actions, deployment exposure and accepted risks that evidence cannot resolve. Do not treat “internal” as trusted or a model declaration as proof. User-provided checklist additions belong in the focused reference with applicability and verification guidance.

## Workflow

1. Trace entrypoints, identities, resource ownership, data destinations and privileged execution across the affected flow. Inspect implementation and configuration at the enforcement boundary.
2. Derive plausible abuse cases and prioritise by impact and exposure. For substantive reviews, use the reference’s research procedure to select relevant current attack vectors and trace them to concrete enforcement and verification. Check negative access paths and failure defaults, not just successful authentication.
3. Separate confirmed findings, plausible risks needing evidence and declared-but-unverified controls. State location, exploit preconditions, consequence, fix and verification for each actionable finding; avoid unsupported severity claims.
4. For review-only requests, report findings. For authorised remediation, make the smallest fix with regression evidence. Changes to product intent, criteria, tenancy or major architecture go through architect and the user when a consequential decision remains.
5. Request independent test coverage for identity/ownership deny cases, secrets handling and other material boundaries. Do not alter protected criteria or tests to hide failures. Use authorised isolated environments for adversarial work.
6. Reconcile security/data/flow records and decisions. If you edited a control, label subsequent checks self-verification; use a different reviewer where independence is required.

## Guardrails

Never put real credentials, exploit payloads containing customer data or unredacted traces in the model or diagnostic bundles. Do not expand access, weaken controls or attack live services merely because this skill was selected. Report unavailable verification honestly.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Applied correctness requirements

Verify **idempotency** as a server/persistence control against replay and race-condition exploits, including key scope, payload binding and uncertain completion; use [security obligations](references/security.md) and [reliability](../forge-build/references/reliability.md).
