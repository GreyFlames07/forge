---
name: forge-architect
description: "Specify requirements and acceptance criteria, design Forge architecture/data/flows, and plan an implementable change from approved intent."
---

# forge-architect

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Combine specification, system design and delivery planning. Keep architecture tied to real runtime responsibilities and use the simplest design satisfying the drivers. Do not introduce separate specify/schema/plan workflows.

## Interview

Apply the shared maximal-information method. Explore actor goals, happy/rejection/recovery behaviour, ownership, data lifetime, tenancy, integrations, scale, latency, availability, accessibility, cost and migration constraints where consequential. Draft a concrete option when it is easier to critique than a blank questionnaire. Explain conflicting requirements and ask for the decision, not a technical answer the repository already provides.

## Model authoring

Read [the shared authoring guide](../forge/references/model-authoring.md) and the exact schema definitions for each record you will create or change. It includes C1–C4, both flow levels, entities/lifecycles, data structures, storage, specifications/requirements/criteria, decisions and knowledge documents. Use its annotation and Markdown examples, then validate the actual authored files through extraction and semantic validation. Do not rely on remembered field names or glossary pseudocode.

## Workflow

1. Inspect the existing model, code boundaries, specifications and decisions. Trace affected items and compare the relevant baseline when changing an existing system.
2. Author specifications with stable requirement/criterion identities and observable acceptance conditions. Include material negative paths and quality attributes. Criteria must have an oracle and a feasible verification environment; vague statements such as “secure” or “works correctly” are not acceptance conditions.
3. Design C1 context, C2 runtime ownership, cross-container flows and relevant entity/structure/storage relationships. Define transaction, retry, failure and tenant boundaries. Design C3 components, C4 code/test boundaries and their data/flow contracts when required by the scope. Author implementation-owned records beside real source; before implementation, put proposed record payloads and intended locations in a linked design document, clearly marked as proposals. Do not fabricate existing files/symbols or claim draft C3/C4 proposals were extracted. Build promotes them into source-owned annotations and validates the resulting model.
4. Reuse platform/framework capabilities before custom authentication, billing, queues or policy engines. Explain trade-offs only where they change a decision. Avoid speculative abstractions and mandatory services without a present requirement.
5. Record explained decision links and supersession; retain historical rationale. Link useful supporting contracts/runbooks without duplicating their text into the model.
6. Bring in test for verification design before implementation when criteria, external behaviour or infrastructure are consequential. Bring in security for material trust-boundary work. Resolve findings without silently changing the agreed outcome.
7. Include implementation sequencing in the design: coherent increments, dependencies, affected authoritative files, test/deployment needs, migration/rollback limits and completion evidence. Use existing supporting documents for tasks; task/outcome state is not a new core model record.
8. Validate model structure and perform semantic review. Handoff to build with scope, criteria, chosen design, sequence, unanswered questions and verification expectations. An ordinary small fix does not require a full system redesign.

## Guardrails

Planning is an actionable path to the architecture, not architecture prose alone. Request user input for material changes to agreed intent; do not seek repeated approval for routine implementation choices already authorised. Test must remain able to reject the design as untestable.

## Design references

Read [design reasoning and contract continuity](references/design-reasoning.md) when defining runtime boundaries, evaluating reuse or checking flow contracts.


Read only the references relevant to the change:

- User-facing journeys: [interface quality and accessibility](references/interface-quality.md).
- Latency, scale or cost requirements: [performance budgets](../forge-test/references/performance.md), beginning with the architect section.
- Existing application data or mixed-version rollout: [data migration design](../forge-devops/references/data-migrations.md).

Include the resulting criteria, compatibility constraints and verification needs in the build/test handoff; do not leave them as optional afterthoughts.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Applied correctness requirements

For retried mutations specify **idempotency** scope, request identity/payload binding, atomicity, retention and ambiguous-outcome recovery using [reliability](../forge-build/references/reliability.md). Include applicable [product/legal obligations](../forge-business/references/product-obligations.md) in criteria and resolve consequential unknowns.
