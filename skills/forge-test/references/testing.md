# Trustworthy testing practice

## Contents

Oracle and scope; unit verification; infrastructure end-to-end; failure sensitivity; evidence; failure routing.

## Oracle and scope

Derive expected behaviour from approved criteria, published contracts, domain examples and independent invariants before studying how to make the implementation pass. Preserve the distinction between a bug in code, a bug in a test and a disagreement about intent.

For meaningful flows map success, material rejection, boundary, state transition, authorisation and recovery obligations to tests. A test covering one aspect of a criterion does not prove the entire criterion. Keep a compact charter where needed, not a parallel hand-maintained test inventory that drifts from code.

## Direct unit verification

- Execute the real function/module under test and assert observable outputs, state changes, errors or invariants. Do not mock that function or assert only that a mock was called.
- Use explicit expected examples independent of the production algorithm. Avoid computing expected values by calling the same implementation or copying its algorithm into the test.
- Cover meaningful equivalence partitions and limits: absent versus empty/null, min/max and just outside, invalid transitions, conflicting/duplicate input, denied actors and idempotent retries where the contract requires them.
- Mock genuinely external boundaries when isolating a unit, and state what is excluded. Mock-based tests cannot establish database constraints, provider behaviour, concurrency safety or network integration.
- Prefer native framework tests and realistic data shapes. Seed clocks/randomness and use bounded properties for useful invariants. Snapshot tests supplement behaviour; mass-updating snapshots is not a correctness argument.
- A regression should reproduce the reported defect and fail on the old behaviour where practical. Do not write assertions that merely mirror function names, source strings or the implementation's current output.

## End-to-end on actual infrastructure

Start acceptance design with the whole user journey, not a sum of independently
passing layers. For example, mailbox onboarding requires real consent, retrieval,
scanning/extraction, review, saved records and credential retirement in the same
journey. A simulated consent screen plus separate PostgreSQL checks leave this
journey unverified. Do not access real customer mailboxes or inject destructive
faults without explicit target/resource authorization.

For every affected journey author the executable native test and map its model
flow, ordered steps, participating services, revision identities, durable-state
readbacks and native evidence artifacts. Assert the actual persisted business
outcome and cleanup. Tests must discriminate the defect (baseline failure where
reproducible, candidate success); failed infrastructure is not a reproduced
business assertion. Keep authorization and test identities distinct where testing
access denial. Prefer real configured provider sandboxes to substituted services.

Report infrastructure E2E, browser-with-substitutes, isolated API/DB integration,
and unit results separately. Never sum those counts into full-flow proof.

Verify critical behaviour through the actual browser/API/CLI entrypoint, application services and persistent storage in an authorised isolated environment. Use real queues/workers/provider sandbox endpoints for the boundaries whose behaviour is being claimed. Report local container integration, deployed infrastructure E2E and substituted-provider tests separately.

Record target URL/account/namespace (without secrets), deployed version or image, actual source identity, configuration, test actor/resource ownership and dependency substitutions. Use run-scoped resources and a cleanup plan. Do not silently select a production endpoint or allow a test to modify unrelated records.

Verify the surface outcome and consequential state: read back from a fresh session/process; prove durable writes/deletes, isolation between different actors/tenants, idempotency and recovery where material. HTTP 200, a rendered page, a mocked toast or a successful deploy command alone is insufficient. For asynchronous work poll a bounded observable condition rather than sleeping and assuming completion.

Include material deny/failure paths and ensure rejection has no forbidden side effect. Trace evidence is useful for a required cross-service handoff, but do not invent mandatory observability tooling for every small unit test. When infrastructure is unavailable, finish the executable tests and report the blocked E2E obligation instead of converting it to a mock pass.

## Prove the test can fail

For consequential checks use a cheap targeted control: a known failing input, a disposable mutation that removes the relevant protection, or an independently supplied bad response/state fixture at the asserted boundary. The control must exercise the assertion that establishes the claim. A deliberate `assert false` or an unreachable service proves nothing about business assertions.

Keep mutations isolated from the implementation under review and restore/discard them. Preserve protected baselines and criteria. Record which assertion failed and why; a control that still passes exposes a verification defect, not product readiness. Apply this proportionately, not as a demand to mutate every trivial test.

## False-pass patterns to reject

| Pattern | Required correction |
|---|---|
| Mocking the subject or testing only fixture constants | Exercise actual code and an independent oracle |
| Catching exceptions and continuing successfully | Assert the expected failure or fail the test |
| Conditional assertion only when data exists | Assert required preconditions and test execution |
| Empty/skipped-only suite or missing expected cases | Report incomplete verification; do not pass the gate |
| “Pass” JSON written regardless of native runner status | Preserve runner exit/report and validate discovered cases |
| Retries until green with earlier failures discarded | Retain attempts, diagnose flakes and use a bounded stated policy |
| Changed expected value copied from current output | Explain the contract change or repair implementation |
| Using another revision/deployment's report | Rerun or explicitly report stale/mismatched evidence |
| Same identity used to test cross-tenant denial | Use distinct actors/resources and verify no state leak |

## Reports and model links

Use native reports supported by the execution contract (JUnit, pytest-json, Playwright or go-json) and genuine artifacts. Forge normalisation is not permission to fabricate results. Retain native case identity, report path, run ID, actual revision/dirty digest, environment, deployment and collection time where applicable. Redact secrets and customer data.

Author test_case annotations using the current schema. The required `description` must explain the actual setup/input, action and expected assertions or observable behaviour, including important boundary/negative cases and dependency substitutes. It describes what the test does independently of which criteria it verifies; do not merely repeat its name or the criterion text. `verifies` links include criterion refs and what aspect is checked; do not duplicate reverse test lists in requirements or invent old `@forge:test` records. Model coverage and runtime pass/fail remain separate.

Report total executed, passed, failed, skipped and retried cases; distinguish assertion failures, missing environment and collection errors. A code-zero queued run is submission, not success. Configured required criteria, health and provenance still need validation.

## Failure routing

Give the recipient the criterion, expected/actual result, minimal reproduction, source/deployment identity, relevant redacted evidence, isolation/cleanup status and any uncertainty. Implementation defects go to build; test/oracle defects remain with test; intent conflicts go to architect; environment failures go to devops; security boundary findings involve security. Do not create hard-coded human approval for every failure class; use existing authorisation and the actual consequence of the proposed correction.

## Obligation matrix and technique choice

For substantial verification, derive an obligation-to-test matrix from criteria, inputs, flow branches, data lifecycle and trust boundaries. Include valid/invalid/malformed inputs, missing/extra/null/wrong-type fields, boundaries, denied identities, duplicates, concurrency, timeout, partial failure and recovery where meaningful. Record each obligation's source ref, expected observation, level, evidence and covered/deferred/not-applicable rationale. Do not claim incidental execution covers an unasserted obligation.

Choose techniques from the risk: decision tables for permissions/rules, state-transition tests for lifecycles, boundary partitions for validation, property/metamorphic tests for invariants, and contract/integration tests for actual handoffs. Use bounded seeded generation when it adds value; no uncontrolled fuzzing of shared infrastructure. Follow native naming and Arrange/Act/Assert conventions. Structural white-box checks supplement externally observable contract tests, not replace them.

Use the lightest level that verifies the obligation directly, then add real boundary and end-to-end tests for claims units cannot establish. A multi-service journey needs relevant surface, contract, persisted state and, where material, causal-path evidence. Verify values and ownership survive handoffs; do not assert only each service's independent success.

Make setup, data seeding, isolation/reset and teardown repeatable through documented native commands. Provision only authorised resources and use test identities/credential references. If login or infrastructure setup requires user participation, report that prerequisite rather than silently mocking it or claiming autonomous coverage. For UI journeys include refresh/back/forward, keyboard submission, repeated submissions and error recovery when relevant; preserve genuine traces/screenshots for diagnosis.

Keep native line/branch coverage, model-to-criterion coverage and observed cross-service path coverage distinct. One percentage cannot stand in for the others. Record teardown results and remaining run-scoped resources; passing assertions with failed isolation/cleanup may still leave the verification operation incomplete.
