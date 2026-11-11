# Architecture reasoning and contract continuity

## Prose before structure

When exploring a design, draft purpose, boundary, actors, outcomes and candidate runtime handoffs in plain language before committing to container names. Trace trigger, synchronous/asynchronous work, durable state, external calls and material failure branches. Do not turn domain nouns or repository folders automatically into services. Distinguish proposed behaviour from observed implementation.

Evaluate relevant drivers: ownership, consistency, latency/availability, data lifecycle, trust boundaries, coupling, team responsibility, supportability and deployment complexity. Translate each consequential driver into a decision or observable criterion, not a compulsory new schema field.

## Reuse decision

For non-core capabilities compare the existing/native option with a small number of credible framework/platform/service alternatives. Explain responsibility removed, introduced code/config/infrastructure, data boundary, operating cost, lock-in and upgrade trigger. Do not adopt a platform that adds more unused roles, services or flows than the current outcome requires. Research current offerings when selecting concrete providers; product names are not standing recommendations.

## Follow the values through the flow

For each consequential handoff identify what produces the data, its shape/ownership, which boundary carries it and who consumes it. Check trigger-to-first-step, step-to-step, branch-to-target and terminal outcome. A later step may legitimately reload durable state or retain local context; make that dependency clear in existing descriptions/contracts rather than inventing wire payloads or unsupported fields.

Check branch conditions can access the values they inspect; identifiers/units/nullability and error meanings remain compatible; trust/ownership changes are deliberate; async correlation and retry semantics retain required context. Values must not appear from nowhere, disappear before use or change meaning without a defined transformation. Keep central flows at container boundaries and source-owned detail with implementation.

Record meaningful trade-offs and alternatives in explained decisions/supporting prose. Preserve the smallest truthful model: add detail when it prevents an actual design or verification mistake, not to make diagrams look complete.

## Pattern and technology selection

Start with the existing deployment model or a simple modular application unless independent scaling, ownership, availability or deployment requires a split. Event-driven work needs actual asynchronous/reliability requirements; CQRS needs meaningfully different read/write needs; event sourcing needs justified historical/replay semantics and its operational cost. An audit requirement alone does not mandate event sourcing. Gateways and layered architectures must simplify a real boundary, not provide fashionable labels.

Compare technology against data relationships/query patterns, transactions/consistency, throughput/latency, team familiarity, deployment constraints, security, operating burden and total cost/lock-in. Document the chosen trade-off and concrete trigger for reconsideration. Map planned components/code, structures and persistence responsibilities to source ownership in the build handoff without authoring imaginary implementation anchors.
