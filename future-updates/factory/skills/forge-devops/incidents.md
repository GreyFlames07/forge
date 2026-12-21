# Deployed incident response

## Triage and containment

Establish affected service/environment, user impact, onset, recent changes and current source/deployment identity. Read health, errors, saturation and relevant run history using existing access. Distinguish symptoms from confirmed causes; retain a compact timeline and redacted evidence.

Prioritise authorised containment proportional to impact, such as pausing a failing job or reverting a known-bad release. State expected benefit, blast radius and reversibility. Containment is not root-cause resolution. Do not delete evidence, blindly restart stateful systems or repeatedly retry uncertain mutations. Communications to other people require the user's authorisation; prepare an update without sending it when that authorisation is absent.

## Diagnose and recover

Use [build debugging](../../forge-build/references/debugging.md) for code causes. Inspect provider and application state using the provider tools before retrying a script; a local unknown run can already have changed infrastructure. Identify recovery prerequisites, idempotency/concurrency controls and irreversible data effects before invoking a recovery script. Use [data migration guidance](data-migrations.md) for schema/data incidents.

For each action retain request/run identity and actual observations. If evidence contradicts the hypothesis, stop that approach and re-evaluate. Do not use a new request ID to bypass a lock or hide a prior attempt. Escalate with specific missing access, information or authority when progress depends on it.

## Verify recovery

Check the affected user journey and durable state, not just process uptime. Observe relevant error/latency/queue signals for a period appropriate to the failure and traffic, with an explicit observation limit. Verify no unintended duplicate jobs or stranded test resources remain. Separate recovered service, unresolved cause and follow-up prevention work.

Close with impact, timeline, confirmed cause or uncertainty, containment/recovery actions, evidence and scoped preventive actions. Update operational runbooks and model descriptions where the incident disproved them. Do not introduce speculative infrastructure solely to make the incident report look complete.
