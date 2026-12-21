# Reliability and idempotency

Apply only where the feature exists. Derive observable criteria from product intent; numerical animation preferences are not mandatory correctness rules.

## Reliability and idempotency

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| R01 | Concurrent reads/writes preserve declared business invariants without silent overwrite or duplicate effects. |
| R02 | Operations requiring atomicity cannot leave partially committed business state; use transactions/constraints at the actual persistence boundary. |
| R03 | Timeouts and interrupted requests have defined recovery, including when the server/provider may already have completed the operation. |
| R04 | Idempotency is explicit for retried mutations, financial actions, webhook processing, job dispatch and CLI requests: the same logical request causes no additional effect. |
| R05 | Idempotency keys are scoped to actor/tenant and operation, bind the original payload, and reject conflicting reuse. Concurrent retries, process restarts and expired provider keys cannot bypass durable deduplication or reconciliation. |
| R06 | Durable state/settings survive refreshes, restarts and supported deployments according to their declared retention scope. |
| PAY01 | Prices, discounts, quantities and entitlements are validated against trusted server-side rules. |
| PAY02 | Duplicate, delayed and out-of-order payment events reconcile to correct state without duplicate charge, fulfilment or entitlement. Event deduplication and business-operation idempotency are distinct obligations. |
| PAY03 | Failed, cancelled, interrupted and retried payment journeys leave consistent records and understandable outcomes. |
| PAY04 | Refunds/reversals reconcile payment state, application records and applicable entitlements. |
