# Forge Delivery Rethink Plan

## Intent

Forge should help an AI-led team define a coherent product outcome, build it,
and prove it against isolated, deployed infrastructure. It should not impose a
test-runner or test-impact workflow through the CLI.

## Target Direction

- **Skills update:** add `forge update skills` to refresh only a project's
  `forge/skills/` content from the installed Forge package.
- **Audit Markdown:** render fenced `mermaid` blocks in knowledge Markdown in
  both the live audit server and static audit artifacts.
- **Knowledge plans:** promote project plans from passive notes to
  first-class, referenceable knowledge documents.
- **Flow-complete delivery:** replace the thin-slice philosophy with an
  approved, coherent scope evaluated through the business and runtime flows
  it must satisfy.
- **Verification system:** add a `forge-test` skill and a reusable external
  reference harness. The harness tests isolated snapshot-based deployments,
  not user data, and returns structured evidence for an AI repair loop.
- **Independent test authority:** only an external `forge-test` subagent may
  rewrite tests. It must classify a failure before changing a test; build
  agents may change implementation but cannot weaken test or anchor files.
- **No Forge test CLI:** remove the CLI test-impact, scaffolding, and
  CI-installation workflow.

## Agent Handoff: Forge Framework Context

Give this section to an agent before asking it to implement any item in this
plan.

### What Forge Is

Forge is a Python CLI and skills-first framework for describing a system,
building it from a shared architectural model, and auditing the merged model.
It keeps C1/C2 architecture in central Forge files and C3 implementation
detail next to code. Forge is not a generic test runner, CI platform, or
application framework.

The authoritative architectural workspace lives in the target project at:

```text
forge/
  system.yaml       # system purpose, actors, business actions, security
  containers.yaml   # runtime containers, source roots, deployment, flows
  entities.yaml     # lifecycle, ownership, persistence, entity security
  decisions.yaml    # durable architecture and delivery decisions
  crawler.yaml      # source/comment scanning configuration
  knowledge/        # referenceable Markdown plans, runbooks, testing docs
  skills/           # project-local Forge skill copies
```

Current code-owned annotations are:

```text
@forge:component
@forge:type
@forge:persistence
@forge:operation
```

`@forge:operation` is especially important: it declares the operation's input,
return shape, logic, participation in a container flow, local ordering,
branches, and handoff. The crawler merges central schema and these annotations
into one model used by context and audit.

### Current CLI and Repository Layout

The active CLI surface is currently:

```text
forge init
forge context
forge audit
forge crawl
forge knowledge
```

Relevant implementation locations:

```text
src/cli/commands/       # CLI subcommands
src/cli/crawler.py      # schema + annotation extraction and validation
src/cli/commands/audit.py
src/cli/assets/audit_template.html
skills/                 # canonical editable Forge skill sources
src/cli/resources/      # package mirror created by sync_package_resources.py
tests/                  # pytest coverage for CLI/crawler/audit behavior
```

`forge init --force` is a full scaffold rewrite and must never be used as a
skills updater. Packaged skills are copied into `forge/skills/`; agent-surface
directories in initialized projects symlink to those project-local skills.

### Delivery Philosophy Being Adopted

Replace the existing thin-slice language with **flow-complete delivery**.
Work toward one meaningful actor/system outcome that has a trigger, complete
runtime handoffs, success/rejection/recovery outcomes, durable state, security
behavior, and explicit acceptance conditions. Do not present a helper,
endpoint, database write, or individual operation as a deliverable flow.

Implementation may be sequenced internally for velocity, but the release unit
is the complete flow. Do not inflate scope with speculative future work.

### Planned Changes Versus Existing Behavior

The following are planned, not currently implemented:

- `forge update skills` that writes only `forge/skills/**` in an existing
  project.
- `@forge:test` annotations, test-source discovery, and test charters.
- A `forge-test` skill and an external reference verification harness.
- `forge/verification.yaml`, `forge/verification-codes.yaml`, and
  `forge/verification/reporting.yaml`.
- SQA audit views that ingest external report artifacts.
- Mermaid rendering for fenced Mermaid blocks in knowledge Markdown.

Do not assume a planned command, schema, report file, or annotation already
exists. Add it deliberately with crawler validation, package-resource sync,
tests, and audit rendering where it belongs.

`forge update skills` records a baseline package-content manifest at
`forge/skills/.forge-skill-manifest.json`. For every managed file it records
the installed version and content hash. An update compares baseline, local,
and upstream hashes: update when local matches baseline; preserve a local-only
edit when upstream matches baseline; report a conflict only when both local
and upstream changed. Default behavior never overwrites a genuine conflict;
`--force` explicitly selects packaged upstream content.

### Testing and SQA Direction

Forge will not regain a `forge test` CLI command. `forge-test` is an
independent SQA skill; an external runner executes isolated, snapshot-seeded
deployments and gathers framework reports plus remote evidence. The build
agent may modify implementation; only the independent test authority may
modify tests after a `TEST_*`/approved `META_*` verdict. Protected anchors are
never autonomously modified.

Framework reports are evidence, not Forge guesses. Normalize JUnit/pytest/
Playwright case results, language-specific coverage (such as JaCoCo or
coverage.py), OTel path evidence, and redacted state/verdict artifacts. Keep
framework coverage, trace-path coverage, and flow-model coverage separate.

All Forge-owned verification configuration, charters, anchors, normalized
reports, and generated run evidence live under `forge/`. In particular,
`forge/verification/runs/` is generated and ignored by Git; Forge does not
create a parallel `.forge/` state directory for this system.

### Audit Design Constraints

Use the existing Forge audit design language:

- sticky horizontal subnav, not a new sidebar;
- white cards, pale toolbar, gray borders, compact rounding, system font;
- Forge coral accent (`--accent`), muted metadata, and the existing dashboard
  shell/toolbar/section/card patterns;
- static artifacts and live server must remain read-only with respect to the
  target project except when `--artifact` writes its explicit output file;
- only redacted normalized external evidence may be embedded in audit HTML.

### Working Rules

1. Read the relevant Forge schema, skill, crawler, and audit code before
   changing behavior.
2. Reuse the crawler's typed references (`flow:`, `operation:`, `entity:`,
   `container:`, and later `plan:`) rather than inventing parallel ids.
3. Keep source `skills/` canonical; run `make sync-package-resources` after
   skill changes so `src/cli/resources/skills/` matches it.
4. Make the smallest coherent change. Avoid new framework dependencies unless
   a proven report adapter or required integration needs one.
5. Keep external runner credentials, raw snapshots, PII, tokens, and raw logs
   out of the repository and audit artifacts.
6. Write/adjust pytest coverage for any changed crawler, CLI, or audit
   behavior. Validate with the project commands below.

```bash
make lint
make typecheck
make test
make compile
make build
```

### Suggested Task Prompt

```text
You are working in Forge, a Python skills-first architecture CLI. Read the
Agent Handoff: Forge Framework Context section in
docs/forge-delivery-rethink-plan.md before starting. Implement only the
specified plan phase; preserve existing Forge audit theming and CLI behavior
outside that phase. Treat planned artifacts as new work, not existing APIs.
Run the relevant Make targets and report the exact files, validation evidence,
and any unresolved design constraint.
```

## 1. Add a Skills-Only Update Surface

Provide:

```bash
forge update skills
forge update skills --project-dir .
forge update skills --skill forge-build --dry-run
```

Rules:

- Discover an existing Forge project; never initialize or scaffold one.
- Read the packaged skills through `importlib.resources`.
- Limit writes to `forge/skills/<skill>/`.
- Report created, updated, and unchanged files; `--dry-run` writes nothing.
- Do not change schema files, knowledge docs, agent-surface symlinks,
  application source, or project configuration.
- Define overwrite behavior for locally edited skills before implementation;
  the safe default is to report a conflict and require explicit force.

## 2. Render Mermaid in Knowledge Markdown

The audit template already loads Mermaid and renders Forge-generated graphs.
Extend the Markdown-to-HTML conversion so a fenced block tagged `mermaid`
becomes the same DOM structure used by those graphs:

```html
<div class="mermaid-graph" data-mermaid-rendered="false">
  <pre class="mermaid">flowchart LR ...</pre>
</div>
```

Reuse the existing client-side rendering function. Verify output for a
knowledge document containing a Mermaid block in both `forge audit` live mode
and `forge audit --artifact` mode.

## 3. Make Knowledge Plans First-Class

Keep plans as repo-native Markdown. Add a deliberately small frontmatter
contract rather than a separate planning database:

```yaml
type: plan
status: proposed | approved | in_progress | complete
refs: [flow:checkout, container:backend_api]
acceptance_flows: [checkout]
depends_on: [plan:payments-foundation]
```

Discovery questions to answer with a real project before adding automation:

1. Is a plan descriptive, or does it own approval and completion state?
2. Which plan fields must be machine-validated, versus free-form Markdown?
3. Should an approved plan be included automatically in scoped context, or
   only when attached to the requested object?

The first implementation should validate and index the metadata, surface it
in audit/context, and add a focused `forge knowledge plan` view. Avoid a plan
execution engine until the document workflow proves insufficient.

## 4. Adopt Flow-Complete Delivery

Replace references to "one thin build slice" in `forge-build`,
`forge-schema`, `forge-review`, framework docs, and README with:

```text
clear product scope -> explicit flows and acceptance conditions
-> implement the coherent outcome -> deploy -> exercise real flows
-> close observed gaps -> release
```

The boundary is an approved outcome that can be evaluated end-to-end, not an
arbitrarily small code change. It still excludes speculative future scope.

### What Counts as a Meaningful Flow

A delivery flow is a complete actor or system outcome with a clear beginning,
an observable end, and all runtime handoffs required to make that end durable.
It must include:

- the actor/system trigger and meaningful input classes;
- the complete cross-container path, including required asynchronous handoffs;
- the success outcome and every material rejection, recovery, or alternative
  outcome; and
- the resulting entity/persistence state, security boundary, and user-visible
  or system-visible confirmation.

An endpoint, helper, database write, screen component, or one operation step
is not a delivery flow by itself. It is supporting implementation inside a
flow. Split work only when two outcomes are independently releasable and
verifiable, not to make code changes appear smaller.

### Flow-Complete Delivery Contract

For each approved release outcome, Forge must produce a flow delivery charter
before implementation. The charter records the actor, trigger, complete path,
all material outcomes, entities changed, security constraints, acceptance
conditions, dependencies, and explicit non-goals. The implementation can be
sequenced internally for speed, but it is not considered delivered until the
whole chartered flow is executable in the isolated deployment.

```text
approved outcome
  -> complete flow charter and acceptance conditions
  -> implement every required container/component handoff
  -> deploy the coherent outcome
  -> verify success, rejection, recovery, and security behavior
  -> repair gaps from evidence
  -> release
```

This replaces both tiny-slice delivery and uncontrolled "build everything"
work. Velocity comes from one clear target and fewer handoffs between planning
and implementation; clarity comes from treating each flow as a complete
contract rather than a chain of disconnected tasks.

### Flow-Complete Definition of Done

A flow is ready to release only when:

- its trigger reaches every required runtime and local operation handoff;
- every declared success, rejection, and material branch has a defined and
verified outcome;
- required entity state transitions and durable side effects are observable;
- authorization, ownership, and sensitive-data obligations hold across the
whole path;
- operational/recovery behavior is defined for meaningful dependency failure;
- its acceptance conditions are satisfied in an isolated deployed environment;
- all intentional exclusions are recorded as accepted risk, not silently left
  as partial implementation.

### Flow Clarity Gate

Flow completeness is about semantic clarity, not a fixed number of containers
or scenarios. Before approval, `forge-schema`, `forge-review`, and
`forge-build` must be able to state in plain language: who triggers the flow;
what each handoff is responsible for; every meaningful success, rejection,
and recovery result; what state must change; and what evidence proves the
result. If that cannot be stated without hidden assumptions, ambiguous branch
conditions, or an unbounded scenario matrix, clarify the model or split it
into independently meaningful outcomes. Do not split merely to create smaller
tasks.

## 5. Build a Skill-Led Verification System

Remove the `forge test` CLI surface and its test-impact configuration,
generated QA state, scaffolding, and CI workflow installer.

Instead, revise `forge-build` and add a dedicated `forge-test` skill. Forge
also ships a reusable **external reference verification harness**, but not a
`forge test` command. The project can adopt the harness directly or adapt its
protocol to its own CI/CD runner.

The harness runs against an isolated deployment seeded from safe snapshots;
it never runs on actual user data. Each run uses a distinct data namespace,
enforces teardown, and exposes only redacted, run-scoped evidence.

`forge-test` owns test design and is the only agent allowed to rewrite test
code. It should require:

- an acceptance-flow inventory derived from the Forge schema;
- a target isolated deployment and explicit snapshot/data lifecycle;
- external user/API interactions only, with observable post-conditions;
- secrets supplied by the runner environment, never committed into plans;
- evidence artifacts: run URL/environment, timestamps, screenshots/logs, and
  flow-level pass/fail results;
- a short repeat-and-fix loop after deployment.

The project owns CI/CD invocation. Forge provides the verification contract,
reference harness, architecture context, and agent routing; it does not become
the project's test command.

### Independent Test Authority and Repair Routing

The build agent must not be able to resolve a failure by editing its own
grading rubric. Use separate worktrees/permissions and CI diff checks:

| Failure verdict | Permitted writer | Permitted paths |
| --- | --- | --- |
| `IMPL_*` | build agent | implementation paths only |
| `TEST_*` | external `forge-test` subagent | generated/test paths only |
| `SPEC_*` | schema agent or human reviewer | specification paths only |
| `FLOW_*` | build or schema agent after evidence review | implementation and/or flow-spec paths |
| `SEC_*`, `UNDETERMINED_*`, `ENV_*` | human gate | no autonomous repair |

The external test subagent receives the structured failure packet and decides
whether the test is defective. It may patch test code only after a `TEST_*`
verdict; it cannot edit implementation, verification anchors, or acceptance
contracts. A CI policy rejects a patch outside the verdict's permitted paths.
This enforcement matters: subagent separation reduces correlated reasoning,
but permissions prevent a mistaken or optimizing agent from bypassing it.

### Verification Contracts and Reference Harness

Add three project-owned, machine-readable artifacts:

```text
forge/verification.yaml        # invariants, flow contracts, and security matrix
forge/verification-codes.yaml  # stable diagnostic verdict registry
forge/verification/tests/      # independent framework-native test cases
forge/verification/anchors/    # small, protected executable framework-native tests
forge/verification/runs/       # generated, gitignored normalized reports/evidence
```

`forge/verification.yaml` holds the declarations from which the harness can
compile checks. Keep the first version deliberately closed and small:

```yaml
schema: forge.verification

invariants:
  - id: create_workspace_flow_is_idempotent
    target:
      ref: flow:create_workspace
      execution: remote
    kind: idempotent

  - id: workspace_name_normalization_is_idempotent
    target:
      ref: operation:normalize_workspace_name
      execution: unit
    kind: idempotent

flows:
  - flow: create_workspace
    required_operations:
      - create_workspace_request
      - persist_workspace
    terminal_assertions:
      - The workspace is retrievable by its owner.

security:
  authorization_matrix:
    - actor: signed_in_user
      action: create_workspace
      resource: workspace
      effect: allow

anchors:
  path: forge/verification/anchors
  manifest: forge/verification/anchors.yaml
```

The initial invariant set should be limited to forms that compile
deterministically: `range`, `roundtrip`, `idempotent`, `conserved`,
`monotonic`, and `total` (no 5xx for schema-valid input). Add new forms only
with a concrete compiler and oracle.

Remote invariants target a public flow or interface surface and are proven
through its declared browser, HTTP, CLI, or event entrypoint. An operation may
be an invariant target only with `execution: unit`: it is a focused, in-process
test using `entrypoint.kind: function`, and it must never be presented as
deployed black-box or flow-complete evidence. Operation refs remain valid
trace-path and coverage obligations for remote flow tests.

Anchors are ordinary executable test files in the project's own test framework
stored beneath `forge/verification/anchors/`, with `@forge:test` annotations
immediately above the actual cases. `anchors.yaml` maps each protected test to
its Forge refs, isolated profile, stable seed/fixture, and expected observable
outcome. The external runner executes these files using the project framework;
Forge does not define another test language or compiler. CI/CODEOWNERS protects
both the anchor tests and manifest from agent edits.

Independent, non-anchor test cases live under `forge/verification/tests/` and
also carry `@forge:test` immediately above the actual framework case. Existing
project tests may be mapped during migration, but new Forge-managed tests and
all Forge verification state remain under `forge/`.

The harness compiles and runs the verification contract against the isolated
deployment. It carries `forge.flow.id`, `forge.operation.id`,
`forge.container.id`, `forge.step.id`, and `forge.verification.run_id` as
stable OpenTelemetry attributes. Assertions compare these attributes and
redacted state observations, not fragile display names or unrestricted raw
logs/database access.

For every failure, the harness produces a machine-readable packet containing:

- a stable verdict code, confidence, permitted/forbidden edit paths, and
  human-gate flag;
- deterministic re-run classification and seed/reproduction details;
- expected versus actual flow-path signature derived from Forge references;
- redacted request/response, state diff, correlated trace excerpt, and last
  passing baseline when available;
- a clearly marked, non-authoritative source/locus hint.

The code registry groups failures into `SPEC_*`, `IMPL_*`, `TEST_*`, `FLOW_*`,
`SEC_*`, `ENV_*`, and `META_*`, plus `UNDETERMINED_*` for ambiguous evidence.
Security, environment, anchor-tamper, and underdetermined failures are always
human-gated. Stable codes are the protocol; prose is supporting evidence.

`forge/verification-codes.yaml` is a versioned machine-readable registry. Each
entry includes the stable code, domain, fault verdict, required evidence,
classification rule, confidence policy, repair scope, forbidden paths,
human-gate flag, autonomous-retry flag, and documentation reference:

```yaml
schema: forge.verification_codes

codes:
  - code: FLOW_STEP_UNREACHED
    domain: FLOW
    verdict: implementation
    classification:
      kind: rule
      when: required_trace_step_missing
    evidence_required: [expected_path, actual_path, trace_ref]
    confidence: high
    repair_scope:
      kind: flow_participant_source_roots
    forbidden_paths:
      - forge/verification/tests/**
      - forge/verification/anchors/**
      - forge/verification.yaml
    human_gate: false
    autonomous_retry: true
    docs: forge/knowledge/testing/verdict-codes.md#flow-step-unreached
```

The harness classifier is deterministic and rule-based; it does not delegate
verdict selection to an agent. A rule may emit a named verdict only when its
required evidence is present and its confidence policy is met. Otherwise it
emits `UNDETERMINED_*` and stops autonomous routing. Agents may inspect and
challenge evidence but cannot promote an ambiguous failure to a more permissive
verdict.

Repair paths are derived from the Forge model rather than hand-maintained
globs. `flow_participant_source_roots` resolves the failing flow's declared
container `source_root` values, narrowed by the first divergent operation/span
when evidence supports that narrowing. Test verdicts resolve only to
`forge/verification/tests/**`; schema verdicts resolve only to the specific
central Forge files named by the failed reference. The packet records the
resolved paths and the model refs used to derive them so CI can enforce and
audit the decision.

Keep adversarial grading thin at first: anchors and one or two low-cost,
contract-layer negative controls run on every change; the full negative-control
corpus and mutation testing run as bounded periodic gates with explicit cost
caps. A suite must prove it can fail before its result is trusted.

Define the controls alongside anchors:

```text
forge/verification/negative-controls.yaml
forge/verification/negative-controls/
```

A negative control is a deterministic, intentionally wrong oracle input or
known-broken evidence fixture that the affected test must reject. Fast controls
operate at the contract/state/trace assertion layer and do not require a second
deployment: for example, a response that violates the public schema, a state
diff with a missing persistence effect, or a trace signature missing a required
operation. The periodic corpus may additionally include protected historical
regressions, deliberate deployment faults, and bounded mutants. The manifest
maps each control to required `@forge:test` ids, flow/profile, expected failing
verdict, and cost class. A control that passes emits `META_NEGATIVE_CONTROL_PASSED`.

### `@forge:test` Scenario Annotation

Do not annotate a *skill*: skills are guidance, not architecture. Annotate the
real test scenario so the crawler and audit can relate executable test coverage
to the Forge model. `@forge:test` supports both focused unit tests and
deployment-backed E2E tests.

Use one annotation per test case, adjacent to the test code:

```yaml
@forge:test
id: create_workspace_happy_path
flow: create_workspace # optional; omit for a focused unit test
testing_technique:
  - black_box
  - state_transition
case:
  kind: happy_path # happy_path | alternate | failure | boundary | authorization | recovery
  name: owner_creates_a_workspace
actor: signed_in_user
entrypoint:
  kind: browser
  surface: /workspaces/new
covers:
  - flow:create_workspace
  - operation:create_workspace_request
  - operation:persist_workspace
  - entity:workspace
preconditions:
  - The actor has no existing workspace with this name.
asserts:
  - A newly created workspace is visible to its owner.
  - The workspace remains visible after a fresh session.
evidence:
  - screenshot
  - trace
tags:
  - critical
  - regression
```

Rules:

- `id`, `testing_technique`, `case`, `covers`, and `asserts` are required.
- `flow` is optional. A test without it must cover at least one `operation`.
- `covers` uses typed, known Forge refs such as `flow:`, `operation:`,
  `entity:`, and later `plan:`; it is intentionally small.
- `actor` is optional.
- `browser`, `http`, and `cli` entrypoints require `surface`; `function` is
  permitted for focused unit tests.
- `asserts` describes externally observable outcomes, not private method calls.
- `preconditions` captures required domain state, rather than duplicating test
  setup code.
- `tags` lets an external runner select suites such as `critical`, `smoke`, or
  `regression`.
- The test runner, deployment URL, credentials, retries, fixture mechanics,
  and seeded test data remain runner configuration, not committed annotation
  data.

The crawler should expose scenarios and coverage references. The audit should
render a **Verification** section that groups scenarios by flow and highlights
flows, branches, security constraints, and lifecycle transitions with no
linked scenario. It should also render the most recent external harness result
as evidence, never execute a test itself.

### How `forge-test` Derives Strong Tests

`forge-test` should generate a test charter before writing test code. The
mandatory charter and coverage ledger are defined below; at minimum it must:

1. Start with each business action and its container flow trigger, steps,
   branches, and declared outcomes.
2. Trace participating `@forge:operation` annotations to capture input,
   returned shape, local ordering, and cross-container handoffs.
3. Add entity lifecycle transitions, security constraints, and attached plan
   acceptance flows as cases when they are externally observable.
4. Produce a scenario matrix covering success, every meaningful branch,
   boundary and rejection partitions, authorization, state/persistence,
   idempotency/replay, recovery, and environment-specific behavior.
5. Write and run tests through the isolated deployed browser/API/CLI surface
   when validating a flow; use `function` only for focused unit behavior.
   Record the scenario-to-model mapping with `@forge:test`.

The test code is the executable truth. The annotation is a compact coverage
map, not a duplicate script written in YAML.

### Mandatory Test Charter

Before writing or changing tests, `forge-test` must create or refresh exactly
one charter per delivery flow at
`forge/knowledge/testing/<flow-id>-charter.md`, with `type: test_charter` and
`refs: [flow:<flow-id>]`. A release plan may link several flow charters, but a
charter never spans multiple flows. This is the SQA design used to generate or
author tests; it is not optional documentation.

| Charter section | Required content |
| --- | --- |
| Scope | business actions, flows, entities, components, operations, plans, and profiles in scope |
| Intent and risk | user/system goal, protected assets, risk level, exclusions, and accepted risk |
| Model trace | trigger, runtime steps, local operation order, branches, outcomes, and data handoffs |
| Oracles | surface, contract, relation, state, trace-path, audit/log, and security oracles as applicable |
| Test-design rationale | scenario families, techniques, partitions, and oracle choices justified against the flow's derived obligations; no manually maintained scenario inventory |
| Environment matrix | profile, entrypoint, dependencies, snapshot, namespace, setup, and teardown contract |
| Exclusions and accepted risk | structured frontmatter entries for deferred or not-applicable obligations, each with a typed Forge ref, rationale, decision reference, and owner |
| Execution policy | ordering, retry/determinism policy, resource budget, and escalation owner |

The charter must start from the complete flow-delivery charter. A happy-path
test can begin the implementation, but it cannot close an outcome, flow, or
coverage row.

The coverage ledger and scenario matrix are computed, never manually maintained
in Markdown. The
crawler derives required obligations from flows, branches, lifecycle,
security, plans, and verification contracts; it derives observed evidence from
existing `@forge:test` annotations plus normalized framework/runner reports.
The charter supplies narrative intent, technique rationale, and structured
exclusions only.

`@forge:test` is the authoritative executable mapping. `verification.yaml`
defines requirements and invariants, not a duplicate test inventory. The
crawler must flag unresolved `covers` refs, missing framework test identities,
tests with no report evidence, requirements with no linked test, and charter
exclusions that lack an accepted decision. This makes drift visible rather
than attempting to reconcile multiple hand-authored coverage ledgers.

### Model-Derived Coverage Obligations

For every selected business action and container flow, `forge-test` must derive
the following obligations before it chooses a test framework or writes code.

| Forge source | Minimum test obligations |
| --- | --- |
| Business action and outcomes | success, every declared rejection/outcome, actor intent, and plan acceptance conditions |
| Flow trigger | valid partitions, missing/malformed input, boundaries, identity/role variants, and entrypoint behavior |
| Runtime step | observable handoff, required trace operation, declared input/output relation, and timeout/failure behavior where relevant |
| Flow branch | at least one scenario for every branch condition; no ambiguous or unreachable branch |
| `@forge:operation` | contract conformance, input partitions, output shape, error mapping, local ordering, and next-operation handoff |
| `@forge:type` | required/optional fields, type/range/format limits, nullability, unknown fields, and roundtrip where applicable |
| Entity lifecycle | each valid transition, invalid transition rejection, post-transition visibility, and ownership boundary |
| Persistence annotation | durability, idempotent replay, concurrency/duplicate behavior, and rollback/compensation where applicable |
| Security statement | missing-auth, every relevant authorization deny cell, tenant/ownership isolation, and sensitive-data response/log/trace checks |
| Approved knowledge plan | acceptance flow, critical dependency, migration, recovery, and accepted-risk check |

The Verification audit section must show this ledger by flow and distinguish
**uncovered**, **deferred with accepted risk**, and **not applicable**.

### Scenario Families and Test-Design Techniques

`forge-test` must select techniques from the obligation, not from a preferred
testing library. A comprehensive flow generally combines multiple families.

| Family | Forge source | Required assertion |
| --- | --- | --- |
| Acceptance / BDD | business action, accepted plan, outcome | seeded actor completes the meaningful journey and reaches its terminal outcome |
| Contract conformance | interface component, `@forge:type`, OpenAPI/Protobuf/JSON schema | valid calls conform; invalid calls return a documented structured error |
| Equivalence partition and boundary value | shapes, validation logic, and branch conditions | representatives and min-1/min/max/max+1 inputs select the correct behavior |
| Decision-table | branch logic, authorization matrix, business rules | each meaningful condition combination selects exactly one intended outcome |
| State-transition | lifecycle entity and persistence | valid transition persists; invalid transition creates no side effect |
| Property / invariant | declared verification invariant and public contract | idempotency, conservation, monotonicity, range, roundtrip, or totality relation holds |
| Metamorphic relation | explicit flow or invariant relation | transformed/replayed input produces the required relation in end state |
| Cross-service flow | container steps and operation participation | trace path and terminal state prove every required handoff in causal order |
| Resilience / fault injection | dependencies, recovery, compensation | controlled delay/fault/replay degrades as declared and leaves no orphaned state |
| Security matrix | actors, ownership, security model | deny cells remain denied; no tenant/secret/PII escape occurs |
| Accessibility / surface | public UI interface component | critical journey is operable and exposes success/error state semantically |
| Compatibility / regression | public types, dependencies, protected anchors | supported client/version and prior anchor behavior still conform |

Property generation against an isolated deployment is permitted only with a
bounded case count, reproducible seed, namespaced generated data, and proven
teardown. It must target public contract boundaries and declared invariants;
uncontrolled stateful fuzzing is not acceptable.

### Environment Matrix

The external runner owns secrets and provisioning. Forge states what each
profile must exercise and the evidence it must return.

| Profile | Purpose | Required evidence |
| --- | --- | --- |
| `preview` | default isolated feature verification | endpoint, revision, snapshot, namespace, trace refs, and teardown result |
| `integration` | real/realistic service and dependency interaction | dependency versions, contract result, trace/state diff |
| `compatibility` | supported API, event, or client versions | consumer/version matrix and result |
| `resilience` | controlled fault, delay, replay, and concurrency | injection record, recovery path, final state, cleanup |
| `security` | authorization, tenant, and sensitive-data checks | actor/resource matrix and redacted telemetry scan |
| `nightly-adversarial` | bounded mutation, negative-control, and property campaigns | control/mutant result, cost, and flake summary |

Each profile must declare a safe snapshot, namespace convention, fixture/seed
contract, cleanup proof, allowed entrypoints, dependency policy, and evidence
redaction/retention policy. The runner fails closed if it cannot prove isolation
or cleanup.

### Layered Oracles and Trace Assertions

HTTP 200 or a visible UI success alone is never enough for a stateful or
multi-container flow. Tests must use every applicable layer:

1. **Surface oracle:** browser, HTTP, CLI, or event result visible to the
   declared actor.
2. **Contract oracle:** response/event/command shape and structured error code
   match the declared contract.
3. **Relation oracle:** invariant, metamorphic relation, or decision-table
   result holds across input variants.
4. **State oracle:** a redacted, run-scoped observer proves the intended
   transition, persistence, idempotency, or compensation state.
5. **Path oracle:** trace data proves required operations/containers were
   reached in valid causal order and no forbidden path was used.
6. **Security oracle:** authorization, isolation, and telemetry-redaction
   obligations hold.

Instrumentation must propagate `traceparent` and emit stable attributes:

```text
forge.flow.id
forge.operation.id
forge.container.id
forge.step.id
forge.test.id
forge.verification.run_id
```

The runner turns raw OpenTelemetry spans into an agent-readable path signature
and difference, while retaining full traces behind a protected link:

```text
expected: frontend.submit -> api.create_workspace -> db.workspace.insert
actual:   frontend.submit -> api.create_workspace -> MISSING db.workspace.insert
verdict:  FLOW_STEP_UNREACHED (db.workspace.insert)
```

Agents receive no unrestricted logs or database access. State and log evidence
must be redacted and scoped to the verification run.

### Verdicts, Determinism, and Independent Repair

The runner reruns a failure according to the charter's determinism policy
before routing it. It emits a packet with stable codes, permitted paths, and
evidence; this packet—not an unclassified stack trace—is the agent interface.

| Code family | Meaning | Repair route |
| --- | --- | --- |
| `IMPL_*` | code violates contract, invariant, state, or required path | build agent; implementation paths only |
| `TEST_*` | oracle is tautological, overfit, internally coupled, order-dependent, or leaky | independent `forge-test`; test paths only |
| `SPEC_*` | schema, invariant, or acceptance contract is invalid or insufficient | schema agent or human review |
| `FLOW_*` | choreography, ordering, idempotency, handoff, or compensation fails | build/schema agent after evidence review |
| `SEC_*` | authorization, isolation, secret, PII, or injection control fails | propose-only; human approval required |
| `ENV_*` | deployment, provider, quota, cold-start, or isolation fails | quarantine; no repair agent |
| `META_*` | anchor, negative-control, mutation, or coverage-quality check fails | test authority or human, never build agent |
| `UNDETERMINED_*` | evidence cannot safely establish fault owner | human gate |

The independent test authority may change test code only for `TEST_*` or an
approved `META_*` verdict. It cannot change implementation, verification
contracts, acceptance plans, or protected anchors. CI rejects any diff outside
the permitted paths.

`UNDETERMINED_*` rate is an autonomy-health metric, not background noise. Show
it in the SQA dashboard and configure a project threshold in
`verification.yaml`; when the threshold is exceeded, stop autonomous repair
and route the affected flow to human triage. The early goal is to reduce this
rate through stronger evidence and verdict rules, not to force a guess.

Expose the same verification-health summary through `forge crawl --format
json` and `forge audit`; no Forge CLI command executes tests. This lets CI,
agents, and the SQA page consume identical `UNDETERMINED_*`, budget, teardown,
and repair-thrash status without creating a second test runner surface.

The verification contract also defines per-flow, per-profile, and daily run
cost/time ceilings. The external runner hard-stops further attempts when a
ceiling is exceeded and emits a human-gated budget verdict. A teardown-failure
alarm stops reuse of the affected namespace until cleanup is proven.

Repair history is stored under `forge/verification/runs/`. Automatically
escalate when the same verdict and locus repeats for three consecutive repair
attempts, or when revisions oscillate between two previously observed states.
These are explicit `META_REPAIR_THRASH` and `SPEC_CONSTRAINT_CONFLICT`-style
human-gated conditions, not advisory notes in a charter.

Each feedback packet must include the run/test/revision ids; isolated profile,
snapshot, and namespace; verdict/confidence/path policy; deterministic retry
classification; reproducible seed/input reference; redacted response/state
diff; expected/actual path signature; protected trace reference; last passing
baseline; and a clearly advisory locus hint.

### Verification Completion Gate

A flow is verification-complete only when:

- every selected business action/acceptance flow has a charter and at least
  one independently authored executable scenario;
- every declared branch, lifecycle transition, required operation handoff, and
  relevant security deny cell is covered, deferred with accepted risk, or
  not-applicable with rationale;
- critical flows have agreeing contract, state, and trace-path evidence;
- every run proves isolated data and teardown;
- no deterministic `IMPL_*`, `FLOW_*`, `SEC_*`, or `META_*` failure remains;
- no `UNDETERMINED_*` or flake-budget breach is fed back to an agent; and
- protected anchors and negative controls still prove that the suite can fail.

Only isolated remote evidence contributes to flow-complete, release-ready, and
SQA **Passed** percentages. Passing operation unit tests contribute to their
own framework/operation coverage and test-quality views; they never close a
flow branch, terminal state, security obligation, or release gate.

### Forge SQA Audit Page

Extend `forge audit` with a dedicated **SQA** section. It is a read-only view
of the Forge model, test charters, `@forge:test` annotations, and external
verification evidence; it never executes tests, exposes secrets, or renders
raw user/snapshot data.

The page must answer four questions immediately:

1. Which meaningful delivery flows are ready, failing, uncovered, deferred,
   or blocked?
2. For a selected flow, which trigger, branches, operations, entities,
   security obligations, and acceptance conditions have test evidence?
3. What did the latest isolated run prove at the surface, contract, state,
   trace-path, and security layers?
4. When a run failed, what is the verdict, who may repair it, and what evidence
   supports that routing?

#### Testing Report Ingestion and Normalization

`forge-test` must configure or reuse the project's established test tooling to
emit machine-readable reports. Forge does not invent test results, coverage
percentages, or case status: it renders normalized evidence produced by proven
frameworks and packages appropriate to the project language and runtime.

Add a project-owned reporting declaration:

```text
forge/verification/reporting.yaml
```

It identifies framework adapters, expected artifact paths, and the scope to
which each report applies. The external runner collects raw artifacts after
each isolated run, stores them outside source control, and emits one redacted
normalized report at `forge/verification/runs/<run-id>/report.json`. The
audit reads the normalized report and links to authorized raw artifacts; it
does not parse arbitrary build directories in the browser.

The first adapter set should support:

| Ecosystem / purpose | Accepted evidence | SQA data rendered |
| --- | --- | --- |
| Any language | JUnit XML | case identity, pass/fail/error/skipped, duration, stdout/stderr reference, failure class/message |
| JVM | JaCoCo XML/exec plus JUnit XML | instruction, line, branch, method, and class coverage by package/source; test results |
| Python | pytest JUnit XML plus `coverage.py` XML/JSON | case results, line/branch coverage, source file and test-node mapping |
| JavaScript/TypeScript | Playwright JSON/JUnit plus Istanbul/nyc LCOV/JSON | browser/API case results, traces/screenshots, line/function/branch coverage |
| Go | `go test -json` plus coverprofile | package/case results and statement coverage |
| .NET | TRX/JUnit plus Cobertura/OpenCover | case results and line/branch/method coverage |
| Remote deployment | OTel trace summary, redacted state observer, external verdict packet | flow/operation path coverage, state outcome, determinism, error/verdict routing |

Adapters are additive: each project uses only relevant adapters and may add a
documented adapter rather than pretending all coverage formats are equivalent.
The normalized report retains source format, producer version, report hash,
collection timestamp, revision, environment profile, snapshot id, run
namespace, and artifact reference for provenance.

The normalized model has three separate coverage dimensions:

| Dimension | Evidence source | Meaning |
| --- | --- | --- |
| Framework coverage | JaCoCo, coverage.py, Istanbul, Go coverprofile, Cobertura, or equivalent | executed code statements/lines/branches/functions/classes as reported by the language tool |
| Trace-path coverage | OTel Forge attributes and external verdict packet | required runtime containers, operations, steps, and cross-service paths reached in a deployed run |
| Flow-model coverage | charters, `@forge:test`, typed `covers` refs, branches, entity transitions, security matrix, and plan acceptance conditions | intended behavior and obligations with linked executable evidence |

Never collapse these into one percentage. A high JaCoCo line rate cannot claim
that a business flow is complete; a traced happy path cannot claim branch or
security coverage. When a framework report is unavailable, display **not
collected** rather than zero or an inferred value.

`forge-test` maintains the link between framework test identities and the
Forge model through `@forge:test` ids:

```text
framework testcase -> @forge:test id -> charter -> flow/operation/entity/plan refs
coverage source range -> crawled annotation source range -> component/operation/container
trace span attributes -> flow/operation/container/step
```

That mapping lets the SQA page show both the actual JUnit/pytest/Playwright
case result and the branch, operation, state transition, and acceptance
condition it proves.

#### SQA Overview

Use Forge's existing audit design system rather than the reference product's
chrome: the sticky horizontal Forge subnav, centered 1280px audit canvas,
pale `--panel-alt` toolbar, white `--panel` cards, `--border` outlines,
compact 6–8px rounding, system font, muted metadata, and Forge coral
`--accent` selection state. Add **SQA** as a first-class top-subnav section;
do not introduce a competing dark sidebar or a second application shell.

Use the reference only for information density and hierarchy: filter command
bar, KPI strip, full-width trend card, then paired summaries and ranked tables.
Use Forge terminology, icons, colors, and interaction patterns throughout.

The header row contains **SQA dashboard**, then revision/date range, isolated
environment profile, flow/business-action, charter, and verdict-status
filters. The selected revision and environment must remain visible while
drilling into cards and tables.

The KPI strip contains:

| Card | Primary value | Secondary signal |
| --- | --- | --- |
| Flow completion | complete flows / selected flows | blocked, uncovered, and deferred counts |
| Verification runs | total completed isolated runs | total execution time and median run time |
| Passed | percentage and count | change from prior revision/range |
| Failed | deterministic product/flow/spec failures | highest-risk verdict family |
| Environment errors | deployment, isolation, runner, or dependency failures | quarantined count; never combine with product failures |
| Cancelled | cancelled/expired runs | cancellation reason |
| In progress | active queued/running runs | current profile and revision |

The first KPI row counts isolated remote verification runs only. Unit-framework
case totals and local coverage appear in the separate framework-evidence row;
they must not change a flow-complete pass rate.

Add a second, framework-evidence KPI row when reports are available:

| Card | Primary value | Required provenance |
| --- | --- | --- |
| Cases | discovered / executed / passing / failing / skipped | JUnit, pytest, Playwright, TRX, or equivalent report source |
| Framework coverage | line, branch, function/method, and class/package values as available | coverage tool name, version, report timestamp, and scope |
| Trace-path coverage | required versus reached flow steps and operations | OTel/runner report and selected environment profile |
| Flow-model coverage | covered versus required branches, transitions, deny cells, and acceptance conditions | charter and `@forge:test` mapping revision |
| Report freshness | latest report revision/time versus selected deployment | artifact hash and collection result |

Below it, render a full-width **Verification runs over time** chart. Its series
are pass, deterministic failure, environment error, quarantined/nondeterministic,
cancelled, and in-progress. Clicking a point filters the rest of the page to
the revision/profile/run set represented by that point.

The dashboard body then renders:

- flow-complete delivery scorecard: `ready`, `failing`, `uncovered`,
  `deferred`, and `blocked` flows, with risk-weighted counts;
- a coverage heatmap for business actions, flow branches, operation handoffs,
  entity transitions, security deny cells, and approved plan acceptance flows;
- environment-profile health for `preview`, `integration`, `compatibility`,
  `resilience`, `security`, and `nightly-adversarial` runs;
- latest-run verdict distribution by `IMPL_*`, `TEST_*`, `SPEC_*`, `FLOW_*`,
  `SEC_*`, `ENV_*`, `META_*`, and `UNDETERMINED_*`;
- determinism/flake status, `UNDETERMINED_*` rate versus its configured
  autonomy threshold, run-cost budget consumption, isolation/teardown
  failures, and protected-anchor/negative-control status; and
- direct filters for flow, actor, container, entity, operation, plan, profile,
  technique, test tag, verdict family, and run revision.

Arrange the lower cards using the same high-information hierarchy as the
reference layout:

| Card | Visualization/content | Forge mapping |
| --- | --- | --- |
| Verification status | donut with an accessible data table | pass, deterministic fail, environment error, quarantine, cancelled |
| Slowest / most expensive scenarios | ranked table with median, p95, cost, profile, and flow/charter | identify slow remote checks and over-broad suites |
| Top deterministic failures | ranked verdict table | code, flow, scenario, count, first divergence, permitted repair owner |
| Top environment errors | ranked infrastructure table | `ENV_*` code, profile, dependency, quarantine state, retry result; separate from code faults |
| Coverage gaps | ranked list | missing branch, operation handoff, entity transition, deny cell, or acceptance condition |
| Test-quality findings | ranked list | `TEST_*`/`META_*`, surviving negative control/mutant, weak-oracle and fixture issues |
| Framework coverage | drillable bars/table | JaCoCo/coverage.py/Istanbul/etc. line, branch, function/method, and class/package coverage by Forge container and operation |

Each table uses **Flow / Charter** in place of a generic “model / suite”
column. Rows display concise status chips, evidence availability, run count,
last revision, and a detail affordance. “View all” opens a filter-preserving
list view; it must not discard the active revision/environment context.

The framework-coverage view follows the useful parts of a JaCoCo-style report:
coverage bars and absolute covered/missed counts at repository, container,
source-root, component, operation, and source-file levels. Clicking a row
opens the source-range mapping, the framework report provenance, linked
`@forge:test` cases, trace-path evidence, and uncovered model obligations. It
must label coverage as **reported** and preserve the framework's own metric
names rather than converting every tool into a misleading universal score.

The layout must be responsive: retain the header/filter bar and KPI order on
narrow screens, stack cards vertically, and replace wide tables with a
scenario/verdict summary that opens the full detail panel.

#### Flow Detail

Selecting a flow must show a single joined view rather than separate schema
and test pages:

```text
actor + trigger
  -> runtime flow steps and branches
  -> local operations and handoffs
  -> entity/state and security obligations
  -> charter scenarios and @forge:test coverage
  -> latest execution evidence and verdicts
```

Each runtime step and local operation is visually marked as `covered`,
`uncovered`, `deferred`, `blocked`, or `not applicable`. Branches show the
scenario(s) that exercise each condition. Entity transitions show their state
oracle. Security edges show allowed/denied actor-resource-action coverage.

Flow detail must also show:

- the related plan's acceptance conditions and their current verification
  status;
- scenario cards grouped by SQA technique and environment profile;
- the latest and last-passing run side by side;
- a compact expected-versus-actual trace-path diff with the first divergence
  emphasized;
- redacted state-transition evidence, including replay/idempotency and
  compensation status when relevant; and
- links to protected external trace, artifact, and runner pages when deeper
  evidence is authorized.

#### Scenario and Charter Detail

Each scenario card should render the `@forge:test` fields, charter reference,
model refs, test technique, preconditions, assertions, required evidence,
environment profiles, tags, latest status, and coverage contribution. The
linked test charter should render its risk, coverage ledger, scenario matrix,
known exclusions, and accepted-risk decisions.

Scenario detail also renders the underlying framework result: framework and
version, suite/class/node identity, attempts, duration, stdout/stderr or
screenshot/trace references, failure/error category, and associated coverage
contribution. A scenario may display a local framework result and an isolated
remote verification result; show them as separate evidence layers rather than
treating one as a retry of the other.

The page should call out a weak test rather than merely mark it green:

- a scenario that covers only the surface but has no state/path oracle for a
  multi-container flow;
- a branch, transition, or security deny cell with no linked scenario;
- a test whose latest result is quarantined as nondeterministic;
- a `TEST_*` or `META_*` verdict indicating a weak oracle, overfit assertion,
  leaky fixture, negative-control escape, or surviving mutant; and
- a coverage claim whose typed Forge references cannot resolve.

#### Failure and Repair View

Render a compact verdict card for each latest failure:

```text
FLOW_STEP_UNREACHED
deterministic after 3 attempts
expected: frontend.submit -> api.create_workspace -> db.workspace.insert
actual:   frontend.submit -> api.create_workspace
repair:   build agent may edit apps/backend/**
blocked:  forge/verification/tests/**, forge/verification/anchors/**
```

The card must show confidence, determinism classification, permitted and
forbidden paths, human-gate state, revision, profile, snapshot id, run
namespace, and a redacted evidence summary. It must distinguish an advisory
locus hint from confirmed model evidence. Human-gated, environment, and
underdetermined failures require a prominent stop state rather than a repair
suggestion.

#### Data and Security Boundaries

The audit page consumes normalized framework reports and redacted external
verification-result artifacts. It stores or displays only identifiers, status,
coverage metrics, hashes, typed diffs, summaries, and authorized artifact
references. Never embed credentials, raw snapshots, full logs, tokens,
personally identifying fields, or unrestricted trace payloads in generated
audit HTML.

#### Initial SQA Build and Iteration Order

The complete SQA dashboard ships in the initial build, but it is driven only
by normalized reports from the reference harness—not invented fixture metrics.
Cards without a collected report render an explicit **not collected** state.
The initial build prioritizes failure card and flow detail because they serve
the repair loop, then adds aggregate views as real run history accumulates.
This order is the SQA portion of the overall sequencing below.

1. Define `verification-codes.yaml`, `reporting.yaml`, negative-control
   manifest, generated-report storage, report provenance, path-resolution
   policy, and versioned packet/report schemas.
2. Build the reference harness for one isolated preview profile and one
   complete flow. It must produce a real verdict packet, JUnit report, one
   language-appropriate coverage report, redacted state evidence, and OTel
   path summary before any dashboard view is built.
3. Add a `verification` model to crawl output: computed obligations,
   `@forge:test` mappings, framework coverage, normalized latest-run summary,
   and verification-health/budget/thrash status.
4. Build the failure card and flow-detail view first, populated from the real
   packet and report. These are the repair-loop surfaces.
5. Build the rest of the initial SQA dashboard from the same schemas:
   overview, KPI rows, **not collected** states, coverage breakdown,
   scenario/charter detail, filters, trend, and ranked tables. Aggregate cards
   remain visibly sparse until real history exists; they must not use invented
   fixture metrics.
6. Add regression tests for every report adapter state and view state:
   missing/not-collected report, covered, uncovered, deferred, blocked,
   deterministic failure, quarantined failure, environment error, and
   human-gated failure.

## Sequencing

1. Stash/remove the current Forge CLI test-impact feature.
2. Implement and test `forge update skills`.
3. Implement Mermaid-in-knowledge rendering.
4. Run the knowledge-plan discovery on one live Forge project and approve the
   frontmatter contract.
5. Replace thin-slice language with the flow-complete delivery charter and
   update build/schema/review skills, framework docs, and README.
6. Define the verification contract, complete verdict-code registry,
   negative-control corpus, CI path-policy protocol, and run-budget/thrash
   controls; validate them against one representative complete Forge flow.
7. Build the reference harness first: isolated snapshot deployment, one
   complete flow with branch/rejection coverage, operation unit tests, anchors,
   one state observer, OTel path signature, JUnit plus one language-appropriate
   coverage report, and a redacted evidence packet with independent test-agent
   routing.
8. Add `forge-test`, test-source discovery, `@forge:test`, one-charter-per-flow,
   computed coverage ledger, report adapters, then the full initial SQA
   dashboard in failure/flow-detail-first order.
9. Expand through contract, boundary, lifecycle, security, resilience,
   property, compatibility, negative-control, and bounded mutation coverage
   only after the prior phase proves deterministic and useful.
