# Forge: competitor investigation and point of difference

7 November 2026. Corrects the competitive framing in the initial commercial review. Recommendations, not adopted product decisions.

## Finding

**Forge has a materially differentiated product proposition: a customer-owned, agent-maintained software system model with connected visual views of architecture, behavior, data, decisions and verification.** OpenSpec and Spec Kit overlap with the agent workflow but are not established substitutes for this product. Coolify overlaps with operations and could be complementary. Architecture modeling tools are closer competitors for the visual understanding job; requirements tools are closer for traceability.

The original review gave too little weight to the integrated product and too much weight to the availability of individual features elsewhere. A collection of free tools is not an equivalent substitute unless it can deliver the same connected workflow at comparable effort. That substitution was asserted too readily and was not demonstrated.

This strengthens the differentiation assessment. It does not, by itself, validate pricing or demand. The right commercial test is whether customers value the maintained, inspectable system understanding—not whether another spec template improves coding speed.

## Investigation method

Inspected Forge's current model schema, model-query implementation, data projection, decision projection and verification graph implementation alongside product documentation. Inspected actual upstream source for OpenSpec and Spec Kit, not just their homepages. Other comparisons use official feature documentation; no hands-on performance comparison is claimed.

Source snapshots inspected:

- OpenSpec: `0fa4a9705c20ef1c571fe3ded74435733e4b73a1`, package metadata version `1.16.1`.
- Spec Kit: `c43849408ac0de2ca6a52f14eaae71449776057b`.
- Forge: working checkout with HEAD `6cfc59d0b6865e32f25d32fd73664625f7fada06` and substantial existing uncommitted product work. HEAD alone does not reproduce the inspected product.

Upstream default-branch source may differ from the latest packaged release. “Not found” below means no equivalent native capability was established in the reviewed source/docs; it does not mean an extension or custom implementation is impossible. No competitor software was installed or executed.

## OpenSpec: what it actually provides

Its core centers on current behavioral specifications, proposed deltas, technical design and implementation tasks. The default workflow records changes and merges accepted deltas into maintained specs. This is durable project knowledge, not merely disposable prompts.

The [spec schema](https://github.com/Fission-AI/OpenSpec/blob/0fa4a9705c20ef1c571fe3ded74435733e4b73a1/src/core/schemas/spec.schema.ts) and [requirement/scenario schema](https://github.com/Fission-AI/OpenSpec/blob/0fa4a9705c20ef1c571fe3ded74435733e4b73a1/src/core/schemas/base.schema.ts) describe names, text, scenarios and metadata. These are different from Forge's typed architecture, entity, storage, flow, decision and source-linked test records.

OpenSpec does have a built-in command called `view`, described as a dashboard. Its [implementation](https://github.com/Fission-AI/OpenSpec/blob/0fa4a9705c20ef1c571fe3ded74435733e4b73a1/src/core/view.ts) prints terminal summaries, draft/active/completed changes, task progress bars, workflow artifacts and specification requirement counts. It is not the connected graphical system explorer implemented in Forge.

Its [exploration guidance](https://github.com/Fission-AI/OpenSpec/blob/0fa4a9705c20ef1c571fe3ded74435733e4b73a1/docs/explore.md) encourages agents to draw diagrams. Therefore “OpenSpec cannot produce diagrams” would be wrong. The precise distinction is that **agent-generated explanatory diagrams are not a native suite of navigable projections from Forge's shared, validated system model**.

The [default workflow schema](https://github.com/Fission-AI/OpenSpec/blob/0fa4a9705c20ef1c571fe3ded74435733e4b73a1/schemas/spec-driven/schema.yaml) includes design decisions and task verification guidance. Its artifact dependency graph orders workflow documents; that should not be confused with a model of the customer's software architecture. Community custom schemas can add ADR and testing disciplines. No equivalent native cross-domain system graph was established in this investigation.

**Classification:** partial workflow competitor; potentially complementary specification source. Integration is a possibility, not an existing Forge capability. It is not a demonstrated replacement for Forge's visual/model product.

## Spec Kit: native workflow versus ecosystem additions

The [core toolkit](https://github.com/github/spec-kit/tree/c43849408ac0de2ca6a52f14eaae71449776057b) provides structured processes and artifacts. Its [analysis command template](https://github.com/github/spec-kit/blob/c43849408ac0de2ca6a52f14eaae71449776057b/templates/commands/analyze.md) instructs an agent to inspect consistency across specifications, plans and tasks. That is useful, but differs from Forge's deterministic typed-reference validation and shared model projections.

The [community extension catalog](https://github.com/github/spec-kit/blob/c43849408ac0de2ca6a52f14eaae71449776057b/docs/community/extensions.md) lists ER diagram generation, requirement-to-test mapping and documentation-integrity additions. The [community projects page](https://github.com/github/spec-kit/blob/c43849408ac0de2ca6a52f14eaae71449776057b/docs/community/friends.md) lists visual orchestration and dashboards, explicitly distinguishing independently maintained projects from first-party tooling.

Thus, the ecosystem is more capable than the bare core. However, listing several extensions does not prove they share consistent identities, maintain cross-domain links, propagate review state or provide Forge's integrated experience. These integrations were not installed or compatibility-tested.

**Classification:** workflow competitor plus a possible assembled substitute. The cost of assembling and maintaining that substitute belongs in the comparison.

## The closer comparisons

| Product | Native capabilities established | Meaningful difference to investigate against Forge |
|---|---|---|
| [LikeC4](https://likec4.dev/) | Architecture model, interactive drill-down, validation, exports and MCP/API context. [Dynamic views](https://likec4.dev/dsl/views/dynamic/) include scenario steps, navigation and sequence presentation. | A real alternative for architecture/flow understanding. Forge adds explicit cross-domain records for business entities, representations, storage, requirements, criteria, source-owned test mappings and decision influence. Equivalent built-in semantics across those domains were not established for LikeC4. |
| [Structurizr](https://docs.structurizr.com/features) | Multiple architecture views from one model, browser navigation, dynamic/deployment views, documentation. Its [decision explorer](https://docs.structurizr.com/server/decisions) graphs connections between ADRs. | A closer visual workbench comparison than OpenSpec. Forge's decision edges connect identifiable items across the system, and its verification/data records share that model. “Diagrams plus ADRs” is not unique to Forge. |
| [StrictDoc](https://strictdoc.readthedocs.io/en/stable/stable/docs/strictdoc_02_feature_map.html) | Structured requirements, browser editing, requirement hierarchies and navigable requirement-to-source traceability. | Requirements traceability is not unique either. Forge brings it into architecture, data and flow navigation plus agent maintenance and project operations. Equivalent native architecture/data/flow semantics were not established in this feature review. |
| [Kiro](https://kiro.dev/docs/specs/feature-specs/requirements-first/) | Requirements, technical design, sequence diagrams, data models/interfaces and executable task workflow. | It does natively generate diagrams in design documentation. The documented experience centers on specs and implementation within its agent environment; no equivalent customer-owned cross-domain model explorer was established. |
| [CodeRabbit](https://docs.coderabbit.ai/security/blast-radius) | Interactive, source-evidenced graph of changed components, dependencies, consumers and tests, tied to a reviewed commit. [PR walkthroughs](https://docs.coderabbit.ai/pr-reviews/walkthroughs) also include sequence diagrams. | Substantial overlap in visual change understanding. Forge maintains authored system intent and typed cross-domain relationships beyond an individual PR. CodeRabbit should not be dismissed as only comments on a diff. |
| [Coolify](https://coolify.io/docs/) | Application/database/service deployment and infrastructure operation. | Adjacent operations tool. It is not an established substitute for Forge's system model, and could remain the deployment platform behind a customer workflow. |

This is a targeted comparison, not an exhaustive claim of global uniqueness. Enterprise architecture/model-based engineering platforms may be relevant for larger organizations; their procurement and modeling workflows need a separate comparison before claiming Forge replaces that category.

## What is distinctive in Forge today

These observations are supported by the inspected implementation, not just the long-term product plan:

1. **One system represented through connected views.** Architecture, data, flows, requirements, criteria, tests, decisions and supporting documents use common identities and references. See the [model contract](product-model-glossary.md) and [canonical schema](../packages/model/schemas/model.schema.json). A component shown in one view belongs to the same modeled system used elsewhere.
2. **Data meaning connected to implementation and persistence.** Forge distinguishes a business entity from its structures and storage, rather than treating an ER picture as the entire data model. The [data projection](../apps/dashboard/src/data-model.ts) resolves those relationships into the view.
3. **Verification displayed in system context.** The [verification graph implementation](../apps/dashboard/src/verification-levels.ts) relates criteria and explicitly mapped tests to architecture and flows, including component-flow expansions and code ownership. It separates actual mappings from mere proximity. It does not claim that linked tests have executed successfully.
4. **Decisions connect the things they explain.** The [decision projection](../apps/dashboard/src/decision-model.ts) and [graph layout](../apps/dashboard/src/decision-graph.ts) render authored source/destination records and supersession. This gives users a path between design reasoning and affected items, beyond a folder of ADR prose.
5. **A maintained model has an explicit lifecycle.** The [query implementation](../packages/model/src/forge_model/queries.py) and [query contract](product-model-queries.md) support tracing, revision/snapshot comparison and review queues. Source changes and upstream model changes can expose downstream review work. This is model-derived impact, not complete semantic program analysis.
6. **Humans and agents consume the same knowledge.** Agents maintain records and source annotations; people inspect their visual projections, source locations and findings. The model is stored with the customer's project. This is a concrete product design, although reliable maintenance over repeated external projects still needs evaluation.

The CLI's named operations, run history and reconciliation broaden this proposition. Full dashboard execution, live deployment evidence and commercial integration should retain their documented implementation boundaries. They are not needed to establish the existing model/view distinction.

## Why the diagrams matter commercially

The diagrams are part of the working interface, not merely presentation polish. Their potential value is allowing a reviewer to move between questions without reconstructing context:

> What is this feature supposed to do? Which flow implements it? Which components and data are involved? Why was it designed this way? Which tests explicitly address its criteria? What needs review after the change?

The important benefit is **inspectable, shared understanding**. Faster coding is only one possible downstream effect. Other testable benefits include shorter onboarding, clearer design review, easier change assessment and more reliable handover. Visual usefulness can support payment even when code generation itself is no faster.

For a fair comparison, ask each tool to support the same investigation on the same application. Count setup, custom conventions, additional tools, manually reconciled links and agent effort. A generated answer in chat and a persistent navigable system model are different deliverables; compare their usefulness for the user's task rather than counting both as “has context.”

## The replacement stack is not a free equivalent

A plausible assembled alternative might combine OpenSpec for behavioral specifications, LikeC4 or Structurizr for architecture, a requirements/test-traceability tool, CI and operational tooling. That is a comparison design—not a working integration demonstrated by this review.

To reproduce Forge's relevant experience, someone must maintain common IDs, map specifications to architecture, connect entity meaning to types/storage, locate source/test records, reconcile changes, propagate review state and build consistent navigation. Separate tool availability does not remove this work. Conversely, a buyer needing only a subset may reasonably prefer one of those products and avoid Forge's additional modeling scope.

The commercial hypothesis is therefore that Forge delivers useful integration as a product. Its defensibility could accumulate through model quality, maintenance reliability, compatible extraction, navigation and project history. The individual ingredients are reproducible, but that does not make the assembled product trivial or commercially undifferentiated.

## Revised positioning and commercial judgment

Suggested category: **an agent-maintained software system workbench**.

Suggested proposition:

> **See how your software fits together—and keep that understanding connected to its code, decisions and tests as it changes.**

This describes the present model/view product more accurately than “another spec-driven development tool,” and is more precise than a broad promise to make applications safe. It also avoids making incomplete operational capabilities essential to the core sales story.

The first review's agency-only emphasis was premature. Candidate buyers should include technical leads, architects, small product teams, technical solo operators and agencies—specifically people accountable for understanding an evolving system. Compare their observed value before choosing one primary segment. Agency maintenance remains a reasonable hypothesis, not a conclusion derived from Reddit discussions about specification overhead.

My revised assessment is **stronger product differentiation, with commercial demand still unvalidated**. None of the reviewed products was established as an out-of-the-box equivalent to Forge's particular combination. That is a defensible bounded finding; “no competitors” would not be.

The next evaluation should test the actual differentiator. On an unfamiliar application, ask an operator to locate a cross-component flow, explain a data boundary, trace a requirement to a test and identify what changed since review. Compare completion time, correctness and confidence using Forge against the buyer's existing tools. Then test whether this understanding remains useful after several real changes and whether the buyer pays for continued use. Do not reduce success to generation speed or diagram count.

## Corrections to the initial review

- OpenSpec/Spec Kit: partial workflow competitors, not demonstrated replacements for the model/visual product.
- Diagrams: a substantive part of Forge's user experience; their connected semantics matter. Not every diagram feature is unique.
- Free-tool substitution: remains an alternative to investigate, not an established equivalent.
- Social criticism of specification overhead: relevant to adoption cost, not direct evidence against Forge's distinct model/view value.
- Strongest present differentiation: the connected, maintained system model and how humans/agents inspect it. Operations are a further layer.
- Commercial proof: should measure understanding, review and continuity as well as maintenance time; pricing and target segment remain open.
