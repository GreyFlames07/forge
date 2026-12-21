# Current model ownership and evidence

## Authority

Before authoring or hydrating any record, read [the model authoring guide](model-authoring.md). It routes to portable, generated copies of the complete canonical schema, signatures, wire format and executable example. These resources ship with the skills; a customer does not need the Forge source repository.

Use the installed `forge-model --help`, shipped JSON schema and matching project documentation for exact syntax. In the Forge source repository these are `packages/model/schemas/model.schema.json`, `docs/product-model-format.md`, `docs/product-model-glossary.md` and `docs/product-model-queries.md`; customer projects need not contain those repository paths. Load the installed schema with `from forge_model.schema import load_schema`, or locate `forge_model.schemas/model.schema.json` using importlib.resources. Do not invent YAML envelopes or reuse legacy `@forge:operation`, `@forge:type`, `@forge:persistence` or `@forge:test` payloads.

The documentation model currently uses authored core 1.0.0 and generated snapshot 1.1.0; confirm versions before edits. Read the project's model descriptor in `.forge/settings.json` rather than assuming every model file has a fixed name. The backend `projectId` is commercial project identity, not a licence embedded in the architecture. Unregistered local projects are possible; do not fabricate a backend UUID.

## Ownership

| Concern | Authoritative home |
|---|---|
| C1 system, actors/external systems; C2 runtime containers | Central authored model |
| C3 components and C4 code/test cases | Source-owned annotations beside real implementation/tests |
| Cross-container flows | Central architecture; detailed component flows/steps stay with implementation ownership |
| Entities, representations and storage | Model records linked to actual ownership, structures and persistence |
| Specifications, requirements, acceptance criteria | Authored specification documents with stable identities |
| Test coverage | Single test-owned `TestCase.verifies` link with an explanation of the aspect checked; reverse navigation is derived |
| Decisions | Explained two-endpoint links, with supersession/history rather than erased rationale |
| Guides, contracts, runbooks | Linked supporting documents; do not duplicate canonical descriptions |
| Test execution/results and deployments | Separate runtime evidence/contracts, never passed/failed fields invented in the documentation model |

Core kinds include system, actor, external_system, container, component, code, test_case, flow, entity, data_structure, storage, specification, requirement, criterion, decision and document. IDs are stable lowercase snake_case, independent of names and paths; refs are `kind:id`. Test cases have one `test_case:` identity, not a second code record. Flow steps use `flow:<id>/step:<id>`. Read schema constraints before selecting reference types.

C4 detail is selective, not mandatory annotation of every class. A library is not automatically a runtime container. Entities represent business meaning; data structures represent shapes; storage represents persistence. Preserve source-native type references without pretending unsupported type semantics were verified.

## Change and freshness

`forge-model trace REF --root ROOT` follows upstream/downstream influence. `forge-model compare --root ROOT --base BASE` reports record and source changes, affected model items and gaps. This is model-inferred impact, not complete program analysis. Review unmodelled changed files and unsupported/excluded source profiles separately.

`forge-model reviews --root ROOT --base BASE --check` reports outstanding review. Scoped `--ref KIND:ID` includes downstream dependants. `maintain REF --root ROOT --action update|review|no_change --reason REASON --actor ACTOR` previews a change; apply with `--write --expected-digest DIGEST`. A changed digest means inspect and preview again. Review/no-change requires a clean committed baseline. Do not commit solely to bypass that precondition.

Updates do not count as reviews. Review assertions record who/why/which revision but do not authenticate the actor or independently assess semantics. Dirty source and missing history must remain visible. Decision supersession/history does not make retired code current; retain historical endpoints without active-flow claims.

Unknown namespaced extensions survive edits and migrations and remain unvalidated. They cannot redefine core ownership or verification links. Do not execute extension code or silently interpret arbitrary extension strings as graph edges.

## Not implemented by model extraction

Extraction does not run tests, certify security, verify business intent or schedule agents. Delivery outcomes, stage/status, task dependencies and resumable gate orchestration are separate product-plan work, not permission to invent new core records. Use supporting documents for present-day planning/handoffs and report the limitation.

## Test descriptions

Every `test_case` requires a substantive `description` of its setup/input, exercised action and expected assertions or observable behaviour. This is the test’s own explanation, not a list of criteria IDs. Each `verifies[].description` separately explains its coverage of that criterion. Preserve both in editing, extraction and rendering, including unmapped tests. Neither field records a pass/fail result.

## Entity shape convention

Prefer `entity.shape` for canonical fields or an authoritative native schema reference.
Use `@forge:entity_shape` beside code to supply that shape without a second record.
Do not author both this annotation and a central shape/canonical_structure. Separate
`data_structure` records are for alternative representations or standalone contracts.
Keep storage attached to the entity; only specify a structure for an alternative shape.
Legacy canonical_structure models remain supported; migrate references before removing records.

For scalar identity fields, preserve the native type and use `references: entity:id`
only where code or database constraints establish the association. Do not confuse
identity references with embedded `type.ref` shapes or invent links from names.
