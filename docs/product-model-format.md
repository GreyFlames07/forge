# Product model authoring and wire format

Implemented core contract: `1.0.0`. The [glossary](product-model-glossary.md) defines meaning and ownership; this document fixes the serialization used by the model engine.

## Central files

The CLI creates `.forge/settings.json` as the current project descriptor; validate it against `project_settings`. Its `model` object supplies model identity/system selection; Legacy `projectId` and account fields, when present, remain preserved compatibility data; the local-only product neither requires nor fabricates backend identities. `.forge/project.yaml` is a compatibility input for existing model-only projects, not a second descriptor to create alongside settings. When both exist they must describe the same project.

The default authoring layout uses one independently readable file per record. The canonical
merged model remains core `1.0.0` / snapshot `1.1.0`; this is a storage change, not a new graph.

| File | Authoritative contents |
|---|---|
| `.forge/system.yaml` | `schema_version: 1.0.0`, one `system` with actors/external systems |
| `.forge/containers/<id>.yaml` | `schema_version: 1.0.0`, one `container` |
| `.forge/flows/<id>.yaml` | `schema_version: 1.0.0`, one container-level `flow` with its steps |
| `.forge/entities/<id>.yaml` | `schema_version: 1.0.0`, one `entity` with its shape/lifecycle |
| `.forge/decisions/<id>.md` | Frontmatter owns ID, `from`, `to` and metadata; Markdown body owns `description` |
| `.forge/requirements/<id>.md` | Frontmatter owns the requirement and nested criteria; optional Markdown body owns `rationale` |
| `.forge/specifications/<id>.md` | Frontmatter owns specification metadata, scope and `requirements: [requirement:<id>]`; body explains shared intent |
| `.forge/knowledge/**/*.md` | Document metadata and relationships in frontmatter; Markdown body owns content |
| `.forge/crawler.yaml` | Discovery/exclusion/comment-profile configuration |

Example decision:

```markdown
---
id: local_model_reads
from: requirement:local_architecture
to: component:model_reader
---
Read repository files locally so the architecture tool requires no hosted backend.
```

Example requirement and referring specification:

```yaml
# .forge/requirements/local_architecture.md frontmatter
id: local_architecture
name: Local architecture
statement: Model reads operate on the selected local repository.
acceptance_criteria:
- id: local_read_only
  description: Reading the model never contacts a remote model service.
```

```yaml
# .forge/specifications/architecture.md frontmatter
id: architecture
name: Architecture
applies_to: [system:project]
requirements: [requirement:local_architecture]
```

Each requirement file must be referenced by a specification. The extractor resolves references
into the existing nested canonical model and records the requirement/criterion's own file location.
Scopes still inherit from the owning specification. IDs are independent of filenames. Duplicate
identities, missing references and orphan requirements fail rather than silently disappearing.
Do not maintain the same description/rationale in both frontmatter and Markdown body.

Compatibility: existing `containers.yaml` (containers and flows), `entities.yaml`, `decisions.yaml`
and embedded specification requirements remain readable, including through historical Git reads.
Do not keep duplicate copies of a migrated record. `forge model migrate-layout` previews changes;
apply with `--write --expected-digest DIGEST`. Migration verifies canonical model equality and
backs up exact originals under `.forge/local/layout-migrations/`. It rejects conflicting
output paths and stale input. Ambiguous requirement versions sharing one ID require explicit
reconciliation rather than an automatic overwrite. Customer source/runtime files are untouched.
`.forge/project.yaml` remains a compatibility project descriptor; initialization uses settings.

Example crawler configuration:

```yaml
schema_version: "1.0.0"
test_roots: [tests]
ignore_patterns: ["**/__pycache__/**", "**/node_modules/**", "**/.venv/**"]
comment_profiles:
  .py: ["#"]
  .ts: ["//"]
  .js: ["//"]
```

Containers supply implementation `source_roots`; test roots are discovered independently. Roots may not overlap between containers. Paths cannot escape the customer repository or traverse symlinks. Every text input is limited to 2 MB; YAML aliases, duplicate/non-string keys, non-JSON values and executable tags are rejected. The engine does not import source, execute hooks, retrieve remote schemas or automatically load extension code.

## Source records

Use explicit comment blocks. The marker selects `component`, `code`, `test_case`, `flow`, `data_structure`, `entity_shape` or `storage`; `@forge:end` closes the block. The enclosed payload is YAML. Its indentation is preserved after one optional space following the comment prefix.

```python
# @forge:code
# id: read_document
# name: Read Forge knowledge
# description: Read only a Forge knowledge document belonging to the caller project.
# component: component:knowledge_repository
# symbol: read_document
# @forge:end
```

Component container ownership can be omitted only when one source-root owner establishes it. Code and test `file` is derived from the actual source file; an explicitly supplied conflicting path is rejected. Component-flow annotations must have `level: component`. Code symbol locators are explicit; Python qualified class/function symbols are checked against the AST. Other language symbols remain unverified. Native types are linked rather than guessed. Files with no annotations and excluded/unsupported files produce coverage information.

The [example source](../examples/forge_workspace/src/knowledge.py) and [native tests](../examples/forge_workspace/tests/test_knowledge.py) show complete blocks. TestCase.verifies is the sole authored criterion link. Whole-file code records can omit symbol only when their file does not contain multiple modeled code records.

## Markdown

Specification, requirement, decision and knowledge documents start with `---` YAML frontmatter, followed by another `---` line and the Markdown body. Specifications reference requirement IDs; requirement frontmatter contains its criteria. Bodies supply specification/document `content`, decision `description` or optional requirement `rationale`; never duplicate these authorities in frontmatter. The project envelope supplies the contract version. Filenames do not determine IDs.

## Generated snapshot

Snapshot format `1.1.0` (authored core remains `1.0.0`) emits an envelope containing `schema_version`, `model`, `findings`, `links`, `locations`, `history`, `source` and `freshness`. The merged model uses singular collection keys (`component`, `flow`, `test_case`, etc.), plus `project`, `system` and `schema_version`; this differs from the plural arrays in central files only at the serialization boundary.

`model.json` contains this envelope, not an alternate editable source. Diagnostic output after a malformed required input may contain a partial model; it returns a nonzero exit status and must not be accepted as a valid snapshot. Successful output validates against `#/$defs/snapshot`.

Links describe explicit relationships and derived containment/applicability; reverse lists are obtained by target. They do not claim full program dependency analysis. Parallel flows use structured forks/all-complete joins; conditional default is `condition: else`. The validator checks syntax/topology but does not prove natural-language alternatives mutually exclusive or exhaustive.

History entries record owner, target, exact commit and semantic owner digest. Resolution requires the owner version, relationship and target to coexist in that historical model. An unavailable history warning is distinct from a broken live reference error. Lookup is bounded; increasing `--history-limit` can inspect more local commits but never fetches missing commits. Semantic model versions in history must be supported by the installed engine.

Source identity separates inspected-input digest from merged-model digest. `source.files` maps Git tracked and nonignored untracked paths to mode-and-content SHA-256 fingerprints, excluding `.forge/local/`; non-Git projects use inspected paths only. Submodules are identity boundaries. Migrated exports may have null evidence. The `repository_inventory` diagnostic records the method; comparing incompatible methods leaves source comparison unavailable. No generation timestamp or absolute checkout path is added to canonical output. Arrays representing flow order remain ordered; collection order is normalized by identity. Persisted review fields do not cause their own endless freshness invalidation.

## Validation and compatibility

Record shapes are defined in the [canonical schema](../packages/model/schemas/model.schema.json). Graph invariants are implemented by the semantic validator and tested through valid/invalid fixtures, including isolated Git histories. Exact supported core version is `1.0.0`; a future incompatible version needs a reviewed conversion rather than permissive parsing. Historical formats without a supported reader remain explicitly unavailable.

The implementation uses [JSON Schema 2020-12](https://json-schema.org/draft/2020-12) and the [jsonschema validator](https://python-jsonschema.readthedocs.io/en/stable/validate/), with format checking enabled and bundled references only.

## Update-time and upstream freshness

Authored `updated_at` and `reviewed_at` use RFC 3339 timestamps with timezones. They are persisted on their owning record; the extractor does not substitute file modification time or crawl time. Generated `freshness[reference]` becomes `needs_review` when its update is newer than its review, or an upstream update is newer than its own update/review. Findings `updated_since_review` and `upstream_updated` explain these cases. A newer downstream edit does not set `reviewed`.

Dependencies follow the directional, transitive rules in the glossary. Git baseline checks include transitive upstream source files and changes to declared update times. A verified reviewed commit can acknowledge an upstream timestamp without duplicating it in the downstream record. Missing times and missing review baselines remain unknown/unreviewed; the engine does not infer historical update times from a current crawl.

Trace/comparison/review commands, explicit metadata maintenance and snapshot migration are defined in [model queries and maintenance](product-model-queries.md).

## Entity-owned canonical shapes

An entity owns its canonical shape through optional `shape: Definition`. Define it
in `.forge/entities.yaml` or supply it once beside implementation using:

```python
# @forge:entity_shape
# entity: entity:project
# definition:
#   fields:
#   - name: id
#     type: string
#     required: true
# @forge:end
```

The extractor merges this into the existing entity; it does not create another
record or identity. Unknown entities and multiple canonical declarations are errors.
`shape` supports the same fields, code source or native document definition as
structures. Fields can reference `entity:<id>` directly, including in arrays/maps.
Separate data structures represent genuinely different request/response/event shapes.
Storage targets the entity; `structure` is needed only for an alternative representation.

Legacy `canonical_structure` remains accepted and rendered. Do not specify it together
with `shape`. To migrate, replace a canonical structure annotation with `entity_shape`,
remove the entity's `canonical_structure`, remove redundant storage `structure` pointers,
and change references to the removed canonical record to the entity. Keep any structures
that describe distinct representations. Application tables and runtime data are unchanged.

Canonical fields can retain a scalar storage type and declare an entity identity link:

```yaml
- name: workspace_id
  type: string
  required: true
  references: entity:forge_organisation
```

`references` declares an identity association, not an embedded object. Use it only
when supported by implementation or an approved contract; never infer a link from
an `_id` suffix alone. Composite keys need all key fields to identify a record;
a single constituent field must not claim to identify that record. This metadata
does not create or alter database foreign keys. Tagged `type.ref` still represents
a referenced type rather than an identity stored as a scalar.

Entities may declare `category: business | technical`. The dashboard defaults to
business entities (including uncategorized entities for compatibility); technical
entities and standalone contracts remain available through the scope selector.
Category is presentation metadata and never creates or removes relationships.

## Canonical native script metadata

Native test/deployment entrypoints are Code records beside their actual shell implementation,
using the known, versioned `extensions.org.forge.script` namespace (`native_script` schema).
Required fields are `schema_version: 1.0.0`, `operation: test|deploy`, `target`, `requires`,
`arguments`, `effects` and `relates_to` references. The actual file must be
`.forge/scripts/<operation>/<target>.sh`. Script folders need declared container source ownership
and a shell `#` comment profile. Metadata never contains a second script body or generic command
string. Context derives preferred forge test/deploy argv plus literal low-level Bash argv for the
canonical path, with repository-root CWD. The CLI transparently replaces itself with the native
script only on an explicit test/deploy request, preserving native streams and exit status.

`relates_to` generates validated `script_for` model links to affected containers, components,
flows or requirements. Compact context selects these source interfaces by relevant scope/task and
returns prerequisites, arguments, effects, help and source locations. Extraction, graph queries
and the viewer never execute a script. External agents/CI own invocation, permissions, reports and
actual deployment state. The former execution contracts and operation manifests remain retired.

### Conditional verification

With verification enforcement enabled, conditional transitions require `condition_design`:
ordered `predicates` (stable `id`, `description`), a Boolean `expression` using only predicate
names and `and`/`or`/`not`, and optional case-specific `infeasible` declarations. Forge derives
all truth vectors and their expected taken/not-taken outcome, requiring direct live
`system.condition` mappings at `flow:ID/step:ID/branch:ID/case:f_t`. Cases follow declared
predicate order; changes require mapping review. Decisions above eight predicates fail
rather than degrade to pairwise sampling. Infeasible vectors retain reason, owner and
review condition; duplicate, unknown and all-case exclusions are invalid. These checks
cover modeled decisions only; source alignment and assertion adequacy need review.

## Test-support code

`code.role` optionally declares `implementation` or `test_support`. Test-support code stays in
the architecture and context index but is not required to have tests of its own, including when
older annotations contain generated unit requirements. Conventional `test`, `tests`, `__tests__`
and `e2e` directories, `*.test.*` / `*.spec.*` filenames, and Python `test_*.py` / `*_test.py`
filenames infer test support when the role is absent. An explicit `implementation` role overrides
that inference; an explicit `test_support` role supports custom harness locations. Function and
component names do not determine classification. Product criteria, flows, interfaces and authored
`test_case` coverage mappings remain enforced.
