# Forge Test Framework

This reference defines how `forge-test` authors trustworthy framework-native tests. Forge is a model and evidence layer, not a replacement test runner. Use the project’s established browser, API, CLI, property-testing, or unit framework; keep all Forge-managed test code in `forge/verification/tests/` and protected anchors in `forge/verification/anchors/`.

## 1. Delivery and Charter Model

One charter exists per meaningful delivery flow at `forge/knowledge/testing/<flow-id>-charter.md`. Its frontmatter is:

```yaml
type: test_charter
title: Create workspace verification charter
refs: [flow:create_workspace]
status: approved
profile: preview
```

The charter must describe: scope and assets at risk; trigger, steps, branches, outcomes and handoffs; entities, lifecycle and persistence; security obligations; selected techniques and oracle rationale; profile/snapshot/namespace/setup/teardown; retry and budget policy; exclusions with a typed ref, rationale, owner, and accepted decision reference.

Do not hand-maintain a scenario list in a charter. Derive obligations from the schema, plans, annotations and verification contract; test annotations and normalized run reports are the executable coverage map.

## 2. `@forge:test` Annotation

Place one prefix-commented YAML annotation directly above the real framework test case.

```yaml
@forge:test
id: create_workspace_owner_happy_path
flow: create_workspace              # omit only for focused operation tests
testing_technique: [black_box, state_transition, trace_path]
case:
  kind: happy_path                  # happy_path | alternate | failure | boundary | authorization | recovery
  name: owner_creates_a_workspace
actor: signed_in_user
entrypoint:
  kind: http                        # browser | http | cli | event | function
  surface: POST /workspaces         # required except `function`
covers:
  - flow:create_workspace
  - operation:create_workspace_request
  - operation:persist_workspace
  - entity:workspace
  - plan:workspace-delivery
preconditions:
  - The actor has no workspace with this name.
asserts:
  - The created workspace is visible to its owner after a fresh session.
  - A retry with the same idempotency key creates no second workspace.
evidence: [response, state_diff, trace]
tags: [critical, regression]
```

Required: `id`, `testing_technique`, `case`, `covers`, `asserts`. `flow` is optional only when `covers` includes an operation. Typed refs may be `flow:`, `operation:`, `entity:`, `component:`, and `plan:`. Browser, HTTP and CLI entrypoints require a surface. `function` is for focused operation unit tests; its pass result never closes a deployed flow obligation.

Assertions state an observable outcome, not a private method call. Setup mechanics, URLs, credentials, retry plumbing, and raw fixture data belong to runner configuration, not annotations.

## 3. Deriving the Obligation Set

For each selected flow, derive obligations before choosing a test library:

| Source | Required obligations |
| --- | --- |
| Business action/outcomes | success plus every material rejection or alternative outcome |
| Trigger | valid/invalid partitions, missing input, boundaries, actor identity |
| Runtime steps | handoff, causal order, timeout/failure where material |
| Branches | one test family per reachable decision condition |
| `@forge:operation` | input/output contract, error mapping, ordering, handoff |
| `@forge:type` | required/optional/null/format/range/unknown-field behavior |
| Entity/persistence | valid/invalid lifecycle, durability, replay, duplicate/concurrency behavior |
| Security | missing auth, deny cells, ownership/tenant isolation, redaction |
| Approved plan | acceptance flow, migration, dependency, recovery, accepted risk |

Mark an obligation only as **covered**, **deferred** (with accepted decision), or **not applicable** (with rationale). A happy path cannot close unrelated rows.

## 4. Technique Selection

Select techniques from obligations, not preferred tools.

| Technique | When to use | Minimum oracle |
| --- | --- | --- |
| Acceptance / BDD | Actor outcome or approved plan | Given/When/Then journey reaches terminal result |
| Contract conformance | Public HTTP/event/CLI or schema | Valid shape conforms; invalid input returns structured error |
| Equivalence partition / boundary | Validator or branch | Representative, min-1/min/max/max+1 select expected outcome |
| Decision table | Rules or authorization matrix | Each meaningful condition combination has exactly one result |
| State transition | Entity lifecycle | Valid transition persists; invalid transition has no side effect |
| Property / invariant | `verification.yaml` range, roundtrip, idempotent, conserved, monotonic, total | Bounded, seeded relation holds at the public boundary |
| Metamorphic | Deterministic transformed/replayed input | End state has declared relationship to baseline |
| Cross-service flow | Multiple containers | Surface plus redacted state and trace-path prove the handoffs |
| Resilience | Dependency/recovery/compensation | Controlled fault leaves declared final state and cleanup |
| Security matrix | Actor/resource boundary | Deny cells remain denied; response/log/trace leak no sensitive data |
| Accessibility | Browser critical journey | Semantic controls, keyboard path, and announced result/error |
| Compatibility | Supported clients/contracts | Matrix version behaves within declared contract |

Property generation is bounded: record seed, case budget, namespace, teardown proof, and public contract target. No uncontrolled stateful fuzzing against a shared environment.

## 5. Layered Oracles

Use all applicable layers; HTTP 200 alone is insufficient for a stateful or multi-container flow.

1. **Surface** — response, page, command, or event visible to the actor.
2. **Contract** — response/event shape and structured error code.
3. **Relation** — invariant, metamorphic, or decision-table relation.
4. **State** — redacted, run-scoped state observer proves transition/durability/compensation.
5. **Path** — trace proves required containers/operations/steps reached in causal order.
6. **Security** — authorization, isolation, and redaction obligations.

Propagate `traceparent` and attach `forge.flow.id`, `forge.operation.id`, `forge.container.id`, `forge.step.id`, `forge.test.id`, and `forge.verification.run_id`. Store only a redacted path signature and protected trace reference in Forge evidence.

## 6. Environment and Evidence

The external runner must use one of `preview`, `integration`, `compatibility`, `resilience`, `security`, or `nightly-adversarial`. Every run requires: safe snapshot id, unique namespace, explicit setup/teardown, allowed entrypoint, dependency policy, redaction policy, revision, and time/cost budget. Fail closed when isolation or cleanup cannot be proved.

Normalize framework-native reports to `forge/verification/runs/<run-id>/report.json`. Preserve provenance: source framework/version/hash, collected timestamp, revision, profile, snapshot, namespace, and authorized artifact references. Keep framework, trace-path, and flow-model coverage separate.

## 7. Failure Classification and Repair

The runner applies deterministic rules from `forge/verification-codes.yaml`, then emits a packet with verdict, confidence, permitted/forbidden paths, retry result, seed, expected/actual path, redacted response/state/trace excerpt, baseline, and advisory locus.

| Verdict | Writer | Scope |
| --- | --- | --- |
| `IMPL_*` | build agent | implementation source roots only |
| `TEST_*` | `forge-test` | `forge/verification/tests/**` only |
| `SPEC_*` | schema/human | named Forge specification files |
| `FLOW_*` | build/schema after review | model-derived flow participant paths |
| `SEC_*`, `ENV_*`, `UNDETERMINED_*` | human | no autonomous repair |
| `META_*` | test authority/human | never implementation by the build agent |

Anchors and negative controls are protected. A test suite must prove it can fail: run a low-cost deterministic negative control against a response/state/trace fixture; a control that passes is `META_NEGATIVE_CONTROL_PASSED`.
