---
id: openinspect_beta_maintenance_engineering
name: OpenInspect beta maintenance engineering reference
kind: explanation
relates_to:
- system:forge_model
- specification:model_backed_beta_maintenance
- code:shared_agent_context
---
# OpenInspect beta maintenance engineering reference

Status: archived engineering proposal, superseded on 20 December 2026.
The ForgeFactory UI fork was archived at the user's request. Current development is in the original
Forge repository, targeting the Forge CLI and skills inside stock OpenInspect sandboxes. The fork,
unified-sidebar port, LoopForge editor and custom durable-stage runtime below are historical
proposals or archived experiments, not current implementation instructions. Stock sandbox
integration, Sentry beta acceptance and skill migration still require implementation and evidence.

The [review plan](openinspect-beta-maintenance-plan.md) is the current summary of
decisions and implementation order. This appendix preserves the detailed engineering
design and upstream source references. Codex must use the connected ChatGPT
subscription account, with no automatic fallback to API billing; unavailable allowance
or authentication pauses the workflow. Sandbox and hosting costs remain separate.

## Outcome and scope

Use an upstream-tracking OpenInspect fork to maintain Ostire and, later, another
identified application through five connected layers. Forge supplies architecture,
data/flow understanding, criteria, scoped agent guidance and evidence relationships.
The factory makes the maintenance process durable, visible and controllable.

First acceptance: a controlled nonproduction defect produces one maintenance
ticket, a reproduced failure, a reviewed patch, connected preview verification,
approved release and observed recovery. Restart and ambiguous-provider-result
tests must pass before unattended beta operation is called ready.

Start with reusable declared LOOPs, one sandbox provider and Codex as the first worker.
Verify the installed Claude skill bundle and stage contract before adding it as an
alternative worker. Include a template library, stage editor and flow preview in the
first authoring increment using LoopForge's actual editor. Canvas editing and supported
sub-LOOP/preview semantics are part of the editor migration. Another ticket database,
model-based task scheduling, automatic production releases and a generic connector
marketplace are deferred.

## Five layers and authority

| Layer | Execution owner | Forge contribution |
| --- | --- | --- |
| 1. Intake/control | GitHub Issues/Projects; OpenInspect admits configured triggers | Relevant system/flow/criterion references, scope and context blockers |
| 2. Orchestration/sandboxes | OpenInspect fork, with one durable workflow coordinator | Context/results contract and model/evidence navigation |
| 3. Coding/reasoning | Existing Codex/Claude harnesses in OpenInspect sandboxes | Rewritten stage skills; source-owned model maintenance |
| 4. Verification/delivery | Native tests, GitHub Actions and each application's existing deployment mechanism | Criteria-to-test/results relationships and exact source/artifact identity |
| 5. Observation | Sentry cloud Free plus actual deployment-health observations | Incident-to-release-to-model relationships and repair scope |

GitHub owns ticket status. The factory owns workflow and stage state. Native CI and
the deployment system own their jobs, artifacts and release effects. Forge owns the
model and interpretation of evidence; authored model records do not gain runtime
stage/status fields. Display a connected projection with links to each authority.
Keep the local architecture viewer. The factory UI owns workflow execution controls;
do not implement a second fleet board in Forge.

## Baseline and upstream reference points

Forge baseline: `a467fd266fc3cdcb61b1769f081a3b61d5f6853a`. The working tree
already contained the unrelated untracked `icm-context-plan.md`; preserve it.

Upstream heads resolved during planning:

- OpenInspect: `957dcd9892a5196f9375012d6123474796eb5103`.
- LoopForge: `86bcbcd7cc033f259ff92d69694b8f1561e48445`.

Fetch and verify these revisions before implementation; pin the build inputs and
dependency locks. The upstream source boundaries inspected include:

| Existing source | Evidence and implementation consequence |
| --- | --- |
| [OpenInspect automation store](https://github.com/open-inspect/background-agents/blob/957dcd9892a5196f9375012d6123474796eb5103/packages/control-plane/src/db/automation-store.ts) | Existing D1 automation/run persistence; extend admission/indexing instead of introducing another automation service |
| [OpenInspect session schema](https://github.com/open-inspect/background-agents/blob/957dcd9892a5196f9375012d6123474796eb5103/packages/control-plane/src/session/schema.ts) | Session state already uses Durable Object SQLite; use the native persistence pattern and keep session ownership intact |
| [OpenInspect automations](https://github.com/open-inspect/background-agents/blob/957dcd9892a5196f9375012d6123474796eb5103/docs/AUTOMATIONS.md) | Existing Sentry, GitHub and generic webhook intake, run limits and failure pauses; reuse these rather than rebuilding trigger delivery |
| [LoopForge recovery](https://github.com/Tencent/LoopForge/blob/86bcbcd7cc033f259ff92d69694b8f1561e48445/internal/engine/run_recovery.go) | Study ownership leases/generations, interrupted-run handling, preserved approval waits and workspace-loss handling |
| [LoopForge recovery tests](https://github.com/Tencent/LoopForge/blob/86bcbcd7cc033f259ff92d69694b8f1561e48445/internal/engine/recovery_test.go) | Port behavioural scenarios into native OpenInspect tests; reading them is not evidence that they pass in the fork |
| [LoopForge conditional routing](https://github.com/Tencent/LoopForge/blob/86bcbcd7cc033f259ff92d69694b8f1561e48445/docs/sop-conditional-routing.md) | Preserve explicit branch outcomes and stale-artifact semantics; implement only the repair workflow's required branches |

Adapt behaviour in TypeScript against OpenInspect's existing stores and sessions.
Do not embed LoopForge's Go engine or MySQL service. Retain applicable upstream
licence/notices for copied or adapted material and record provenance of ported code.

## Durable workflow design — proposed, not implemented

First published repair template:

`admit -> context -> triage -> reproduce -> patch -> unit_checks -> preview -> connected_e2e -> review_and_approval -> release -> observe -> recovered`

Branches: unsupported scope -> human triage; failed reproduction -> investigation;
failed tests -> bounded patch rework; failed release/observation -> configured rollback
or escalation. A cancellation prevents future dispatch; it does not claim that an
already accepted deployment was undone. Leave monitoring intake running when repair
dispatch is paused so incidents remain visible.

Suggested defaults for the example are at most two patch rework attempts and one
active repair per application/environment. These are proposed initial policies,
not upstream guarantees. Set stage deadlines, total run duration, spend ceiling,
telemetry retention and observation thresholds in trusted project configuration
before enabling unattended work. Unknown spend must not silently disable a hard
budget; use bounded dispatch and a supported usage source or keep dispatch blocked.

### Declarative LOOP authoring — proposed addition

The review plan now includes LOOP creation, not just a hardcoded repair pipeline.
Define the canonical execution contract in the fork's `packages/shared/` and bundle
its schema for validation; do not add another architecture schema in Forge. Proposed
customer path: `.forge/loops/*.yaml`. Syntax and command names are not implemented yet.

A definition carries schema version, stable LOOP ID/name, typed inputs, eligible
triggers, stage IDs/types, role/skill/context bindings, artifact contracts, dependencies,
conditional outcomes, human gates, retry/rework limits and target-operation references.
Project connection/billing identities and deployment credentials are referenced from
trusted settings, not embedded in the definition. Map the upstream agent, script, human-gate, sub-LOOP and preview node types to the
fork runtime. Pin child template versions, reject recursive sub-LOOP cycles and cap
child depth, fan-out and cumulative budgets. Preserve dependency/condition/join
semantics and explicit bounded rework targets; reject unbounded cycles, dangling references,
unreachable gates, missing artifact producers and ambiguous branch outcomes. A false
or missing condition cannot accidentally skip a required approval or test stage.

The UI ports LoopForge's actual canvas, inspectors and assisted-design interactions,
including create-from-template, node/edge editing, role settings, validation errors,
draft/save, publication and run-history navigation. Agent assistance can draft changes
through the same contract and never publishes by mere text assertion. UI edits create
a repository draft/branch/change through existing source-control primitives. The
published definition is an immutable snapshot from a trusted repository revision;
native database copies are drafts or run snapshots, not a competing authoring source.
Follow the project's ordinary publication/review policy, with no per-edit approval
ceremony added by the agent. Existing runs keep their snapshot after later edits.

Activation rechecks project access, eligible trigger, allowed operation and target,
Codex subscription mode, budgets and release policy. A LOOP can impose stricter
checks but cannot weaken trusted project controls. Fork stages still use existing
OpenInspect sessions; publication does not create another scheduler. Referenced model
scope must resolve in the bound repository/model, with unsupported scope shown before
activation. Retry re-evaluates routes and marks downstream evidence stale; it cannot
undo previous external effects, which use the reconciliation procedure below.

First reusable templates: beta repair, feature delivery and investigation-only.
Investigation produces findings without deployment. Persist template version and
input identity in every run. The requested editor is a source port rather than a new
simplified stage form. Source inspection found the assistant surface in
`chatbot/src/SopDesigner.jsx` and `chatbot/src/sop-designer.js`, and canvas-side
coordination in `web/orchestrate.js`; the full canvas, styles, HTML/global-state
dependencies and tests must be inventoried before extraction. It is not one
standalone React component. Replace API/auth/session/role/model bindings through
explicit adapters; preserve visual behaviour and applicable licences/notices. Port
English/localisation support with the UI rather than importing hardcoded copy
unexamined. Extend the skill rewrite with editor-driven LOOP authoring and graph
validation guidance. Unsupported nodes are explicit publication errors until their
execution mapping is delivered, not silently converted or discarded.

### Persistence and concurrency

Use one workflow Durable Object per logical repair run as the transition authority,
reusing OpenInspect's native runtime and SQLite pattern. This is a proposed new
coordinator binding, not an already discovered upstream workflow engine. Keep D1
for trigger/admission records and a derived searchable workflow index. Do not add
Temporal, Redis, a new SQL server or a separate workflow service for this slice.

Proposed records, owned in the fork rather than Forge's architecture schema:

| Record | Required meaning |
| --- | --- |
| Admission | Trusted project, incident episode, provider delivery ID, original payload fingerprint, durable dispatch intent and selected workflow run ID |
| Workflow run | Frozen template/version, project/repository identity, incident/ticket, current candidate/target, policy version, terminal reason and limits |
| Stage attempt | Stable stage ID, attempt/generation, status, bound session/job, inputs, result/artifact references, deadlines and reconciliation state |
| Effect intent | Stable action ID, original parameters, dispatch state, provider operation identity and observed outcome |
| Approval | Authenticated reviewer, candidate/artifact/target/template/policy binding and validity/revocation state |

Local stage transition and outgoing intent are written atomically in coordinator
storage. D1 admission and a workflow object's state are not one transaction: persist
the admission intent first, derive a stable workflow object identity, and reconcile
unfinished admissions by idempotently starting that same object. D1's UI index may
lag; it never authorises a transition. Rebuild it from authoritative workflow state.

Track two distinct deduplication scopes: provider-delivery identity and one active
repair per project/environment/incident episode. Repeated occurrences attach to
the active episode; explicit reopened/regressed episodes can create new runs.
Bind event IDs to their original payload and reject conflicting reuse. Keep compact
effect/admission tombstones for the configured provider retry and operator recovery
window; if an old event arrives after detailed data expires, quarantine/reconcile
it rather than treating it as automatically new. Preserve deployment effect identity
for as long as a retained workflow can be restored or replayed.

Only the coordinator dispatches stages. Generation checks reject late session/CI
callbacks; serialised ownership alone does not prevent duplicate provider effects.
Record an effect intent before calling session, PR or deployment APIs. Pass an
idempotency identity when supported; otherwise label the operation and query it
before retrying. A timeout with no authoritative readback enters `unknown` and
requires reconciliation, not a new action ID. Do not promise exactly-once execution.

Resume from committed stage results, after checking source/workspace availability.
A missing sandbox may be recreated from the recorded repository and checkpoint;
uncommitted changes without a recoverable checkpoint require visible rework. A
process restart is not permission to rerun successful tests or deployments blindly.

### Candidate and approval continuity

Freeze the workflow definition and relevant policy for the run; configuration updates
apply to new runs unless an explicit migration is supported. Context is refreshed
when source or task intent changes. A new candidate invalidates downstream unit/E2E
results and release approvals. Apply approvals only to the exact candidate artifact,
environment and policy. Authenticate approval in the coordinator and enforce release
controls again in CI/deployment; an agent's result or changed YAML cannot grant it.

Each code stage works on the run's recorded branch with an explicit base revision.
Persist committed candidate identity and checkpoint/artifact references before a
stage handoff; a later session checks out that identity rather than relying on
another session's mutable filesystem. Dirty work is recorded as incomplete and
cannot masquerade as the candidate verified by CI. A workflow definition cannot
silently change its verification commands through a candidate's own policy edits;
load release/verification policy from the trusted baseline and review changes to it.

Dispatch uses least-privilege nonproduction access. Production credentials stay in
native CI/environment secret stores, outside coding sandboxes. Approval and target
permissions are rechecked immediately before the effect, including access revocation.

## Forge integration and skill rewrite

Reuse `packages/cli/src/forge_cli/agent_context.py`, `views.py`, model extraction,
existing evidence import and native reports before adding commands or formats.
Evaluate the existing ICM context proposal for scoped retrieval and resumable briefs;
do not copy its ticket/session ownership assumptions into the new factory.

Proposed factory stage assignment includes contract version, workflow/stage/attempt,
repository plus model identity, candidate revision, task/incident references, required
model/flow/criterion references, result destination and allowed operations. Cross-repo
references are qualified by repository and model; do not assume core IDs are globally
unique or silently expand the current single-repository model resolver.

Context includes source/model identity, relevant files and flows, requirements,
constraints, checks, obligations, blockers and explicit missing/unmodelled coverage.
Stage results include the same assignment/candidate identity, outcome or blocked reason,
changed files/model references, actual native evidence/artifacts and a concise handoff.
Agent results are proposals. Deterministic validators and native provider readbacks own
stage completion. Bound result sizes and paths, reject escapes/symlinks and scrub secrets.
Pin a tested Forge distribution in sandbox images; do not depend on an arbitrary global
installation or require a source checkout of Forge in each customer sandbox.

Rewrite canonical repository skills, not the developer's global installed copies:

| Canonical skill | Planned change |
| --- | --- |
| `forge` | Explain the five owners; select model/context guidance and consume the assigned stage; remove homegrown-factory orchestration assumptions |
| `forge-setup` | Bind repository/model, OpenInspect project, native CI/deployment and Sentry project; preview before changing existing integrations |
| `forge-hydrate` | Model one critical flow first, include external dependencies and incident/source mappings with explicit uncertainty |
| `forge-business` / `forge-architect` | Retain discovery and design on demand; produce scope and criterion proposals, not a mandatory pipeline for every bug |
| `forge-ticket` | Become the compatibility entry for an externally owned issue/stage; remove mandatory `forge work evidence` and local ticket-store dependencies |
| `forge-build` | Consume a bounded patch stage, reproduce defects, change code/model together, return structured results and release control |
| `forge-test` | Distinguish developer tests from independent connected E2E; bind evidence to the exact candidate and actual target |
| `forge-review` | Assess code/model/evidence and report findings; distinguish authenticated review decisions from agent self-review |
| `forge-devops` | Cover Sentry instrumentation/intake, native deployment, observation, rollback and unknown-effect reconciliation; retire reliance on `forge maintenance` scheduling |
| `forge-security` | Evaluate incident/repository input, project boundaries, secret scopes and release-policy enforcement for the selected workflow |
| `forge-model-maintain` | Reconcile changed model scope and freshness; never equate successful extraction with successful repair |
| Compatibility redirects and shared references | Update runtime/CLI boundaries together, preserve custom skill edits and document retired commands without silently deleting user files |

Put common stage/result guidance in one shared reference. Start with an incident
reference under devops rather than introducing a broad new Sentry skill family.
Use the skill-creator procedure during the rewrite. Update skill metadata, discovery,
installer manifests and packaging tests. Regenerate CLI/model references through
`scripts/sync_skill_cli_reference.py` and `scripts/sync_skill_model_reference.py`;
never hand-edit generated copies. Test clean installed bundles for both harnesses.

## Unified UI integration — proposed addition

OpenInspect is the application foundation. Integrate Forge model views and the
ported LoopForge editor into its `packages/web/` shell, using the fork's project,
authentication, navigation and permission model. Retain existing OpenInspect work,
session and execution screens. Add model navigation and cross-links from incident
and stage records to architecture, flows, criteria and evidence. Forge is the product
identity; a separate local viewer may remain available from the same components.

Extract reusable views from Forge `apps/dashboard/src` behind explicit model-data,
selected-project, navigation and evidence interfaces. Keep one maintained component
source consumed by both builds through a versioned build dependency. Do not copy the
whole Vite application into Next.js or maintain permanent duplicate model pages.
Inspect browser-only APIs, CSS/theme collisions, providers and routing assumptions.
Use client-side module boundaries for canvas/browser code as required by Next.js.

Keep the Python model engine and CLI as versioned shared resources. Resolve snapshots
through the existing sandbox context/export path, with repository/revision identity;
the fork serves project-scoped model/evidence data through authorised APIs. The
browser must not gain arbitrary filesystem access or an unrestricted Python runner.
A stale snapshot is labelled with its actual revision. Runtime incident/run records
remain separate from authored architecture records.

The editor uses the same fork-owned graph validation and publication boundary as
file authoring. No LoopForge server, second login system or second scheduler is
introduced to preserve its appearance. Authoring an editor graph cannot grant
permissions or change the selected Codex billing account. Test UI-to-file-to-UI
round trips, dirty drafts, concurrent edits, auth expiry, node configuration,
publication and a real run, as well as project/model/session/evidence navigation.

## Sentry cloud Free workstream

Sentry cloud Free is an accepted constraint. [Current pricing](https://sentry.io/pricing/)
lists email alerts and CLI/MCP access on Developer, with API/third-party integrations
listed under Team. This is a capability uncertainty, not permission to upgrade.

1. On the actual non-trial account, inspect project access, quotas and supported
   automatic intake/authentication. Prove a controlled event reaches the chosen
   integration unattended. Reuse OpenInspect's native Sentry receiver if permitted.
2. If that receiver is unavailable, evaluate a documented, account-permitted scheduled
   CLI/MCP read path with supported unattended credentials. Reuse native scheduling,
   persist a cursor with an overlap window, and deduplicate fetched events. Handle
   pagination/rate limits and preserve the cursor on partial failure. Do not assume
   an MCP listing proves unattended authentication or entitlement.
3. If neither is supported, mark automatic Sentry intake blocked. Manual ticket intake
   can demonstrate later stages but cannot certify beta self-healing. Do not scrape
   the Sentry UI or add a paid service silently. Present the observed constraint and
   a concrete permitted integration decision before enabling automation.
4. Instrument each application using its native SDK. Configure explicit project,
   environment and release identifiers; map release identity to commit and deployment
   records. Add readable source maps/debug artifacts where relevant. Keep source-map
   access private where required; scrub personal data, tokens and sensitive request
   bodies. Configure noisy-error filtering and sampling deliberately.
5. Resolve alert project/release to an allowlisted repository/model/environment.
   Unmapped or conflicting records enter triage. Treat stack traces, issue text and
   attachments as untrusted data; they cannot add repositories, execute arbitrary
   commands or change deployment policy. Reuse native webhook authentication and
   account permission controls rather than implementing new identity machinery.
6. Observe intake lag/failure, quota exhaustion and missing telemetry separately from
   application recovery. Configure per-project concurrency, repair budget and pause
   controls. Historical alerts from an older release cannot reopen or close a newer
   release's recovery decision without explicit reconciliation.

Recovery requires a successful relevant synthetic/user journey plus sufficient
post-release observations for the configured window. Zero errors with zero traffic
is inconclusive. Failed deployment health uses the application's tested rollback or
escalation path; a code rollback cannot be assumed to undo database changes.

## Implementation sequence and completion evidence

All proposed fork modules below are new locations to confirm after checkout; they
are not claims that a durable workflow implementation already exists upstream.

| Phase | Work and authoritative locations | Depends on | Exit evidence |
| --- | --- | --- | --- |
| 0. Baseline and capability | Create the authorised upstream-tracking fork in a separate checkout; pin sources/licences; audit native session/automation contracts; prove Sentry Free intake and select actual platform host/provider | Current plan | Unmodified OpenInspect creates a real sandbox/session/PR on an isolated example; Sentry capability receipt; operating prerequisites and cost limits recorded |
| 1. Contracts and tests | Define the declarative LOOP schema, workflow/stage/result types and admission identity in fork `packages/shared/`; specify authoring/publication and fault-injection cases | 0 | Schema/graph fixtures, transition table, publication permissions and executable test skeletons reviewed for testability/security |
| 2. Durable LOOP execution and authoring | Port LoopForge's canvas/editor, inspectors, assisted authoring and publication API; extend native admission with workflow storage/reconciliation and existing session bindings | 1 | A newly authored LOOP publishes and executes; tests cover invalid graphs, immutable versions, bounded rework, restart, duplicate events, stale callbacks and unknown effects |
| 3. Forge bridge and skills | Integrate shared Forge model views in the fork UI; reuse context/evidence contracts; rewrite skills; pin sandbox distribution; publish structured stage artifacts into native session/run evidence | 1; integrate with 2 | Installed Codex and Claude bundles complete stage-contract journeys; model consistency and native report identity validated; user-edited guidance preserved |
| 4. Sentry and application adapters | Implement the proven free-account ingress path; bind incident/release/model; instrument isolated example; configure existing CI/preview/release/observe/rollback interfaces | 0, 2, 3 | Real controlled event admits one run; duplicates/out-of-order events and missing/quota-limited telemetry are handled; no privileged credentials in sandboxes |
| 5. Connected example and operator UI | Expose current stage, evidence, unknown/blocked reasons, retry/pause/approve and provider links in the factory; run the entire example with real infrastructure and injected failures | 2–4 | One connected native journey proves repair and recovery; interruption after provider acceptance causes reconciliation without duplicate release; UI readback survives refresh/restart |
| 6. Ostire acceptance | Discover Ostire's actual repo/model and selected nonproduction target; hydrate a bounded critical flow; add real SDK/release bindings and existing application tests; rehearse promotion and recovery | 5 | Separate Ostire-specific incident-to-recovery evidence; initially retain human release approval |
| 7. Second application and reduction | Identify the other application and repeat its own acceptance; retire duplicated Forge execution/UI only after replacement evidence; document compatibility/export/rollback | 6 | Application-specific evidence, preserved historical records, supported upgrade/restore and a smaller maintained Forge runtime surface |

Phases 2 and 3 may be developed independently after the contracts are fixed; they
must integrate before application acceptance. This is sequencing, not an instruction
to create multiple agents or publish changes. Do not provision, purchase, instrument
production, push a fork or deploy merely because this planning document names it.

## Verification, recovery and migration

The linked [specification](../specifications/model_backed_beta_maintenance.md) owns
observable criteria. Author native test cases with `verifies` mappings when the real
tests are implemented. The primary oracle is actual provider/application state, not
the coordinator's own completion flag.

| Verification environment | Required scenarios |
| --- | --- |
| Native unit/storage integration | Atomic stage/intent updates, delivery races, payload conflicts, stale generations, retention/tombstones, expired access, schema migration and result validation |
| Connected isolated example | Genuine Sentry event -> ticket -> model context -> real agent -> regression -> PR/CI -> preview -> connected E2E -> approval -> release -> recovery observation |
| Fault-injected real provider journey | Crash before/after session dispatch, PR creation and deployment acceptance; restart during review; lose sandbox; revoke access; force failed health and rollback; detect insufficient traffic |
| Skill distribution | Clean installed bundle, Codex and Claude discovery, updated shared references, customized-file preservation, stale context and forbidden-action cases |
| Ostire, then each other application | Its real user journey, persistent readbacks, target credentials, exact deployed revision and application-specific recovery |

Run native upstream tests and applicable Forge product checks for implemented
changes. The authoritative Forge inventory remains `.forge/checks.yaml`; record
missing Docker/SSH/browser/remote infrastructure rather than substituting mocks.
Plan-only validation compiles the authored model; it does not certify functionality.

Migration is additive initially: put new workflow state in versioned fork storage,
preserve existing sessions and old Forge ticket/evidence records, and use external
links instead of importing a competing ticket lifecycle. Keep the old runner disabled
per migrated project so two factories cannot repair the same environment. Preserve
export/read access until an explicit retirement migration is accepted.

Before upgrades, pause new dispatch and reconcile in-flight effects. Rehearse
populated backup/restore for D1/coordinator storage, object artifacts and referenced
provider state. A restored old snapshot may predate completed deployments: start
in reconcile-only mode, compare external effects, then enable dispatch. Pin compatible
runtime/schema versions; keep rollback additive or restore a compatible snapshot
without automatically reissuing effects. Record data-loss/recovery expectations for
the selected host before accepting unattended operation.

## Decisions still needed before dependent work

- Fork owner/repository and deployment authority; no new remote repository exists yet.
- Actual OpenInspect host and sandbox provider, nonproduction access and spend caps.
- Sentry Free automatic ingress capability and supported unattended authentication.
- Ostire repository path, current model coverage, CI/deployment and intended beta target.
- The second application is unspecified. The user clarified that the earlier question
  about “my app” was unclear; no application identity or environment is inferred.
- Per-application automatic actions, release approver, observation thresholds and
  rollback/data-migration limits. Start with human release approval.

These do not block authoring the platform contracts. They block provisioning,
unattended activation and application-specific acceptance as applicable.

## Planning checkpoint

Completed: current Forge model/skill/runtime boundary review; upstream workflow,
automation and storage source inspection; proposed contracts, skill rewrite,
Sentry capability gate, rollout sequence and acceptance specification.

Baseline model compilation: exit 0, seven existing warnings and 313 informational
findings. Initial plan validation: exit 0; the new document and specification both extract,
with eight requirements and 21 criteria. The 21 additional `missing_test` warnings
are expected for proposed, unimplemented acceptance criteria; the seven baseline
warnings remain. No model errors were observed. `git diff --check` passed.

Design self-review covered state authority, lost acknowledgements, stale approvals,
cross-project access, evidence provenance, Sentry Free entitlement and restore
replay. No independent reviewer or implementation tests ran, and no cloud/customer
acceptance is claimed. Validation outputs are private under
`.forge/local/beta-maintenance-planning/`.

Next implementation action: phase 0 in an isolated OpenInspect checkout, followed
by the contract/verification increment. Update this checkpoint with observed evidence
and resolved decisions rather than restarting factory selection.
