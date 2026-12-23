# Verification obligations and connected infrastructure

Use this reference when authoring test requirements, diagnosing verification gaps or invoking a
modeled live test. The bundled schema is authoritative for exact fields. These are design and
source checks; coverage annotations do not prove runtime success or assertion adequacy.

## Enable deterministic enforcement

`forge init` enables an empty verification policy for new system files. For existing models,
put `verification_policy` inside the system record in `.forge/system.yaml`. Its presence makes
ordinary crawls/checks enforce declarations and baseline coverage. Existing models without the
policy stay readable; `forge check --verification`, `forge doctor --verification`,
`forge model validate --verification` and `forge-model crawl ROOT --verification` audit them
strictly without changing files or running tests. Do not enable the policy by fabricating tests
or exemptions merely to obtain a green check. Report adoption gaps honestly.

```yaml
verification_policy:
  schema_version: 1.0.0
  types:
    project.reconciliation:
      environment: live
      description: Reconcile user-visible results with persisted records.
  environments:
    beta:
      mode: live
      preflight: check_beta
      dependencies:
        container:web: real
        container:api: real
        container:database: real
        external_system:payments: provider_sandbox
    local_unit:
      mode: isolated
      dependencies: {}
```

Environment dependency keys must reference existing model records. Values are `real`,
`provider_sandbox`, `mock` or `stub`. A live profile needs dependencies and a canonical preflight
target. Live means actual connected infrastructure, including local deployments where suitable;
it does not mean production. A provider sandbox is explicitly a substitution and cannot satisfy
a requirement that the corresponding flow participant is real, unless the subject explicitly
lists that external system in `verification.allowed_provider_sandboxes`. This permits the named
provider sandbox for that subject's obligations; it never permits mocks or stubs.

## Declare verification beside the subject

The `verification` field is supported on code, components, containers, interfaces, flow steps,
flows, requirements, criteria, entities and storage. Source-owned declarations remain inside
their existing annotations; document-owned declarations stay in canonical YAML/frontmatter.

```yaml
verification:
  required:
    - type: system.happy
      environment: live
    - type: system.negative
      environment: live
    - type: system.persisted_outcome
      environment: live
  additional:
    - type: security.cross_tenant
      environment: live
      dependencies: [container:api, container:database]
```

`required` and `additional` are equally enforceable. An optional
`allowed_provider_sandboxes: [external_system:payments]` makes a provider substitution explicit.
Registered type IDs are extensible through
the policy, but built-ins cannot be overridden. A type has a minimum environment (`any`,
`isolated`, `live`); declarations cannot weaken it. `any` permits either test environment.

Fixed baselines under enforcement:

| Subject | Required types |
|---|---|
| Production C4 code | `unit.happy`, `unit.negative` |
| Test-support C4 code | No recursive verification obligations; keep product-test mappings. |
| Interface operation | `contract.consumer`, `contract.provider`, `contract.error` |
| Flow | Happy, negative, persisted outcome, critical path, pairwise, data correctness; allowed/denied/cross-tenant/ZAP security; load/soak; retry/recovery; synthetic/canary. All live. |
| Flow step | Direct `system.happy` and `system.negative`, both live. |
| Conditional/fan-out branch | Stable transition `id`, explicit verification declaration and direct `system.happy` coverage of its condition/destination, live. |
| Criterion | Explicitly declare at least one verification type suited to its observable outcome. |
| Component/container | Explicit declaration; `required: []` is valid for aggregate-only coverage. Child gaps roll up. |

### Test code and support helpers

Test implementations remain discoverable model records and can verify product requirements;
Forge does not require recursive tests of those implementations. Code in `test`, `tests`,
`__tests__` or `e2e` directories, `*.test.*` / `*.spec.*` files, and Python `test_*.py` /
`*_test.py` files is classified as test support automatically. Its own verification declarations,
including unit requirements left by older generators, do not create obligations.

For helpers outside those locations, add `role: test_support` to their `@forge:code` annotation
and omit the `verification` block. Set `role: implementation` when a record in a conventional
test path actually implements shipped functionality and should retain normal enforcement.
Classification uses the source path or explicit role, never the function/component name.
Product criteria, flows, interfaces and `test_case` mappings still undergo normal validation.

Interfaces need unique stable `id` values within their component. Their verification subject is
`component:COMPONENT_ID/interface:INTERFACE_ID`. Flow steps use `flow:FLOW_ID/step:STEP_ID`.
An interface entry represents an individually testable operation; separate operations should not
be hidden behind a single vague interface entry.

The exact flow baseline is `system.happy`, `system.negative`, `system.persisted_outcome`,
`system.critical_path`, `system.pairwise`, `data.correctness`, `security.allowed`,
`security.denied`, `security.cross_tenant`, `security.zap`, `performance.load`,
`performance.soak`, `resilience.retry`, `resilience.recovery`, `operational.synthetic`
and `operational.canary`. Empty declarations cannot disable these. For each inapplicable
method, use a scoped exception with reason, owner and review trigger. A missing test,
service or workload design is a gap, not non-applicability. Inherited performance obligations
also require explicit workload/threshold declarations unless excepted.

Every step must declare verification. Whole-flow tests must explicitly map the steps whose
assertions they exercise; a flow link alone never covers a step. Conditional transitions and
fan-out edges need unique stable `id` values inside their source step, plus `verification`.
Map each branch as `flow:FLOW_ID/step:STEP_ID/branch:BRANCH_ID`; a branch needs direct
live coverage of taking that transition and its destination outcome. Negative coverage on
its source step addresses failures. Both source and destination performers must be real.
Straight-line unconditional transitions need no separate branch identity. Undeclared failure
paths remain a modeling limitation: enumerate actual error/retry/denial branches during design.

Other built-ins include `unit.boundary`, `unit.partition`, `unit.property`, `system.critical_path`,
`system.pairwise`, `security.allowed`, `security.denied`, `security.cross_tenant`, `security.zap`,
`performance.load`, `performance.soak`, `resilience.retry`, `resilience.recovery`,
`data.correctness`, `operational.synthetic` and `operational.canary`.
All system/security/performance/resilience/data/operational built-ins require live infrastructure;
unit and contract types require isolated execution. A live system test cannot substitute for
their separate isolated coverage. Use project types for other justified methods.

Performance obligations additionally require numeric workloads and thresholds:

```yaml
- type: performance.load
  environment: live
  workload:
    scenario: expected
    concurrent_users: 50
    duration_seconds: 300
    data_profile: Representative seeded accounts, tenant sizes and record counts.
    action_mix: {browse: 0.7, submit: 0.3}
  thresholds:
    - metric: journey_latency_p95
      operator: "<="
      value: 1500
      unit: ms
```

These numbers are examples, not defaults. Action weights must sum to 1. Specify metric meaning,
measurement interval and acceptable error categories in the related design document. The static
gate validates the declared workload/threshold structure, not the load generator's behaviour.

## Map real tests

```yaml
# Inside an existing @forge:test_case annotation:
symbol: test_submit_cross_tenant
covers:
  - subject: flow:submit_order
    types: [system.negative, security.cross_tenant]
    description: A foreign tenant is denied; no order is created or exposed.
  - subject: criterion:orders_are_tenant_isolated
    types: [security.cross_tenant]
    description: Check both denied access and absence of foreign data disclosure.
verifies:
  - criterion: criterion:orders_are_tenant_isolated
    description: A foreign tenant cannot read or mutate the order.
environment:
  profile: beta
  mode: live
execution:
  target: system_beta
```

Covered tests need a real source locator, environment profile and existing canonical test target.
Use `locator: file` for a cohesive whole-file native suite. It must contain actual Python or
JavaScript/TypeScript test declarations; annotation text or commented-out names do not count.
Otherwise use a precise `symbol`. Review the whole declared suite before attributing coverage.
Criterion coverage must retain its canonical `verifies` link. Python symbols are checked through
AST parsing without imports; other language locators receive a lexical presence check, not full
framework discovery. Static validation cannot prove the target selects the test or that its
assertions establish the stated behaviour; inspect the native command/test implementation.

Live flow coverage requires every modeled step performer, plus explicitly required dependencies,
to be `real` in the test profile. Model the database, queue, workers and external participants in
the actual flow; an omitted architectural dependency cannot be detected magically. Child coverage
never automatically fulfills a parent's explicitly declared spanning obligation.

## Invoke live tests

```sh
forge check --verification --json
forge doctor --verification --json
forge test --environment beta system_beta -- NATIVE_ARGUMENTS
```

The environment flag goes before the target. A target containing modeled live tests requires
its declared environment, and a target cannot bind to multiple live profiles: use separate
canonical targets. Forge runs `.forge/scripts/test/check_beta.sh` first, from the repository root,
then hands off to `.forge/scripts/test/system_beta.sh` only on success. A missing/failed preflight
blocks handoff; no mocked fallback occurs in Forge. Scripts own their native output and reports.

Aggregate scripts can independently declare `environment: PROFILE` inside
`extensions.org.forge.script`. The profile must exist in the system verification policy. Live
bindings require explicit selection even when constituent tests are mapped to separate shards.
Context and target listings include the same environment flag in their preferred command argv.

The preflight must verify the actual configured services, credentials, application build/config
and necessary seeded accounts/data, and fail closed when prerequisites are unavailable. Give its
network calls bounded timeouts. A generic health probe is not proof of full readiness; the test
itself must exercise the journey and assert persisted/asynchronous results through real services.
Forge cannot detect a dishonest no-op preflight or a test that secretly mocks its dependencies.
Review those scripts and keep framework-enforced no-mock settings where supported.

Static model/context/viewer commands and `forge test --list` never run preflights. An explicitly
invoked native target remains caller-owned execution; this adds no scheduler, result database,
monitoring service or deployment authority. Synthetic/canary execution stays with native tools.

## Exceptions and diagnostics

An exception must name a required type and provide nonblank `reason`, `owner` and
`review_condition`; it removes only that obligation and remains visible as `verification_exempt`.
Do not exempt missing infrastructure, implementation work or flaky tests to claim readiness.
The CLI checks that these fields exist; human approval and expiry/review execution are external.

Errors identify the subject and gap, including missing declarations, uncovered types, mismatched
environments/dependencies, stale source/targets, unknown types/subjects and incomplete children.
An error produces nonzero exit status. This establishes verification-design completeness within
the modeled scope, not passing execution, complete source discovery or security certification.

## Full conditional coverage

Every conditional edge needs `condition_design`, in addition to its stable branch id:

```yaml
next:
  - id: submit
    step: save
    condition: Resource is ready and caller is authorized
    condition_design:
      predicates:
        - {id: ready, description: Resource is ready}
        - {id: authorized, description: Caller is authorized}
      expression: ready and authorized
    verification:
      required: []
```

Forge derives four mandatory live `system.condition` subjects:
`flow:FLOW/step:STEP/branch:submit/case:f_f`, `f_t`, `t_f`, `t_t`.
Values follow the declared predicate order (`f` = false, `t` = true). Treat that order
as part of the mapping identity; review all case mappings when predicates change.
Use `forge model show REF` to read the actual values and derived `expected_taken`.
Tests must establish those predicate values through real inputs/state and assert the
transition is taken or not taken as specified. Mapping only the taken branch, one
true/false example, or pairwise combinations cannot satisfy full conditional coverage.
Short-circuit evaluation need not execute a later predicate, but the scenario must
establish its underlying value; never claim condition evaluation that did not occur.

Expressions permit declared predicate ids and `and`, `or`, `not`, parentheses only.
No application expressions, imports, calls or project code are executed. All predicates
must appear in the expression. Decisions are bounded to eight predicates (256 cases);
larger decisions fail and must be decomposed explicitly, never silently sampled.
This checks all modeled truth combinations; it cannot discover undeclared source predicates
or prove test assertions establish them. Review model/source alignment separately.

An impossible vector needs a scoped `condition_design.infeasible` entry:

```yaml
infeasible:
  - case: f_t
    reason: Authorization cannot exist before this resource is provisioned
    owner: Product maintainers
    review_condition: Resource provisioning or authorization invariant changes
```

Each infeasibility entry needs reason, owner and review trigger, remains visible as
`verification_exempt`, and exempts only that case. Unknown, duplicate and all-case
infeasibility declarations fail. Missing services/tests are not infeasibility.
