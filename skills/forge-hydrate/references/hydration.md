# Hydration evidence and nuanced mapping

## Inventory

Inspect application entrypoints/routes, executable services/workers, deployment definitions, package/source roots, native types/contracts, migrations/queries/storage clients, authentication/authorisation middleware, tests, asynchronous jobs/events and relevant operational docs. Sample representative paths before expanding coverage. Record excluded repositories, generated/vendor code and unsupported languages.

## Mapping decisions

- C1: infer implemented boundary/actors from actual interfaces, but confirm product purpose when undocumented. A test fixture or README aspiration is not deployed behaviour.
- C2: identify independently running applications/services/data stores by runtime evidence. Packages and directories alone do not establish a container.
- C3: identify cohesive implementation responsibilities within a container. Avoid a component for every function or arbitrary folder.
- C4: annotate important code and real test cases with actual anchors. Python AST verification and extraction-only language profiles have different evidence strength; disclose unverified symbols.
- Data: distinguish a business entity from its API/database shapes and storage. Trace ownership, foreign references, lifecycle/deletion/retention and tenancy to enforcement, migrations and queries. Do not infer deletion guarantees merely from a field named deleted_at.
- Flows: trace the real trigger, participants, branches, handoffs, asynchronous continuation and durable changes. Central cross-container flows and code-owned component detail must agree without duplicated ownership. A reachable route is not proof that a production deployment exercised it.
- Specifications: preserve documented intent and stable criteria. Label inferred requirements as candidates for user confirmation; a current bug must not become a requirement because hydration observed it.
- Tests: inspect assertions and setup. Record the exact aspect verified via test-owned links; finding a test is coverage evidence, not evidence it passes or exercises real infrastructure.
- Security: distinguish configuration/declaration from runtime enforcement. Trace both permitted and denied access; tenant columns alone do not prove isolation.
- Decisions: preserve explicit rationale and supersession. Do not reconstruct historical motives as facts. New inference belongs in a clearly identified current note/decision.

## Partial and historical models

Preserve existing IDs when symbols/files move; renames are not automatically new identities. For removed code, inspect dependants and historical references before retiring records. Superseded decisions may reference historical targets without describing them as current participants. Missing Git history must be reported rather than repaired with fabricated dates or revisions.

Keep unknown extension payloads intact. Respect the model descriptor and crawler/source profiles, including exclusions and multi-language limitations. One model currently describes one repository/system; linked external repositories are not silently crawled or assigned ambiguous local ownership.

## Review evidence

For each material inference show a source locator and what it proves, what it does not prove and whether the user needs to confirm intent. Use source comparisons to expose changed files with no modeled owner. Run structural/reference validation and semantic review separately. Do not timestamp every item as reviewed merely because extraction succeeded. Source-owned descriptions should explain actual behaviour, not generic labels such as “handles data.”

## Extraction and interpretation checks

Before bulk annotations verify configured source roots, exclusions and host-language comment profiles; annotate a representative sample and confirm extraction before expanding. Build the broadest truthful baseline, then deepen one flow/container at a time. Preserve existing useful structure instead of rewriting it to personal preference.

Record consequential interpretation rationale: why sources represent a runtime boundary or cohesive component, why a shape is a business entity, and why an area is inferred, unknown or deferred. Use actual model endpoints for decision links; otherwise retain a supporting evidence note. Source inspection establishes implementation evidence, not observed production execution; label them separately.

For each `test_case`, derive its required `description` from the test body: setup/input, action, and assertions or observable behaviour. Describe mocks or substitutes where they limit the claim. Keep that explanation distinct from each `verifies[].description`, which states the aspect of a specific criterion checked. Never infer passing execution from source alone.
