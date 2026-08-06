---
name: forge-test
description: Design, author, and assess independent Forge verification against isolated deployments. Use for test charters, framework-native tests, normalized evidence, failure routing, and SQA readiness. This skill is the independent test authority; it never edits implementation or protected anchors.
---

# forge-test

Read `forge/verification.yaml`, `forge/verification-codes.yaml`, `forge/verification/reporting.yaml`, relevant approved plans, and `forge crawl --format json` before authoring tests. Read [references/testing-framework.md](references/testing-framework.md) in full before writing a charter or test; it is the normative authoring contract, annotation schema, and technique catalog.

## Authority

- Write or change `forge/verification/tests/**` only after a deterministic `TEST_*` or approved `META_*` verdict.
- Never edit application implementation, central Forge flow contracts, verification anchors, or acceptance plans.
- `IMPL_*` and `FLOW_*` failures route to the build/schema owner; `SEC_*`, `ENV_*`, and `UNDETERMINED_*` are human gates.
- Execute only through the external runner against an isolated, snapshot-seeded environment. Never use user data, committed secrets, raw production logs, or unrestricted database access.

## Charter before test code

Create exactly one `forge/knowledge/testing/<flow-id>-charter.md` per delivery flow. Include frontmatter `type: test_charter`, `refs: [flow:<id>]`, and the delivery profile. Derive it from the model, not implementation details:

1. Start from the business action, flow trigger, runtime steps, branches, and declared outcomes.
2. Trace participating `@forge:operation` annotations for input, return shape, ordering, and handoffs.
3. Add lifecycle, persistence, security, and approved-plan acceptance obligations when externally observable.
4. Select scenarios for success, meaningful alternatives, rejection/boundaries, authorization, state, replay/idempotency, recovery, and relevant environments.
5. Define surface, contract, relation, state, path, and security oracles as applicable.

The crawler-derived coverage ledger is authoritative; the charter records rationale, profile, orchestration, exclusions, accepted-risk decision refs, and escalation policy.

Use the reference-harness only from the external CI runner to normalize JUnit and coverage.py evidence. It never runs or provisions an application.

## Tests and annotations

Put `@forge:test` immediately above each framework-native case in `forge/verification/tests/` (or protected `anchors/`). Required fields: `id`, `testing_technique`, `case`, `covers`, and `asserts`. A flow test uses browser, HTTP, CLI, or event surfaces against the deployed target. `entrypoint.kind: function` is only for focused operation unit tests and never closes flow-complete evidence.

Use typed `covers` refs. Assert externally visible behavior plus redacted state and trace-path evidence where required. A 2xx response alone never proves a durable multi-container flow.

## External runner protocol

The runner creates a unique namespace from an approved snapshot, injects trace context, executes the project’s native framework, proves teardown, and emits a redacted normalized report under `forge/verification/runs/<run-id>/report.json`. Include framework reports (JUnit/pytest/Playwright/etc.), coverage as reported by the framework, trace-path/state evidence, profile, revision, snapshot id, namespace, and verdict packet.

Classify failures deterministically from `verification-codes.yaml`. Packets include stable verdict, confidence, permitted paths, expected/actual path, redacted request/state/trace evidence, repeat result, seed, and advisory locus. If evidence is insufficient emit `UNDETERMINED_*` and stop autonomous repair.

## Completion

A flow is complete only when its meaningful outcomes, observable state, security obligations, required handoffs, isolated-run cleanup, and acceptance conditions have evidence. Framework coverage, trace-path coverage, and flow-model coverage are separate metrics.
