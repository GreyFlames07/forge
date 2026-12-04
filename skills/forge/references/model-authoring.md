# Authoring the complete Forge model

Read this before Architect, Hydrate, Build or Maintain writes model records. Use the installed contract version, not remembered annotation syntax. The files below are generated from the canonical model package and documentation; never edit the generated copies. Maintainers regenerate them with `scripts/sync_skill_model_reference.py`; `make cli-lint` rejects stale resources.

## Exact contract and selective reading

- [Wire format](model-contract/format.md): read first for envelopes, source comments, Markdown frontmatter and extracted fields.
- [Complete record signatures and semantics](model-contract/glossary.md): read the sections for the records being authored and their relationships.
- [Machine-readable schema](model-contract/model.schema.json): `$defs` specifies exact required/optional fields, enums, unions and reference restrictions. This is authoritative over illustrative prose.
- [Valid examples for every definition](model-contract/record-examples.json): keyed by the same `$defs` names; these demonstrate shape, not a connected project or facts about the customer's system.
- [Queries and maintenance](model-contract/queries.md): extraction, traceability, review and migration commands.

| Authoring concern | Schema definitions to inspect | Authoritative location |
|---|---|---|
| Project/discovery | `project_settings`, `project`, `crawler` | CLI-managed `.forge/settings.json`; optional `.forge/crawler.yaml` |
| C1 | `system_file`, `system`, `actor`, `external_system` | `.forge/system.yaml` |
| C2 and intended deployment | `containers_file`, `container`, `deployment` | `.forge/containers.yaml` |
| C3 and interfaces | `component`, `interface` | `@forge:component` in source |
| C4 code | `code` | `@forge:code` in source |
| C4 tests and coverage | `test_case`, `verification` | `@forge:test_case` in native tests; `verifies` is the sole authored criterion link |
| Container/component flows | `flow`, `flow_step`, `edge`, `parallel` | Container flows in containers envelope; component flows in `@forge:flow` |
| Business data and lifecycle | `entities_file`, `entity`, `lifecycle`, `transition` | `.forge/entities.yaml` |
| Representations and types | `data_structure`, `definition`, `data_field`, `data_type` | `@forge:data_structure`; choose inline fields, native source or contract document as one definition authority |
| Physical persistence | `storage`, `storage_location` | `@forge:storage` beside persistence implementation |
| Specifications | `specification`, `requirement`, `criterion` | `.forge/specifications/*.md`; nested requirements/criteria in frontmatter |
| Decisions and supersession | `decisions_file`, `decision` | `.forge/decisions.yaml`; explained endpoints, not invented ADR fields |
| Knowledge, contracts, runbooks | `document` | `.forge/knowledge/**/*.md`; schema-defined `kind` and `relates_to`, body supplies `content` |

Also inspect shared `id`, `reference`, `scope_ref` and the definitions referenced by each selected signature. Required fields on merged records can be supplied by extraction: do not duplicate derived file paths or put Markdown `content` in frontmatter. A snapshot is generated output, never the authored schema document.

## Complete connected example

These are real source resources, not pseudocode templates. Adapt names and facts; do not copy example intent into a customer's system.

- [System](model-contract/example/.forge/system.yaml), [containers and flows](model-contract/example/.forge/containers.yaml), [entities](model-contract/example/.forge/entities.yaml), [decisions](model-contract/example/.forge/decisions.yaml).
- [Component, code, data and storage annotations](model-contract/example/src/knowledge.py), [component-flow annotations](model-contract/example/src/review_policy.py), [worker source](model-contract/example/jobs/validation.py).
- [Specification with nested requirements and criteria](model-contract/example/.forge/specifications/knowledge_access.md), [test annotations](model-contract/example/tests/test_knowledge.py), [knowledge document](model-contract/example/.forge/knowledge/isolation.md).
- [Crawler configuration](model-contract/example/.forge/crawler.yaml) and [scope/implementation limitations](model-contract/example/.forge/knowledge/example_scope.md).

The example retains a compatibility `project.yaml` to exercise the model-only reader. New CLI projects use `settings.json`. Do not create both descriptors. C3/C4 proposals for unbuilt software belong in an explicitly proposed design document until real source anchors exist; Hydrate only emits source-owned records supported by inspected implementation.

## Validation procedure

1. Inspect `.forge/settings.json`, configured roots/comment profiles and the installed engine version. Match the bundled schema to `forge_model.schema.load_schema()`; if they differ, use the installed schema and matching documentation, or update the skills. Never silently coerce incompatible versions.
2. Read the relevant `$defs` and example payloads before editing. Preserve stable IDs, supported extensions and existing ownership. Check reference types, endpoint cardinality, nested field shapes and mutually exclusive definitions.
3. Validate complete record/envelope objects with `forge_model.schema.schema_errors(value, definition)`. For annotation payloads, prefer the actual extractor because it derives source ownership/location. For Markdown it derives content from the body.
4. Run `forge-model PROJECT_ROOT` without `--write` first. This validates the actual envelopes, Markdown, annotations and their merged graph. Resolve errors, inspect warnings and source coverage, and confirm each intended new record appears in the result. Do not treat an empty extraction or excluded file as success.
5. Review semantics: ownership, producer/consumer continuity, data authority, decision endpoints/history and criterion coverage. Schema validity does not prove intended behaviour or test execution. Use `forge-model PROJECT_ROOT --write` only when generated local artifacts are wanted.

Report actual commands/results, unresolved warnings and unverified symbols. A partial or nonzero-error extraction is not a valid delivered model. Never run customer code merely to parse annotations.

## Deployment monitoring

Declare optional `deployment[].monitoring.checks` in `.forge/containers.yaml` using the canonical deployment schema. Configure only checks supported by the actual service, with unique IDs and explicit freshness limits. Do not invent readiness endpoints or put current health, credentials, or executable commands into model records. HTTP checks run only through an explicitly invoked observer in customer-owned infrastructure; monitoring declarations alone do not schedule checks.

Use `expect.json` for API readiness so an HTML fallback returning 200 cannot pass. Every declared check is required; deployment scripts must gate success on complete matching observations. Evidence records carry the exact check configuration and its fingerprint. Changed checks require fresh observations. Example readiness demonstration: `examples/forge_workspace/scripts/health_service.py` with the `health_demo` environment; do not describe it as the business API.
