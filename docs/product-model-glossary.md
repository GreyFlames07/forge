# Forge product model glossary and signatures

Status: documentation-model design, updated 28 October 2026 following glossary review. Core contract `1.0.0` now has [machine-readable schemas](../packages/model/schemas/model.schema.json), an extractor and a semantic validator. The [wire format](product-model-format.md) specifies serialization; the [implementation report](product-model-implementation.md) records verification and limits. Execution, delivery-state and evidence-storage contracts are outside this glossary. The [product plan](product-plan.md) still owns that separate work; no implementation checklist is marked complete here.

Forge documents a system's architecture, data and flows, from high-level context down to code. Specification documents contain requirements and acceptance criteria, while linked decisions explain why the system is designed that way.

## Hierarchy

```text
Architecture — the C4 backbone
  C1 System
    Actors and external systems provide context
    C2 Containers
      C3 Components
        C4 Code (including test cases)

Data — attached to the architecture
  Entities: business meaning, ownership and lifecycle
  Structures: representations of that information
  Storage: where those representations persist

Flows — behaviour through the architecture
  Container flows: across C2 containers
    Component flows: detail within a container
      Steps link to C4 code where known

Specification documents — apply to architecture, data or flows
  Requirements: what must be true
    Acceptance criteria: observable conditions
      Test cases discovered through their verifies links

Decisions — explained links between two identifiable items
  A replacement decision can supersede earlier decisions

Supporting documents — explanations, guides and runbooks
  References to the items they explain
```

C4 remains the structural hierarchy. Data, flows, specifications, decisions and supporting documents are connected views of that same system, not competing architecture trees. Specifications may address any level. Decisions and test links can be followed in either direction without authoring duplicate reverse links.

## Signature conventions

These are language-neutral record signatures. `?` means optional, `[]` means a list, `A | B` means alternatives, and `...shared` includes Shared fields. Required lists may be empty unless the rules below say otherwise; empty information must not be presented as completed documentation or verification.

IDs are stable and independent of names, file locations and diagram ordering. References use `kind:id`, such as `component:knowledge_repository`. `Reference` is a reference to any identifiable record below; narrower types such as `ContainerRef` restrict the target kind. Nested requirements and acceptance criteria retain their own IDs so they can be linked directly. Flow steps are addressed by their flow ID and step ID.

### IDs and references

```text
ID:                  ^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$
Core reference:      ^[a-z][a-z0-9]*(?:_[a-z0-9]+)*:[a-z][a-z0-9]*(?:_[a-z0-9]+)*$
Scoped step:         ^flow:[a-z][a-z0-9]*(?:_[a-z0-9]+)*/step:[a-z][a-z0-9]*(?:_[a-z0-9]+)*$
Extension namespace: ^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$
```

An `id` contains only the local name, such as `read_document`; a reference adds the kind, such as `code:read_document`. IDs start with a lowercase letter and use lowercase letters, digits and single underscores between non-empty segments. No spaces, hyphens, uppercase letters, trailing underscores or double underscores. IDs are unique per kind within the model; flow-step IDs are unique within their flow. Requirements and criteria are unique per kind across all specifications, not just within their parent document.

Examples: `knowledge_repository`, `project_isolation`, `read_note_v2`. A flow-step reference is `flow:read_note/step:load_note`. Regex validates spelling only; Forge must also check the target kind, existence and ownership. Core kinds are `system`, `actor`, `external_system`, `container`, `component`, `code`, `test_case`, `flow`, `entity`, `data_structure`, `storage`, `specification`, `requirement`, `criterion`, `decision` and `document`. A test uses `test_case:<id>` as its one identity; CodeRef can also resolve that specialized code kind without creating a duplicate `code:<id>` record.

Paths are repository-relative. Initially a model describes one repository and one system; remote repositories are not silently resolved through ambiguous IDs. Current source identity belongs to generated model metadata, not a new user-facing architecture concept. The serialized model envelope must declare `schema_version` independently of the product version; readers reject unsupported core versions rather than guessing. Freshness review values are persisted as recorded metadata, while current source identity, changed-since-review status and reverse navigation are generated. Exact serialization and migration fixtures belong to M9.

### Shared fields and freshness

```typescript
Shared {
  id: string
  name: string
  description?: string

  updated_at?: datetime
  reviewed_at?: datetime
  reviewed_revision?: string

  extensions?: { [namespace: string]: object }
}
```

Freshness metadata applies to every identifiable item, including requirements, criteria and decisions. Forge records it when changes or review occur; agents do not manufacture dates or claim review simply because a crawl succeeded.

`reviewed_revision` is the exact Git commit SHA whose relevant source and documentation were checked. It is not necessarily the previous model snapshot, the latest commit, or a decision ID. A snapshot is a generated view of the model at a source state; it does not replace Git history.

For example, if a component was reviewed at commit A and related code changes at commit B, A remains its reviewed revision until it is checked again. Unrelated commits need not make every item stale. An absent value means no recorded review. Uncommitted changes cannot be represented as reviewed merely by recording HEAD; the generated view must disclose those changes and avoid a current-review claim.

`updated_at` is the time the item last changed; `reviewed_at` is the time it was actually checked. If an upstream item's `updated_at` is newer than a downstream item's update or review, the downstream item becomes **needs_review**, with a finding naming the upstream item and time. An item updated after its own recorded review also needs review. Compare timezone-aware timestamps, not string ordering. Missing timestamps remain unknown; a crawl never invents them.

Upstream dependencies are directional and transitive: parent architecture to children, specification to requirement to criterion to test, referenced types to their consumers, and a decision's `from` item through the decision to its `to` item. Specifications and requirements influence their `applies_to` targets. Other live references make the referencing item dependent on its target. Supersession/history links do not propagate current freshness. Cycles are traversed once and never make an item its own upstream dependency.

A later downstream update addresses the age mismatch but does not prove alignment or count as a review. A recorded review at or after the upstream change addresses the timestamp warning; a verified `reviewed_revision` can also acknowledge the upstream state. Git comparison still flags changed dependency source, even without timestamps, when a reviewed baseline exists. Without timestamps or a usable review baseline, freshness remains unreviewed rather than claiming to know when the item changed. Dirty working trees remain conservatively subject to review.

Descriptions are maintained once at their authoritative location. Shared.description is optional when a required field already carries the meaning, such as System.purpose or Requirement.statement. Components, Code (including TestCase), flows, flow steps, entities, data structures and storage still require a meaningful description; this conditional rule belongs in their schemas. Criteria and decisions explicitly require description. Other records may omit it when their required role, purpose or content is sufficient.

The engine and CLI expose [traceability, comparison, review queues and explicit maintenance](product-model-queries.md). `maintain --action update` records update time; `review` and `no_change` record an explicit rationale and exact reviewed revision. These commands do not perform semantic review themselves. Reserved extension `org.forge.maintenance` holds this bookkeeping with its owning item; previous acknowledgements remain in Git history.

### Extensibility

Every identifiable record supports the optional `extensions` field, inherited through Shared or shown explicitly on criteria and decisions. A project or integration can add information without adding mandatory fields to Forge's core vocabulary.

```yaml
extensions:
  com.example.testing:
    schema_version: "1.0"
    framework: pytest
    case_selector: "test_knowledge_access[other_organization]"
```

Each namespace uses the pattern above; choose one owned by the project or integration to avoid collisions. Payloads are JSON-compatible objects. An extension can publish a versioned schema describing its fields and any references, which Forge can validate when supported. Unknown extension payloads must survive loading, saving, migration and export without loss and be shown as unvalidated, not silently trusted or executed.

Extensions cannot redefine IDs, ownership, core field meanings or `TestCase.verifies` links. Any extension-defined references require an explicit schema declaration; arbitrary strings must not become inferred graph edges. Consumers that do not understand an extension can still read the complete core model.

This initial mechanism extends existing record types. New standalone record kinds or alternate hierarchy rules require an explicit versioned schema extension and compatibility design; they are not silently admitted as arbitrary objects. Extension loading and validation are design requirements here, not implemented capabilities.

## C1 — System context

The system's purpose, boundary, users and external dependencies. Authored centrally.

```typescript
System {
  ...shared
  purpose: string
  boundary: string
  actors: Actor[]
  external_systems: ExternalSystem[]
}

Actor {
  ...shared
  kind: "person" | "system"
  role: string
}

ExternalSystem {
  ...shared
  purpose: string
  interaction: string
  documentation_url?: string
}
```

Actors describe who interacts with the system. External systems describe dependencies outside its ownership. Business actions are expressed as named flows with triggers and intended outcomes; no separate delivery-outcome object is introduced in the documentation model.

## C2 — Containers

An application, service, worker or data store within the system. A container need not be a Docker container. Authored centrally.

```typescript
Container {
  ...shared
  system: SystemRef
  kind: string
  technology?: string
  responsibilities: string[]
  source_roots: string[]

  deployment?: {
    environment: string
    platform?: string
    location?: string
    endpoint?: string
    notes?: string
    monitoring?: { checks: {
      id: string
      kind: "http"
      path: string
      stale_after_seconds: number
      expect?: {status?: number; json?: {[key: string]: string | number | boolean | null}}
    }[] }
  }[]
}
```

Container interactions are described by flows. Derived diagram edges mean documented control progression, not necessarily a direct call or a complete dependency inventory. For example, adjacent event-driven or orchestrated steps may communicate through an intermediary; preserve that explanation rather than invent a direct dependency. Deployment entries describe the documented arrangement, not observed deployment success. Data stores can have no source roots. Overlapping source roots must not silently assign ambiguous component ownership.

Monitoring is optional and belongs to a deployment environment. HTTP monitoring requires an HTTP(S) origin endpoint without credentials, query or fragment and a root-relative path (no network-path URL). Check IDs must be unique within a deployment. Expiry is 1–604800 seconds. The observer runs explicitly in customer-owned infrastructure; declarations do not execute during crawling or dashboard reads. Keep secrets in runner configuration and health results in runtime evidence. Only HTTP checks are currently executable; external-provider adapters remain future work.

## C3 — Components

A meaningful responsibility inside a container, described beside its implementation. Examples include an account screen, authentication service or record repository.

```typescript
Component {
  ...shared
  container: ContainerRef
  parent_component?: ComponentRef
  responsibilities: string[]

  interfaces?: {
    name: string
    kind: string
    entrypoint?: string
    description: string
    inputs: (EntityRef | DataStructureRef)[]
    outputs: (EntityRef | DataStructureRef)[]
  }[]
}
```

A component belongs to one container; its parent, if present, must belong to the same container. Parent relationships cannot cycle. Interfaces explain how the component is used; not every function or decorative UI element becomes a component.

## C4 — Code

The actual implementation linked to components. Descriptions live beside code, using its documentation or annotations, and Forge extracts them rather than requiring a second separately maintained copy.

```typescript
Code {
  ...shared
  component: ComponentRef
  file: string
  symbol?: string
}
```

A Code record can identify a meaningful function, class or module. `symbol` is required to distinguish multiple modeled symbols in one file; it may be omitted for a whole-file record. Forge derives line numbers and the current source revision. Stable IDs survive file moves; unresolved locations are reported rather than silently redirected.

A description explains what the code does. Linked requirements and decisions explain the expectations and reasoning behind it. Modeling every function is not required; omitted areas remain visible as incomplete coverage rather than invented detail.

### C4 — Test cases

A test case is a specialized Code record maintained beside the actual test. Its description explains the setup, action and assertions; each verification link explains which aspect of a criterion it checks.

```typescript
TestCase {
  ...shared
  component?: ComponentRef
  file: string
  symbol?: string

  verifies: {
    criterion: AcceptanceCriterionRef
    description: string
  }[]
}
```

The Code fields are written out here to make the one ownership exception explicit: component ownership is optional for tests spanning several components. Do not create a separate Code record for the same test or invent an owning component. `file` locates the test source and `symbol` identifies the test function, method or named case within it; neither references the TestCase record itself. `component` points to an architectural component, not back to the test. A file containing several tests needs an unambiguous symbol or named-case locator. A whole-file test can omit it. Framework-specific discovery and parameterized-case selectors can use an extension when needed, rather than mandatory core fields. Forge derives line numbers and source revision as for other code.

`TestCase.verifies[]` is the only stored criterion-to-test relationship. Forge derives a criterion's test list by finding incoming links. One test can verify several criteria and several tests can verify one criterion. Each test/criterion pair has one link whose description states the scope of coverage; it must not imply that this test alone covers the entire criterion. Tests without a mapping remain visible as unmapped.

```yaml
id: reject_cross_project_note_read
name: Reject another project's knowledge read
description: >
  Create a Forge knowledge record in project A, request it from
  project B, and assert access is denied with no document content.
file: tests/test_knowledge_access.py
symbol: test_reject_cross_project_note_read
verifies:
  - criterion: criterion:prevent_cross_project_access
    description: >
      Verifies isolation when the caller knows another
      project's valid document ID.
```

The file and case above are illustrative, not an existing test or execution result. Criterion references must resolve, and duplicate test/criterion links are invalid. Neither the test nor the criterion stores test results in this documentation model.

## Flows

How behaviour proceeds through the architecture. A container flow moves through C2 containers; a component flow explains collaboration between C3 components within one container.

```typescript
Flow {
  ...shared
  level: "container" | "component"
  scope: SystemRef | ContainerRef

  trigger: {
    description: string
    actor?: ActorRef
  }

  inputs: (EntityRef | DataStructureRef)[]
  outcomes: string[]
  steps: FlowStep[]

  expands?: {
    flow: FlowRef
    step: string
  }
}

FlowStep {
  ...shared
  performs: ContainerRef | ComponentRef | ExternalSystemRef
  inputs: (EntityRef | DataStructureRef)[]
  outputs: (EntityRef | DataStructureRef)[]
  code: CodeRef[]

  next: {
    step: string
    condition?: string
  }[]

  parallel?: {
    branches: string[]
    join: string
  }
}
```

Rules:

- A container flow is scoped to its system and its internal steps name containers in that system.
- A component flow is scoped to one container and its internal steps name components in that container. An external interaction can identify an ExternalSystem; movement to another owned container belongs in the container flow.
- `expands` links a component flow to a step performed by its owning container in a container flow. It explains the step without duplicating its C2 responsibility.
- Each step has a unique ID within its flow; it is not a sequence number. The first listed step is the entry step; explicit `next` links determine subsequent execution.
- One unconditional next step is ordinary progression; conditional targets are alternatives; an empty list is terminal only when `parallel` is absent. Multiple unconditional targets are not silently interpreted as parallel execution.
- A conditional choice uses non-empty `condition` strings on every edge; reserve the exact value `else` for a default. At most one default is allowed and it is used only when no other condition holds. A choice with a default needs at least one non-default alternative. An unconditional edge cannot be mixed with conditional edges. List order does not establish priority.
- Natural-language alternatives must describe mutually exclusive cases. Overlap means ambiguous behaviour; no match without `else` means unspecified behaviour, not completion. These produce semantic-review findings when detected; Forge validates the notation but does not claim to prove prose conditions exhaustive or exclusive. Targets must resolve within the same flow. Loops are allowed.

Conditional example (successor list only):

```yaml
next:
  - {step: allow_read, condition: "Caller belongs to the note's organization"}
  - {step: deny_read, condition: else}
```

- `parallel` explicitly forks into at least two distinct branch-entry step IDs and names one join step. A fork has `next: []`; it cannot also select an ordinary successor. The join executes once after every branch completes, then follows its own `next` or `parallel`.
- Every terminating branch path must reach the named join. Branch regions must be disjoint until that join, must not terminate early or escape the region, and cannot share an inner step. A failure path must reach the join or the model must explicitly use a different sequential/conditional scenario; do not imply automatic cancellation or recovery.
- Joins do not wait for all incoming edges indiscriminately: they wait for the branches of their specific fork activation. A conditional branch inside a region chooses one path, not several completion obligations. Nested forks must be properly nested and complete before their enclosing join. Branches cannot loop back across their fork/join boundary; loops wholly inside a region remain allowed and may prevent completion.
- A join is owned by exactly one fork and has no incoming paths from outside its branch regions. Branch entries cannot have external incoming edges except their owning fork's declared branch edges. These restrictions keep synchronization explicit and statically checkable without introducing a workflow engine.

Parallel example (step bodies abbreviated; other required fields omitted for readability):

```yaml
steps:
  - id: prepare
    next: []
    parallel:
      branches: [check_schema, check_types]
      join: confirm
  - id: check_schema
    next: [{step: confirm}]
  - id: check_types
    next: [{step: confirm}]
  - id: confirm
    next: []
```

`prepare` starts both checks; `confirm` executes once after both complete. This describes documented behaviour, not a command for Forge to execute. Forks and joins must describe known synchronization; do not invent all-complete semantics from diagram ordering.

Container flows remain centrally authored. Component-flow detail stays beside implementation. Code descriptions and component-flow steps explain local behaviour; “operation” is not an additional public documentation concept.

## Data

Separate business meaning, data representation and persistence. These are parts of one data view.

### Entity

Business-significant information such as a Forge project, ticket or maintenance incident.

```typescript
Entity {
  ...shared
  owner: ContainerRef | ComponentRef
  category?: business | technical # defaults to business in the dashboard
  shape?: Definition
  canonical_structure?: DataStructureRef # legacy; mutually exclusive with shape

  lifecycle?: {
    states: string[]
    transitions: {
      from: string
      to: string
      condition: string
      flow?: FlowRef
    }[]
  }
}
```

An entity does not imply one table. Its owner is responsible for its meaning and lifecycle. Transition endpoints must name declared states. The entity is the authoritative lifecycle description; storage does not maintain a competing copy.

### Data structure

A representation of information, such as a request, response, event or stored record.

```typescript
DataStructure {
  ...shared
  component: ComponentRef
  entity?: EntityRef
  kind: "request" | "response" | "event" | "state" | "record" | "other"

  definition:
    | { source: CodeRef }
    | { document: string, anchor?: string }
    | { fields: DataField[] }
}

DataField {
  name: string
  type: DataType
  required: boolean
  description?: string
  constraints?: string[]
}
```

The type notation is recursive and unambiguous. Plain strings are restricted to known primitives; model references use a `ref` object, so an unknown string cannot silently become a valid type.

```typescript
DataType =
  | "string" | "integer" | "decimal" | "boolean" | "datetime" | "vector"
  | { ref: EntityRef | DataStructureRef }
  | { array: DataType }
  | { map: { key: "string" | "integer", value: DataType } }
  | { object: DataField[] }
  | { enum: (string | number | boolean)[] }
```

Each object has exactly one of those type keys. Field names are unique within each object, including top-level `definition.fields` and every nested `object` field list. Enum lists are non-empty, homogeneous and contain unique values. `required` controls field presence, not whether the value may be null; nullability is not implied. Map keys are limited to the supported primitive key types; unsupported key types require a referenced native definition or explicit migration review. Recursive references between entities and named structures are allowed; recursive inline definitions must be finite.

```yaml
fields:
  - {name: title, type: string, required: true}
  - {name: owner, type: {ref: 'data_structure:member'}, required: true}
  - name: members
    type: {array: {ref: 'data_structure:member'}}
    required: true
  - name: members_by_id
    type: {map: {key: string, value: {ref: 'data_structure:member'}}}
    required: false
  - name: address
    type:
      object:
        - {name: city, type: string, required: true}
    required: false
  - name: state
    type: {enum: [active, archived]}
    required: true
```

The parser recursively extracts `ref` values, validates their kind and existence, and generates reverse links even inside arrays/maps/objects. Reject `type: member`, `type: data_structure:member` and malformed tagged objects; do not interpret them as arbitrary language types. Native types belong in `definition.source` or `definition.document` instead. Constraints remain explanatory text rather than claimed executable validation.

Unsupported or ambiguous type definitions must produce a finding rather than being silently coerced. Preserve constraint explanations without claiming executable enforcement; machine-readable fixtures must verify the supported type notation.

Choose one authoritative definition: source code, an existing contract document, or modeled fields. A reference to an unsupported native type can be navigable without being structurally validated; Forge must state that distinction. Required component ownership describes the implemented structure; partial design may leave this record absent and identify the gap without inventing a component.

### Storage

Where an entity persists and which component owns that storage interaction.

```typescript
Storage {
  ...shared
  entity: EntityRef
  structure?: DataStructureRef
  owner: ComponentRef
  store: ContainerRef | ExternalSystemRef
  kind: string

  location: {
    table?: string
    collection?: string
    path?: string
    other?: string
  }

  access_patterns: string[]
  migrations_path?: string
}
```

At least one applicable location field is required. An entity can have several storage mappings. Reverse links from entities and stores are generated, not duplicated in authored lists. Security and retention obligations are requirements attached to these records.

## Specification documents

A document containing related requirements and their acceptance criteria, with explanatory prose.

```typescript
Specification {
  ...shared
  applies_to: ScopeRef[]
  content: markdown
  requirements: Requirement[]
  supersedes?: SpecificationRef
}
```

`ScopeRef` is a signature alias, not another model record:

```typescript
ScopeRef = SystemRef | ActorRef | ExternalSystemRef | ContainerRef |
  ComponentRef | CodeRef | EntityRef | DataStructureRef | StorageRef |
  FlowRef | FlowStepRef
```

CodeRef includes specialized test cases; FlowStepRef uses `flow:<id>/step:<id>`. Specifications, requirements, criteria, decisions and supporting documents are not scope targets. Their relationships use refinement, supersession, Decision endpoints or Document.relates_to instead. Those fields retain their existing reference rules.

Specifications can apply to architecture, data or flows. A system-wide security specification and a component-specific behaviour specification share the same structure. The body explains context and design; requirement statements are maintained in their records rather than independently copied into the prose.

## Requirements

What must be true. Each requirement belongs to one specification and has an ID that can be referenced independently.

```typescript
Requirement {
  ...shared
  statement: string
  rationale?: string
  category?: "functional" | "security" | "quality" | "constraint"
  applies_to?: ScopeRef[]
  refines?: RequirementRef[]
  acceptance_criteria: AcceptanceCriterion[]
  supersedes?: RequirementRef
}
```

Scope has one deterministic rule: omitted `Requirement.applies_to` inherits the specification's targets; an explicit non-empty list replaces those targets; an explicit empty list is invalid. Specification.applies_to must also be non-empty. Duplicate targets are invalid. An explicit target outside the parent scope is allowed but produces a scope-review finding, rather than silently inheriting both lists.

For that review, membership means exact identity or declared ownership/containment only: system → container → component → code, parent component → child component, entity → owner, structure → component, storage → owner, flow → scope, flow step → owning flow, and actor → owning system. Code includes tests; a test without component ownership has no inferred container ancestor. Follow ownership toward ancestors to check whether a target lies under a specification target; decision links, flow adjacency and arbitrary graph reachability do not confer containment. An entity owned by a component inside a scoped container therefore belongs to that container's scope. External systems are independent targets. Missing/ambiguous ownership produces an unresolved-scope finding.

For example, a specification targeting `container:backend_api` is inherited when the requirement omits applies_to. A requirement explicitly targeting `component:knowledge_repository` uses only that component as its scope. One targeting `container:frontend_ui` uses the frontend and flags the difference for review. Requirement.refines does not implicitly merge or override scope; it connects detailed obligations to broader ones without cycles. Security is expressed as requirements, not a separate architecture hierarchy.

Example statement: “A Forge agent must not be able to read another project's knowledge.”

## Acceptance criteria

The observable conditions that establish whether a requirement is met. Criteria belong to requirements and have independent IDs. Test cases reference them through `TestCase.verifies[]`; criteria do not store a second copy of those links.

```typescript
AcceptanceCriterion {
  id: string
  description: string

  updated_at?: datetime
  reviewed_at?: datetime
  reviewed_revision?: string

  extensions?: { [namespace: string]: object }
}
```

An example criterion is “Given a Forge knowledge record owned by another project, requesting it returns no document content and an access-denied response.” Its derived test view lists the referencing test cases and the aspect each one verifies, with navigation to their source files.

The absence of incoming verification links exposes a missing test mapping. A resolvable link establishes traceability, not execution or success. Test results, report history and evidence artifacts stay in testing systems and separate runtime integrations; they are not stored on the criterion or in this documentation model.

## Decisions

An explained connection between two identifiable items, recording why one influences the other.

```typescript
Decision {
  id: string
  from: Reference
  to: Reference
  description: string
  supersedes?: DecisionRef[]

  updated_at?: datetime
  reviewed_at?: datetime
  reviewed_revision?: string

  extensions?: { [namespace: string]: object }
}
```

The description carries the choice and reasoning. Alternatives or consequences may be explained there or in a linked supporting document when useful; they are not mandatory structured fields. A decision links exactly two endpoints; distinct consequences for other elements can have distinct explained links.

```yaml
id: enforce_isolation_on_note_reads
from: requirement:project_isolation
to: code:read_document
description: >
  Every Forge knowledge read includes the caller's project ID so that
  the data-access boundary enforces tenant isolation.
```

Ordinary containment already has fields and does not require a decision. A decision can link a specification to a component, a requirement to code, or any other meaningful pair. Forge generates navigation in both directions. Supersession links must resolve to retained records or versioned history and cannot cycle; old decisions remain available and are shown as superseded. Historical endpoint rules below prevent deleted code from breaking the current model. Editing a typo is different from replacing the choice.

### Active choices and historical references

The active decision collection records adopted choices. Unadopted options belong in supporting documents until chosen; merely drafting a link must not make it appear as adopted design. A replacement is a new decision pointing to the old one through `supersedes`, not an overwrite of the old reasoning.

Current requirements, criteria, decisions and other active records resolve their live references against the current model. A missing live target is an error. A superseded record's historical endpoints instead resolve against its preserved historical source state. Do not exempt an active broken link simply because an older version happened to resolve.

Forge's generated history index records the owning record/version, reference field, target ID and the exact commit where that target was resolved. `reviewed_revision` may supply that commit only when it contains the owning record version, that exact relationship and its target together. A commit where only the target existed is insufficient. Review time is not fabricated to repair a link. Otherwise obtain it from actual Git/model history. This provenance is derived metadata, not extra required decision fields. A missing commit, unavailable repository history or unknown provenance is shown as **historical target unavailable**, with a finding; it does not invalidate otherwise sound current records or silently resolve to a reused ID.

Example: D1 links to `code:old_reader` at commit A. At B, D2 supersedes D1 and links to `code:new_reader`; old_reader is deleted. D2 resolves in B; D1 navigates to old_reader at A. Do not keep old_reader in the live architecture just to satisfy D1. A superseded specification's nested requirements and criteria are historical in that version too; any current test or decision still targeting their retired identities must be updated or reported as a live-reference error. If a requirement is explicitly retained in the replacement specification, its stable identity remains live under exactly one current parent.

IDs must not be reused for unrelated replacements. All supersession history must remain cycle-free, including links recovered from versioned history. This requires schema/migration tests for deletion, partial clones, missing commits and replacement of parent records; Git history alone is not a promise of permanently available remote content.

### One rationale affecting several elements

Use a supporting document for a shared explanation and separate concise decisions for the local consequences. For example, `document:project_isolation_design` holds the common reasoning; one decision links it to `component:knowledge_repository` and explains scoped reads, while another links it to `component:note_cache` and explains tenant-qualified cache keys. The document relates to `requirement:project_isolation`, preserving the upstream path. Do not copy the same rationale into every link. This uses the existing two-endpoint decision and document signatures without another record type.

## Supporting documents

Guides, explanations and runbooks attached to model items.

```typescript
Document {
  ...shared
  kind: "guide" | "runbook" | "glossary" | "explanation" | "other"
  relates_to: Reference[]
  content: markdown
}
```

A runbook explains how to restore a database; a specification states what recovery must achieve. Documents can link to specifications, requirements, criteria and decisions as well as architecture, flows and data. Specialized supporting documents can use `other` and namespaced extensions when needed.

## File structure and storage ownership

This is the target product layout for a **customer repository**, not the source layout of Forge itself. Paths establish ownership; the core schemas and annotation parser implement this layout. Do not create every optional directory for a project that does not use it.

```text
customer-project/
  .gitignore
  .forge/                              # Authored documentation/configuration; tracked in Git
    settings.json                      # CLI-managed identity and model/system selection
    crawler.yaml                       # Source/test discovery, exclusions and comment profiles
    system.yaml                        # C1 system, actors and external systems
    containers.yaml                    # C2 containers, deployment descriptions, container flows
    entities.yaml                      # Business entities, ownership and lifecycle
    decisions.yaml                     # Explained two-endpoint decisions and supersession links
    specifications/
      knowledge_access.md                   # One specification, its requirements and criteria
      recovery.md                      # Another specification; filenames need not equal IDs
    knowledge/
      project_isolation_design.md       # Shared design rationale linked to model records
      runbooks/
        restore_database.md            # Supporting operational guidance
    local/                             # Generated, ignored by Git; safe to rebuild with source/history
      model.json                       # Current merged model with schema version and source identity
      indexes/
        references.json                # Forward/reverse navigation, including criterion-to-test view
        history.json                   # Historical relationship provenance derived from Git/model history
      findings.json                    # Current validation, missing-reference and coverage findings

  src/                                 # Illustrative only: retain the project's real source layout
    api/
      knowledge.py                         # Component, code descriptions and component-flow annotations
    domain/
      note.py                          # Native data structures plus their model identity/description
    storage/
      knowledge_repository.py               # Storage mappings and implementation-owned behaviour
  tests/                               # Illustrative only: tests may be colocated with implementation
    test_knowledge_access.py                # TestCase description and the ONLY stored verifies links
  contracts/                           # Optional existing customer contracts, not duplicated into .forge
    forge-work.schema.json                 # Referenced by DataStructure.definition.document when appropriate
```

### Authored files: one authoritative home

| Record/information | Stored in | Content and ownership rule |
|---|---|---|
| Project configuration | `.forge/settings.json` | CLI-managed identity and model/system selection, validated by `project_settings`. `.forge/project.yaml` remains a compatibility input for existing model-only projects; do not create a competing descriptor. |
| Discovery configuration | `.forge/crawler.yaml` | Find both implementation and test files, including tests outside container source roots; record exclusions and comment profiles. Never assume every test has component ownership. |
| System, actors, external systems | `.forge/system.yaml` | One System record with nested actors and external systems. |
| Containers, deployment descriptions | `.forge/containers.yaml` | Container collection. Deployments here remain intended descriptions, not runtime results. |
| Container flows and their steps | `.forge/containers.yaml` | Flow collection beside containers. Steps remain inside their owning flow. |
| Entities and lifecycle | `.forge/entities.yaml` | Entity collection; each entity owns its lifecycle. No independent copy on storage records. |
| Components and Code records | Implementation comments/docstrings | Component ownership and code descriptions live beside implementation; file/symbol/line locations are extracted where possible rather than copied to central YAML. |
| Component flows and their steps | Implementation annotations | One authoritative flow block beside the implementing component or coordination code. Reference other components/code by ID; do not repeat the whole flow in every participating file. |
| Data structures | Implementation annotations/native types | Identity, ownership and selected definition live beside the relevant source. Inline fields, source definition or contract document are mutually exclusive authorities. |
| Storage mappings | Persistence implementation annotations | Entity, physical store and location map to the actual persistence implementation. No central duplicate storage collection is hand-maintained. |
| Specification, requirements and criteria | `.forge/specifications/<document>.md` | One Specification per file. YAML frontmatter contains its metadata, applies_to and nested requirements/criteria. Markdown body is Specification.content. |
| TestCase and verification links | Native test files | Test description, identity and verifies entries live beside the test. The criterion's test list is generated from these entries, never stored in specification frontmatter. |
| Decisions | `.forge/decisions.yaml` | Decision collection, including retained superseded choices or explicit links to their preserved version history. Shared rationale can live in a linked knowledge document. |
| Supporting Document | `.forge/knowledge/**/*.md` | YAML frontmatter contains identity, kind and relates_to; Markdown body is Document.content. |
| Review metadata and extensions | The owning record's file/annotation | Persist reviewed_at/reviewed_revision and declared extension payloads with the record, not solely in a disposable cache. Current freshness is derived from that metadata and current source. |

Record signatures describe the merged model, not a requirement to redundantly author extracted file paths. A test's file and symbol, for example, can be obtained from its source annotation and location. Native descriptions reused from docstrings must have one selected authority; do not maintain a competing copy in YAML.

Specifications keep canonical requirement statements and acceptance criteria in frontmatter so they are identifiable and machine-readable. The body explains them or references their IDs; rendered views can display those records in prose without making a second authored copy. File renames do not change IDs.

### Generated files and Git history

The `.forge/local/` names above establish the proposed default local output locations. They contain generated views/indexes, not authoritative edits. Regeneration reads tracked records, source annotations and recorded source history. A hosted dashboard may store equivalent generated data in customer-controlled storage instead; it must not become a competing source of authored documentation.

Add this ignore rule to the customer repository during product initialization:

```gitignore
.forge/local/
```

Do not ignore `.forge/` as a whole: its authored records and specification documents belong in Git. Do not write secrets, credentials or test-result history into these documentation files. Results stay with testing systems or separate runtime integrations.

`model.json` includes merged authored records and derived source locations; `references.json` supplies navigation without adding another author-maintained relationship list. `findings.json` records current diagnostics, not test success. `history.json` is a rebuildable lookup index, not an archive replacing Git: deleting it must not erase tracked decisions or recorded review metadata. If source history is shallow or unavailable, historical targets remain explicitly unavailable until that history is restored. Reproducible reconstruction requires retaining the relevant commits and their schema/migration support.

### Adjacent product files, outside this glossary

The broader product plan also reserves `.forge/operations.yaml`, `.forge/outcomes/` and `.forge/scripts/` for execution and delivery features. They remain separate from this documentation model; no test results, runner jobs or duplicated acceptance criteria are introduced here. Agent skill folders and CI workflow files remain at their platform-required discovery locations.

### Forge's own repository

```text
forge/                                 # This development repository
  docs/product-model-glossary.md             # Definitions, signatures and storage ownership
  packages/model/schemas/              # Canonical versioned schemas, bundled with products
  packages/model/                      # Extraction/validation implementation and its tests
  packages/cli/templates/project/      # Templates used to initialize customer .forge/ files
  skills/                              # Canonical agent instructions for maintaining the model
  examples/                            # Generic customer-model fixtures
  apps/dashboard/                      # Consumes the same schemas and generated model
```

Schema resources ship with Forge; customers do not manually copy this repository's schema directory into their project. The implemented annotation syntax, YAML envelopes and metadata serialization are defined in the [wire format](product-model-format.md). Do not create or move customer files merely because this glossary was updated.

## Documentation model boundary

C1–C4, data, flows, specifications, requirements, acceptance criteria, decisions and supporting documents form the documentation model. Runner operations, tasks, delivery outcomes, gates, run records and audit events belong to separate product contracts; their product-plan work is outside this glossary.

## Model integrity and next implementation work

Keep the implementation small, but enforce these essentials:

- Unique stable IDs and typed references; active references must resolve, historical references use preserved provenance, and unavailable history is explicit. No ambiguous ownership or unrelated ID reuse.
- Single ownership of requirements and criteria; generated reverse links instead of duplicate authored relationships. In particular, only TestCase.verifies stores test-to-criterion links; validate its references and reject duplicate pairs.
- Valid C4 containment, explicit requirement scope inheritance, flow scope, lifecycle states, branch/fork/join rules and supersession/refinement chains; recursively validate data-type references.
- Descriptions and facts maintained once; source moves retain identity or produce a clear finding.
- Honest partial coverage and missing-test mappings. A documented link is not proof of runtime behaviour.
- Exact reviewed commit identity and visible uncommitted changes; no automatic promotion of extraction to semantic review.
- Explicit compatibility tests preserving authored data, decision reasoning and concurrency before any incompatible schema ships.

Machine-readable schemas, generic valid/invalid fixtures and dedicated model tests now implement this documentation-model baseline. Dashboard integration and conversion from older contract versions remain separate work; structural validation does not replace semantic review or runtime verification.

### HTTP response assertions

Monitoring checks optionally accept `expect: {status: 200, json: {status: ready}}`.
Status defaults to 200 and must be a 2xx code. JSON expectations are a nonempty map
of top-level keys to scalar values; each key must be present and exactly equal
(including type), while extra response keys are allowed. Responses larger than
64 KiB or invalid JSON fail JSON assertions. Bodies are never persisted. All
checks are required. Each observation carries the authored configuration and a
SHA-256 fingerprint over `[container reference, environment, resolved URL, check]`
serialized with sorted keys and compact JSON separators. This detects configuration
drift; it is not a signature or proof against a compromised evidence publisher.

### Test execution evidence and local observation settings

Authored `test_case` records describe what tests do; `verifies` links document their
criterion coverage. Execution outcomes belong to the versioned execution result
contract (`contracts/execution/result.schema.json`), not to model annotations.
Use `.forge/operations.yaml` `case_tests` to explicitly map native framework IDs to
`test_case:<id>`. The runner normalizes supported native reports or validates direct
language-neutral results, preserving passed/failed/skipped/error outcomes, unknown
durations, completion/collection timestamps and run/source/environment identity.
Missing or unmapped results never count as passes. Dashboard execution panels mark
results from different revisions or working trees rather than treating them as current.

Legacy project `monitoring` interval/environments settings remain readable for
compatibility but are inert. The dashboard runs checks only on explicit request.
Check expiry remains in the container's monitoring declaration.
Scalar fields may declare `references?: EntityRef` alongside their native `type`.
This is an explicit identity association, not an embedded shape or a claim that
Forge creates a database foreign key.
