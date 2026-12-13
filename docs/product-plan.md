> Current direction: Forge is open source. Accounts, paid activation, subscriptions,
> Supabase and Stripe are retired from the product. Historical commercial checklists
> below are not release requirements. The public website distributes native bundles;
> local installation, upgrade and uninstall require no Forge identity service.

# Forge — product build plan

> **Current scope (9 December 2026):** The dashboard runs locally or through the private
> portable worker (`forge launch cloud`). The retired hosted multiuser dashboard and
> outbound connector remain deferred in `future-updates/cloud-dashboard`. Forge
> installations are account-free; billing, subscriptions and workspace administration
> are retired.
> The [onboarding gates](../.forge/knowledge/onboarding-readiness.md) define current
> customer acceptance. Historical product checklists below are not a completion ledger.

Status: historical implementation proposal with current-scope amendments. Originally
written 28 October 2026; onboarding scope reconciled 9 December 2026. This document
alone does not authorise purchases, deployment, account changes or Ostire access.

## MVP scope decision

The accepted self-maintenance direction is recorded in
[`self_maintenance.md`](../.forge/specifications/self_maintenance.md), with
[implementation sequencing and current limits](../.forge/knowledge/self-maintenance-design.md).
It specifies a customer-owned persistent runner invoking native agent CLIs,
user-selected real verification environments, a shared/isolated deployment toggle,
and maintainer review before merge or production action. These reusable mechanisms
are implemented and exercised locally. Activation still requires project-owned
adapters, a committed checkout and verified native repository controls; the
historical sections below do not establish production recovery.

The dashboard includes a unified Work workspace for tickets, coding-agent handoffs
and maintenance incidents, approved on 5 December 2026. Work replaces the separate
Project management and Maintenance pages; Deployments remains separate. Work now has
private portable-worker dispatch; its local implementation remains transitional
validation support. This does not establish completion of the broader M6 / D3
delivery-management scope. Model browsing, testing, deployments and local operations
remain in scope.

## Repository layout

The previous package is archived under `legacy/`. Forge stays in one repository with the following maintained source boundaries. Framework-specific source/test/migration directories are added as actual implementation requires them; scaffold directories are not completed products. The existing `apps/marketing/` prototype is preserved. Current CI validates the model, CLI, dashboard, website and connected worker. Archived-package validation is limited to legacy changes or manual dispatch.

```text
packages/
  model/                 # Model engine; canonical schemas/; package tests
  cli/                   # Commands/runner; templates/project/; package tests
apps/
  dashboard/             # Customer frontend/backend, migrations and tests
  marketing/             # Static website/installer; commercial history is inactive
skills/                  # Canonical agent skill sources
recipes/
  github/                # Customer gh scripts/workflow templates
  gitlab/                # Customer glab scripts/pipeline templates
  deployment/            # Optional provider-CLI recipes
contracts/
  execution/             # Cross-product operation/run/result interfaces
  licensing/             # Activation/entitlement interfaces and fixtures
deploy/
  dashboard/             # Customer deployment assets for Forge itself
  marketing/             # GitHub Pages and native release operations
examples/                # Generic runnable customer projects
tests/                   # Cross-product acceptance/compatibility tests
scripts/                 # Forge developer build/release tooling
docs/                    # Plans, decisions and contributor documentation
.github/workflows/       # Forge's own CI/release automation
legacy/                  # Internal archived implementation
```

### Packaging and source-of-truth rules

| Source | Distribution / ownership |
|---|---|
| `packages/model/` and `packages/model/schemas/` | Bundle engine and schema resources into CLI and compatible dashboard builds. Separate folders do not require a separately published model package. |
| `packages/cli/templates/project/` | Initialization templates populate the customer's `.forge/`; template-tooling README files are not copied as project content. |
| `skills/` | One canonical source. CLI/plugin packaging generates the resources installed at each supported agent's discovery paths. No manually synchronized second source tree. |
| `recipes/` | Optional examples selected/adapted by skills into customer `.forge/scripts/` and platform workflow paths. No provider-specific core connectors. |
| `contracts/` | Canonical execution specifications and historical licensing contracts. Reference model schemas instead of duplicating them. Shared runtime helpers can be extracted when needed; no generic common package upfront. |
| `apps/dashboard/` and `deploy/dashboard/` | Separately packaged customer-hosted UI/backend, compatible model functionality, database migrations and bootstrap assets. |
| `apps/marketing/` and `deploy/marketing/` | Static GitHub Pages website and native installer metadata; no account/billing service. |

### Customer project layout (distinct from this repository)

```text
.forge/
  settings.json          # Local identity and model descriptor; no credentials
  crawler.yaml
  system.yaml
  containers.yaml
  entities.yaml
  decisions.yaml
  operations.yaml
  specifications/        # Specifications containing requirements and acceptance criteria
  knowledge/
  outcomes/
  scripts/               # test.sh, deploy.sh, status.sh, custom operations
  local/                 # Ignored local cache/logs/runtime state
```

The [glossary storage contract](product-model-glossary.md#file-structure-and-storage-ownership) defines the authoritative home for each documentation record and the generated local indexes.

Customer source keeps code-owned annotations. Agent skill folders and GitHub/GitLab workflow files remain at platform-required discovery locations outside `.forge/` as applicable. Credentials stay in credential stores/CI secrets. The CLI discovers `.forge/`, resolves the operation manifest and invokes a project-owned script locally or through its configured executor.

The internal archived `forge/` workspace format remains unchanged. Forge must explicitly detect and offer a migration to `.forge/`; never silently overwrite, merge competing roots or assume old commands already support the new layout. Include migration and round-trip preservation tests before claiming compatibility.

## Objective and working approach

Build a general software lifecycle workbench through which one person can direct design, implementation, independent verification, deployment and operation using their own coding agents, repository and infrastructure. Forge provides the professional model, durable coordination, repeatable operations, evidence and user interface. It does not replace the coding agent, CI service, cloud platform or native test frameworks.

Develop hands-on against Forge-owned examples, controlled environments and test
accounts. Ostire is reserved for customer acceptance after Forge-side product checks
and clean installation. Treat it as a fresh customer: no special account flags,
pre-created project state, bespoke core changes or hidden setup. Local model inspection
does not require public billing or the retired hosted dashboard. Remote worker
operation and production maintenance each retain their applicable gates
in the onboarding runbook. Ostire's infrastructure and code are not assumed here.

The four products below are the delivery structure. IDs identify work packages, not sequential phases. Supporting shared systems have named owners so essential work is not left between products.

## Agent-maintained model: delivery requirement

Agents maintain the model as part of engineering work; developers are not expected to manually author routine architecture updates. For every implementation change, the build/hydration skills inspect affected source and model references, update applicable C1/C2 records, C3 annotations, data definitions, decisions and knowledge, or record an evidence-backed no-change conclusion. Agents must not invent business rationale; unresolved intent goes to the operator.

Forge validates schema/reference integrity deterministically. Independent review checks semantic agreement with the implementation, and tests/runtime evidence establish only the behaviours they actually exercise. Passing the crawler alone does not prove model accuracy. An outcome cannot be marked complete while required model reconciliation or review is unresolved. Changes made outside Forge are detected as unreviewed revisions and reconciled on the next crawl/review, not assumed current.

The dashboard shows modeled revision, review/evidence provenance, freshness and outstanding discrepancies. Developers set intent, review consequential decisions and resolve exceptions; ordinary model editing belongs to agents. Acceptance tests must exercise repeated code changes, missed annotation updates and external edits, measuring correction effort and agent cost rather than assuming zero human oversight. Ostire remains the final customer-style validation only.

## Product boundaries and ownership

| Product | Runs where | Owns | Does not own |
|---|---|---|---|
| Model | Customer repository; compiled by local/CI tools | Architecture, annotations, decisions, knowledge, outcomes and versioned interchange contracts | Provider credentials, billing state or a copy of all runtime logs in Git |
| Plugin / CLI | Customer workstation, CI runner or designated worker | Skills, model extraction, execution, evidence capture, handoffs, installation and licensing client | Provider-specific connectors in core or a new coding-agent harness |
| Marketing | Forge-operated website and commercial services | Signup, organizations, memberships, billing, entitlements, downloads and support access | Customer source code, model snapshots, cloud credentials or operational audit database |
| Dashboard | Customer infrastructure; local mode on workstation | Model views, project control, evidence/history, runtime state, audit records and local authorization | A mandatory Forge-hosted project control plane |

Project source, schemas, annotations, skills, scripts and workflow definitions remain in the customer's repository. Generated evidence, runtime state and audit history remain in customer-controlled storage. Customer ownership does not mean committing database files, logs or secrets to Git. Subscription metadata is an explicit exception: it lives in Forge's commercial service.

## Product checklists

Unchecked means the Forge work package has not been accepted; it does not imply its existing baseline is absent. Detailed scope and acceptance evidence follow under each product. Mark complete only against recorded verification.

### Model

- [ ] **M1 — Publish a coherent glossary and machine-readable versioned schemas**
- [ ] **M2 — Clarify C4 responsibilities**
- [ ] **M3 — Refine annotations**
- [ ] **M4 — Professional data/security views**
- [ ] **M5 — Decisions and knowledge**
- [ ] **M6 — Delivery outcomes**
- [ ] **M7 — Evidence identity**
- [ ] **M8 — Comparisons and validation**
- [ ] **M9 — Compatibility**
- [ ] **M10 — Agent-maintained reconciliation**

### Plugin / CLI

- [ ] **P1 — Distribution for supported coding-agent surfaces, versioned skills and ordinary CLI installation. Document manual installation as fallback; marketplace availability depends on each platform's submission rules.**
- [ ] **P2 — Account linking and activation**
- [ ] **P3 — Project lifecycle**
- [ ] **P4 — Repository operation manifest plus generic runner**
- [ ] **P5 — Execution locations**
- [ ] **P6 — Remote lifecycle scripts**
- [ ] **P7 — Evidence ingestion**
- [ ] **P8 — Durable coordination**
- [ ] **P9 — Skills**
- [ ] **P10 — Policy**
- [ ] **P11 — Support and releases**

### Marketing

- [ ] **W1 — Marketing site**
- [ ] **W2 — Accounts**
- [ ] **W3 — Stripe checkout and customer portal; plan definitions, invoices, payment-method changes, renewal, cancellation, failed payment and refunds handled by policy.**
- [ ] **W4 — Subscription reconciliation**
- [ ] **W5 — Entitlement service**
- [ ] **W6 — Installation management**
- [ ] **W7 — Downloads, release notes, compatibility matrix, support entry point, service status and notification emails.**
- [ ] **W8 — Commercial operations**

### Dashboard

- [ ] **D1 — Product UX**
- [ ] **D2 — Model views**
- [ ] **D3 — Delivery control**
- [ ] **D4 — Runs and environments**
- [ ] **D5 — Controlled actions**
- [ ] **D6 — Authentication/authorization**
- [ ] **D7 — Customer runtime database and artifact storage**
- [ ] **D8 — Audit**
- [ ] **D9 — Self-hosted bootstrap**
- [ ] **D10 — Operational maintenance**
- [ ] **D11 — Licensing and connectivity**

## 1. Model — professional architecture and lifecycle specification

Documentation-model design: [glossary, hierarchy and signatures](product-model-glossary.md). It preserves the C4 backbone with data and flows, adds specification documents containing requirements and acceptance criteria, and simplifies decisions to explained links with supersession. C4 test cases store `verifies` links to criteria with coverage descriptions; reverse test lists are derived, not authored; execution and test-result storage remain separate product work. It does not mark M1–M10 complete or change the delivery sequence.

Implementation evidence: [product model baseline](product-model-implementation.md) records schemas, extraction/validation, generic examples and checks. This delivers the model-only foundation of M1/M2 and portions of M3/M8/M9/M10. Shared trace/comparison/review APIs, CLI adapters, explicit maintenance, a multi-container evolution example and snapshot migration are documented in [model queries and maintenance](product-model-queries.md). Product acceptance checkboxes remain open where full dashboard consumption, older authored-format migration or broader lifecycle work is still required.

Starting point: retain the existing C1/C2 central schema, code-owned C3 extraction, entities/data shapes/persistence/lifecycles, decision records, knowledge documents and validation. Refine the model deliberately before expanding fields.

| ID | Build | Completion evidence |
|---|---|---|
| M1 | Publish a coherent glossary and machine-readable versioned schemas: C1–C4 architecture (including specialized code test cases), entities/structures/storage, flows, specifications containing requirements and acceptance criteria, explained decision links and supporting documents. Define required vs optional fields and examples. | Valid and invalid fixtures for every public schema; CLI and dashboard consume the same definitions. |
| M2 | Clarify C4 responsibilities: C1/C2 centrally authored; C3 beside implementation. Treat C4 code-level views as optional derived detail, not mandatory class-level annotation. Preserve cross-container flows and keep component-flow detail and code/test descriptions source-owned. | Example systems are representable without duplicated ownership or artificial components. |
| M3 | Refine annotations: stable IDs, source anchors, ownership and minimal useful payloads. Support partial hydration and identify unmodeled areas. Deprecate redundant fields with migrations, not silent breakage. | An existing example can be incrementally modeled; changed/deleted references produce useful diagnostics. |
| M4 | Professional data/security views: entity ownership, storage, lifecycle, schema/contracts, tenant boundaries, sensitivity and access assumptions. Distinguish declaration from verified enforcement. | A multi-tenant example exposes its boundaries and links verification evidence without claiming automatic isolation. |
| M5 | Decisions and knowledge: two-endpoint links with a description explaining the choice and supersession history; supporting Markdown docs/runbooks link to model items and can hold shared rationale. Alternatives and consequences are prose when useful, not mandatory fields. Preserve historical endpoints without treating retired code as current architecture. | Decisions can be traced to affected elements; outdated or dangling references are visible. |
| M6 | Delivery outcomes: intent, acceptance criteria, scope, plan/task dependencies, role, stage, status, gates and handoff. Stage and status are separate. Record explicit changes to acceptance criteria. | A generic outcome can be resumed by a new agent session without reconstructing chat history. |
| M7 | Evidence identity: model version, repository ID, requested ref, actual SHA/dirty-tree fingerprint, artifact/deployment identity, environment, run ID, timestamps, evidence origin and freshness. Separate observed facts, declarations and inference. | Wrong-revision, missing, expired and malformed evidence cannot pass a release gate. |
| M8 | Comparisons and validation: architectural additions/removals/changes, affected modeled flows, reference checks and missing evidence. Label impact inferred from the model; do not claim complete program analysis. | Deterministic changes on known fixtures, actionable source locations and stable serialization. |
| M9 | Compatibility: schema evolution policy, skill-led project migration with deterministic helpers, snapshot/export specification and documentation matching implementation. | Existing baseline fixtures migrate without data loss; unsupported versions fail clearly. |
| M10 | Agent-maintained reconciliation: affected-model analysis, updates or justified no-change result, independent semantic review and completion gate. | Repeated changes and intentionally missed updates produce correct reconciliation or visible unresolved findings; developer does not manually maintain routine model records. |

Key records shared with other products: `ModelSnapshot`, `Outcome`, `OperationDefinition`, `Run`, `Deployment`, `VerificationEvidence`, `AuditEvent`. Keep licensing outside architectural project schemas; reference only entitlement status in runtime UI where needed.

## Local dashboard

The dashboard uses the CLI's loopback server and reads working files. The commercial
website and account API are separate services, and the model engine is a shared
library. Cloud dashboard code is deferred; see deploy/dashboard/README.md.

## 2. Plugin / CLI — agent guidance and repeatable execution

Approved CLI revision (28 October 2026): `forge launch` replaces `forge audit`; model extraction runs behind status/context/export/dashboard workflows. Agent context is `forge agent context`; standalone knowledge, migration, outcome commands are excluded from the initial public surface. Migration is skill-led and evidence normalization is available during execution and through `forge evidence import`. The complete implemented command and flag contract is in [the CLI README](../packages/cli/README.md). Existing skill instructions are guidance, not execution guarantees.

Named scripts are discovered from `.forge/scripts/`: `forge test --dev` selects `test/dev.sh`, `forge deploy --staging` selects `deploy/staging.sh`, and custom multi-environment commands follow the same convention (`forge run check_authentication --dev` selects `check_authentication/dev.sh`). A single custom operation remains `<name>.sh`. Target environment is explicit configuration; filenames do not imply production permission. CLI implementation and contract tests do not mark commercial-service, hosted-dashboard or provider acceptance complete.

| ID | Build | Completion evidence |
|---|---|---|
| P1 | Distribution for supported coding-agent surfaces, versioned skills and ordinary CLI installation. Document manual installation as fallback; marketplace availability depends on each platform's submission rules. | Clean-machine installation, agent discovery, upgrade and uninstall tests; installation does not imply activation. |
| P2 | Account linking and activation: `forge login/logout`, browser-assisted pairing, headless CI activation and protected local credentials. Use distinct human, installation and automation identities. | Both website-first and plugin-first users activate the same organization entitlement; tokens can be rotated/revoked. |
| P3 | Project lifecycle: `forge init`, `forge launch`, `forge doctor`, `forge status`; detect repository/configuration, validate prerequisites, attach existing installation and open correct project. | Existing projects are not overwritten; occupied ports and project identity are checked; incomplete setup is resumable. |
| P4 | Generic local runner: named Bash scripts with inputs, exit status, logs, timeout and cancellation. Structured evidence is optional except the monitoring contract. | CLI/dashboard use the same script; zero exit never fabricates passing tests or deployment health. |
| P5 | Existing tools own remote execution. A local script may invoke a provider CLI, while Forge links to provider results. | No Forge executor registry or remote job state machine. |
| P6 | Retired: generic remote lifecycle adapters. | Removed following the operator simplification; native tools own submit/inspect/cancel/recovery. |
| P7 | Evidence ingestion: fix current adapters, retain native frameworks, stable case IDs, logs/artifacts and criterion mappings. Distinguish process success, test success and deployment health. | Real reports plus failure fixtures; empty/skipped-only/mismatched evidence does not satisfy configured acceptance. |
| P8 | Lightweight ticket handoff and status around existing coding agents, with model context and evidence links. | Prevent duplicate launches and preserve session links without replacing agent planning or execution harnesses. |
| P9 | Skills: general forge guidance/orchestration; setup, business, architect (specification/design/planning), hydrate, security, build, test, review, devops (deployment/operations), and model-maintain (including migration). Canonical workflow sources are in skills/; completion still requires agent delivery acceptance. Skills author scripts once, validate them and maintain them as project code; every build reconciles model/annotations/docs and records review evidence. | Agent configures and executes a complete example outcome; independent verification does not quietly weaken acceptance criteria to pass. |
| P10 | Local script boundaries: explicit selection, contained paths, literal arguments and private history. | Native providers own production approvals and deployment locks; no Forge signed production-approval authority. |
| P11 | Support and releases: diagnostics with redaction, supported OS/Bash/CLI matrix, dependency checks, package integrity, migration/rollback guidance and managed skill conflict handling. | Fresh and upgraded installations pass the same acceptance suite; support bundle excludes secrets and private code by default. |

CI clarification: GitHub/GitLab stores and schedules workflows. Jobs run on either provider-hosted runners or explicitly configured customer-managed runners. A workstation does not become a remote runner merely because Forge is installed. Provide customer-managed runner setup guidance and health checks; make execution location visible.

### Project-owned script contract

| Concern | Required behaviour |
|---|---|
| Files | `.forge/operations.yaml` and `.forge/scripts/*.sh`, `.github/workflows/forge-*.yml` or `.gitlab-ci.yml`; names can be configured. Ignore generated local run files in Git. |
| Inputs | Operation, environment, executor, unique request/run IDs, source identity, output directory and optional target deployment ID/URL. Secrets are injected by customer credential systems, never model fields. |
| Outputs | Versioned `result.json`, logs and evidence paths; status, timestamps and identities. Deployment scripts return observed deployment metadata; tests identify their actual target. Unknown stays unknown. |
| States | Submitted/queued/running/succeeded/failed/cancelled/timed-out/unknown are explicit. Exit zero without required evidence means incomplete. Dispatch acknowledgement is not completion. |
| Recovery | Inspect native provider state before retry; local process deadlines and cancellation acknowledgements. Cancellation may not undo a provider mutation. Recovery/rollback is an explicit project operation, especially for database changes. |
| Independence | Scripts can be invoked directly outside Forge. The commercial licence gates Forge functionality, not ownership of the customer's code or their ability to use provider CLIs. |

## 3. Marketing — commercial product and entitlement authority

Historical starting point: the initial repository audit found no implemented
commercial account/billing product. Current account/billing implementation and
remaining commercial deployment gates are documented in `deploy/marketing/README.md`.
Those gates apply to commercial acceptance; local onboarding has its own gate.

| ID | Build | Completion evidence |
|---|---|---|
| W1 | Marketing site: clear value, real demo, product boundaries, customer ownership, installation paths, pricing, supported environments and documentation. Explain local/customer-hosted operation and subscription requirements plainly. | New user can identify requirements, costs and supported setup without founder explanation. |
| W2 | Accounts: established authentication implementation, verification/recovery, organizations, invites and owner/admin/member roles; secure session lifecycle. Do not build password cryptography from scratch. | Account recovery and organization isolation tests; no cross-organization billing or licence access. |
| W3 | Stripe checkout and customer portal; plan definitions, invoices, payment-method changes, renewal, cancellation, failed payment and refunds handled by policy. | Successful checkout and every lifecycle transition tested; returning from checkout alone never grants access. |
| W4 | Subscription reconciliation: verified webhooks, idempotent processing, durable retries, out-of-order handling and periodic reconciliation with Stripe. | Duplicate/delayed/missing events converge to correct entitlements; outage recovery does not double-provision or incorrectly revoke. |
| W5 | Entitlement service: versioned signed leases for organization, installation, features and expiry; activation limits, refresh/revocation, signing-key rotation and audit. | CLI and dashboard enforce identical test vectors; signing keys remain server-side. |
| W6 | Installation management: pairing codes, registered instances, device/automation token revocation, licence status and links to customer dashboards. Minimize identifiers sent home. | Both install-first and signup-first journeys converge; reinstall and instance transfer work without orphaned seats. |
| W7 | Downloads, release notes, compatibility matrix, support entry point, service status and notification emails. | Correct signed/versioned artifacts are delivered and older supported versions remain available. |
| W8 | Commercial operations: admin support tools, access audit, monitoring, backups/restores, incident/runbooks, account export/deletion policy, third-party licence inventory and product terms. | Restore a test account/subscription database; support access is scoped and logged; distribution rights checked before release. |

Reuse Stripe for payment collection and billing management. The commercial service maps subscriptions to Forge entitlements; it never receives customer deployment credentials or source/model content for ordinary licence checks.

### Subscription enforcement proposal

This honours the user's request for subscription validation in both CLI and dashboard. Exact pricing, lease duration, offline grace and renewal terms are business settings to approve before billing launch; do not silently carry forward the earlier perpetual-use assumption.

| Situation | Proposed behaviour |
|---|---|
| First activation | Authenticate and validate subscription online; exchange a short-lived pairing code for a protected installation identity and signed entitlement. No signing secret in the client. |
| Normal use | CLI and dashboard server check signed cached entitlement locally at protected action boundaries; periodically refresh by outbound HTTPS. Browser UI is not the enforcement boundary. |
| Temporary licence-service outage | Previously activated installations use a bounded, documented grace period and surface degraded status. A timeout is not proof of nonpayment. |
| Expired/cancelled/revoked access | After contractual validity/grace ends, block new paid Forge operations consistently. Preserve read/export/recovery access and customer artifacts. Explicit revocation takes effect on refresh or lease expiry; instantaneous offline revocation is impossible. |
| In-progress operation | Do not terminate a deployment because a refresh fails mid-run. Continue collecting status/evidence and allow safe cancellation/recovery; check entitlement before new paid work. |
| CI automation | Use organization-scoped automation activation, protected CI storage and short-lived/cached leases. Never require an interactive login in a job. |
| Privacy | Send only necessary licence/installation/product-version identifiers; no repository contents, runtime logs, model snapshots or provider secrets. Document the payload. |
| Limits of enforcement | Customer-administered software can be modified. Signed leases deter casual copying and govern supported use; they cannot make local software unpatchable. Licensing is commercial enforcement, not the whole moat. |

The subscription service is therefore an explicit ongoing dependency for paid Forge features after grace, but is not in the immediate path of each provider command. Customer workflows and directly invoked scripts remain theirs to operate.

## 4. Dashboard — customer-hosted project workbench

Starting point: reuse the crawler, rendering concepts and static export, but replace the local read-only audit server with a secure application boundary before adding execution controls. A static HTML export remains read-only.

| ID | Build | Completion evidence |
|---|---|---|
| D1 | Product UX: project/outcome overview, architecture navigation, decisions/knowledge, changes, tests, deployments, operations and audit. Consistent environment/revision selector and contextual detail panel. | Hands-on walkthroughs answer what changed, why, what ran and what is currently deployed without one giant diagram. |
| D2 | Model views: C1/C2/C3 drilldown, business flows, data lifecycles/ownership, security boundaries and source links. Search, filtering, accessible navigation and useful empty/error states. | Complex and partial example models remain readable; no evidence is fabricated to fill missing sections; model revision, agent reconciliation and unresolved discrepancies are visible. |
| D3 | Delivery control: outcome status, next action, dependencies, agent handoffs, evidence gates and recorded decisions. | Operator can resume work and understand blockers from the dashboard alone. |
| D4 | Runs and environments: requested vs actual revision, logs, reports, deployed URLs/artifacts, test-to-flow mappings, historical comparison and explicit freshness. | Wrong-target evidence is rejected; concurrent jobs and delayed remote status render correctly. |
| D5 | Controlled actions: same runner contract as CLI for test/deploy/status/cleanup/recovery. Execute through a designated customer worker/CI executor; use scripts without provider-specific browser code. | Permissions and licensing enforced server-side; action correlation survives page refresh and worker restart. |
| D6 | Authentication/authorization: instance administrator bootstrap, user sessions, roles/project permissions and organization binding. Prefer standard identity components; separate user permission from subscription entitlement. | Unauthorized actions and cross-project access fail; cached entitlement never substitutes for authentication. |
| D7 | Customer runtime database and artifact storage: outcomes/checkpoints, run/deployment references, external approval references, audit events and indexed snapshots. Store large logs/reports in customer file/object storage with retention and integrity metadata. | Database constraints prevent duplicate events; retention, export and restore tests preserve links. Git remains authoritative for authored model/docs/scripts. |
| D8 | Audit: actor, action, target, revision, environment, request ID, authorization/entitlement decision and result; append-oriented history, redaction and scoped access. | Can reconstruct a release and who authorized it. Do not promise tamper-proof audit against the customer's database administrator; stronger evidence requires separately controlled storage. |
| D9 | Self-hosted bootstrap: packaged application, database, storage, configuration, domain/TLS, health checks and installation instructions; supplied deployment scripts use customer CLIs. | A clean supported host can install from published instructions, pair entitlement, connect a repo and survive restart without founder intervention. |
| D10 | Operational maintenance: backup/restore, database migrations, compatible updates, job reconciliation, diagnostic bundle, uninstall/export and storage capacity handling. | Upgrade and restore rehearsals pass; database rollback limitations are explicit and tested, not assumed. |
| D11 | Licensing and connectivity: outbound entitlement refresh with cached signed lease, visible degraded status, local enforcement, and customer-approved model/run synchronization. | Vendor outage exercises grace policy; customer project data never needs to pass through Forge's commercial service. |

### Proposed hosting baseline to prove first

Provide one documented reference installation: packaged dashboard/API plus a designated execution worker, customer-managed PostgreSQL and durable artifact storage. Worker may share a host initially but is a separate authority/process boundary with constrained repository and credentials access. A container-based bootstrap recipe is a proposal to validate, not an assumption that every target host supports containers.

Local preview can use filesystem-backed artifacts and a lightweight local runtime store; it must not imply production-grade shared database concurrency. Keep a common model/run protocol between local and hosted modes. Choose the smallest local persistence implementation after the contracts are agreed rather than committing to two full database stacks up front.

The Marketing product’s commercial account database is separate from every customer dashboard database. Customer dashboard login can use a chosen identity provider with local account/role mapping; Forge account pairing establishes the licence, not universal access to every project. A first-install pairing flow must not leave a public unauthenticated administrator endpoint.

## Shared systems — the missing work between products

| System | Owner / required result |
|---|---|
| Versioned contracts | Model owns schema; Plugin and Dashboard implement compatibility; Website owns entitlement schema. Test cross-version compatibility explicitly. |
| Execution/state engine | Plugin owns generic runner and checkpoint protocol; Dashboard owns customer-hosted persistence/control API. One set of state transitions, not parallel CLI/UI implementations. |
| Identity and licensing | Website issues identities/entitlements; CLI and Dashboard share verification semantics. Standard auth libraries/service candidates and a licensing service such as Keygen should be evaluated before custom cryptography. |
| Distribution/bootstrap/update | Plugin owns installation and agent packages; Dashboard owns hosted deployment recipes; Website publishes versions and entitlements. Include signed releases, supported versions and migrations. |
| Customer storage/recovery | Dashboard owns runtime database/artifacts; Model owns repository records. Document source of truth, backups, retention and restore responsibilities. |
| Quality/security/operations | Every product supplies automated tests and hands-on acceptance; a cross-product suite proves lifecycle behaviour. Maintain threat model, dependency inventory and incident runbooks. |

## What to start with

**Start with the Model–Dashboard contract and an interactive dashboard prototype on existing Forge fixtures.** This preserves the requested hands-on dashboard-first work while preventing licensing, outcomes and run history from being bolted on later.

First concrete work package: agree the glossary, IDs and minimal `ModelSnapshot`, `Outcome`, `Run`, `Deployment`, `Evidence` and entitlement-status interfaces; sketch the complete new-customer journey; then implement the architecture/flow/detail-panel dashboard with representative missing/stale/failed data. Do not finish every possible model field before building the interface.

The historical integrated-product target is navigating a real example from intent
through architecture, source, decisions and evidence, identifying the next delivery
action and following signup through customer operation. Development uses fixtures
and test accounts, never Ostire. Apply the current onboarding runbook's separate
local, remote and commercial gates rather than treating all historical packages as
prerequisites for a local inspection.

## Reliability and development acceptance

“Works 100% of the time” is the intended quality bar, not a defensible guarantee across networks, user scripts and external providers. Require all mandatory acceptance cases to pass in the declared support matrix, zero unresolved critical/high-severity release blockers, and truthful recoverable failure states. Set measured latency/availability and recovery targets before implementation of the commercial service and hosted reference deployment; do not invent achieved SLOs.

| Test area | Required coverage before Ostire |
|---|---|
| Model | Schema fixtures, migration, duplicates/missing refs, source changes, dirty checkout, partial models and deterministic diffs. |
| Execution | Real local scripts and sandbox CI runs; bad quoting, missing CLI/auth, crashes, timeout, cancellation, retries, concurrent mutations and duplicate callbacks. |
| Verification | Real native reports, malformed/empty reports, skipped tests, wrong revision/deployment, stale evidence and independent correction loop. |
| Accounts/licensing | Signup/recovery, organization isolation, checkout, delayed/duplicate/out-of-order webhooks, failed renewal, expiry/revocation, outage/grace, key rotation and headless CI. |
| Self-hosting | Clean install, paired authentication, TLS, worker permissions, database unavailable/full storage, restart, backup/restore, update/migration and uninstall/export. |
| Agent skills | Supported agent surfaces, scoped handoffs, interruption/resume, bounded retries, no weakening acceptance to turn failures green. Skills alone do not guarantee agent behaviour. |
| Portability | At least two generic example projects and a customer-authored CLI operation, with no provider names or project rules added to core. |
| Experience | Hands-on workflow walkthroughs, accessible controls, useful errors, no undocumented manual step, appropriate loading/pending states. |

## Final Ostire acceptance — current customer journey

Freeze a verified artifact and execute the applicable steps as a fresh customer.
Record local onboarding, remote operation and commercial acceptance separately.
Start commercial checks with billing sandbox flows; a deliberate live-payment check
requires explicit authorization at execution time. If a defect is found, fix it
generally, rerun affected regressions and repeat the affected customer journey.

| Customer step | Acceptance evidence |
|---|---|
| Discover and sign up (commercial path) | Marketing site explains the product; a fresh individual account verifies without manual database setup. |
| Subscribe | Checkout, entitlement issuance and billing portal work; subscription state is correctly reflected. |
| Install | Public documented CLI/plugin path installs the intended version; login and activation succeed. Test install-first route separately as well. |
| Connect Ostire | Detect the real repository, code host and stack; author project-owned model/scripts using the shipped skills. No privileged preconfiguration. |
| Open Forge dashboard | Use `forge launch` on loopback, or the configured `forge launch cloud` authority and private SSH tunnel; verify project identity and persistent worker state. The retired hosted dashboard is not required. |
| Understand project | Hydrate/review model and follow a real business flow through architecture, data, decisions and source. Missing knowledge is explicit. |
| Deliver real outcome | Define intent/acceptance, design, implement, independently test, repair a failure, deploy to a suitable non-production environment and verify that exact deployment. |
| Operate and recover | Inspect health/logs, resume an interrupted run without duplicate deployment, exercise controlled failure and recovery, and restore Forge runtime state from backup. |
| Exercise subscription lifecycle | Check renewal/cancellation/expiry and outage/grace behaviour in a controlled test subscription; project data remains readable/exportable and customer scripts remain runnable. |
| Sign off | Record versions, environment, run/deployment IDs, actual evidence, manual interventions and unresolved defects. Generality is confirmed by existing second-project regressions. |

## Decisions to settle during design, before implementation depends on them

| Decision | Proposed direction / constraint |
|---|---|
| Packaging and dashboard technology | Reuse the Python core where practical; choose UI/API framework after prototype and deployment constraints. Avoid a rewrite merely to match a website template. |
| Reference hosting and supported matrix | One documented self-hosted stack first; PostgreSQL/artifact storage proposal above. Explicit OS/Bash/agent/CLI support; GitHub and GitLab recipes validated in test projects. |
| Auth and licensing implementation | Reuse established components; compare build effort, pricing, offline support and data ownership. Common signed-lease contract regardless of vendor. |
| Commercial terms | Define paid feature boundaries, seats/installations/CI usage, trial, grace, cancellation and renewal. No automatic perpetual-use promise. Never hide subscription dependency. |
| Audit strength | Standard operational audit first; if stronger tamper evidence is sold, define threat model and independent storage requirements. |
| External distribution | Confirm agent plugin packaging/distribution rules before launch; retain a documented direct-install route. |

## Primary references checked for this plan

- [Stripe subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks): asynchronous subscription lifecycle and verified event handling.
- [Stripe customer portal](https://docs.stripe.com/customer-management): hosted billing management rather than custom payment-method handling.
- [GitHub self-hosted runners](https://docs.github.com/en/actions/concepts/runners/self-hosted-runners): customer-managed machines are explicitly configured runners.
- [GitLab CLI pipeline execution](https://docs.gitlab.com/cli/ci/run/): CLI-driven remote execution is a supported building block.
- [Keygen signed offline licensing](https://keygen.sh/docs/api/cryptography/): an existing implementation option for signed licence files; vendor selection remains open.

## Appendix — existing feature decisions

This internal inventory records design inputs from archived implementation. It is not public release history or evidence of an autonomous delivery system.

| Developed feature | Value | Forge decision |
|---|---|---|
| C1/C2 system, actor, dependency and container models | High: shared architectural structure | Retain; simplify authoring. |
| Business actions and ordered cross-container flows | High: connects intent to execution paths | Retain; make flows a primary dashboard view. |
| Entities, data shapes, persistence and lifecycle models | High: explains data ownership and movement | Retain; improve connected data views. |
| Security notes and structured architecture decisions | High: records constraints and rationale | Refine; expose affected elements and evidence, without claiming enforcement. |
| Code-owned C3 component, type, persistence and operation annotations | High if kept accurate | Refine; reduce duplication and flag potentially stale annotations. |
| Configurable source crawler and merged model | Essential: powers all views | Retain; add versioned snapshots and provenance. |
| Duplicate, required-field, reference, flow and knowledge validation | High: catches model defects | Refine; explicit CI gate and actionable findings. |
| Scoped `forge context` with plan/build/review modes and JSON/YAML/Markdown | Conditional: useful assembled context | Expose as `forge agent context`; optional targeted queries, not mandatory agent navigation. |
| Linked Markdown knowledge, plans and filtered `forge knowledge` lookup | High: repository-owned engineering memory | Retain linked documents in context/dashboard; omit standalone Forge knowledge command. |
| Local live `forge audit` dashboard and refresh | High: existing product foundation | Replace Forge audit command with launch; keep model/rendering capability. |
| Static HTML audit export | Useful: portable review/handoff | Retain; identify revision and generation time. |
| Deployment/environment entries and dashboard panels | Partial: currently declared metadata | Refine; distinguish declared configuration from observed deployments. |
| Test annotations, verification scaffolds and test-to-flow mapping | High foundation | Refine; stable test identities and explicit evidence requirements. |
| External JUnit/pytest, coverage, JaCoCo/Cobertura, Playwright and Go report adapters | Partial: ingestion exists, execution does not | Refine; fix adapter defects, test formats and bind evidence to revisions/deployments. |
| SQA results, coverage and report display | High foundation | Refine; stale/unknown states, failures and run history. |
| Business, schema, hydrate, review and security skills | Useful guidance; not autonomous enforcement | Retain/refine around the redesigned model and review loop. |
| Build, test and orchestrator skills | Useful guidance; not an execution backend | Refine to invoke real operations and interpret results. |
| `forge init`, project-local skills and agent discovery links | High: onboarding | Refine; existing-repository onboarding and prerequisite checks. |
| Managed skill updates, dry run and local-edit conflict handling | High: maintainability | Retain; versioned compatibility and migration guidance. |
| Package distribution, CI/release workflows and repository tests | Essential product infrastructure | Retain; add real integration and dashboard acceptance coverage. |
| Annotated example application and sample reports | Useful documentation, not E2E proof | Retain generic fixtures; validate all products on Ostire only at final new-customer acceptance. |
| Initialization animation | Negligible product value | Drop from the default onboarding experience. |


## Superseded repository subscription design (30 October 2026)

The earlier per-repository purchase, registration, invitation and repository-bound licence plan is retired. It is not a CLI implementation requirement. Historical implementation notes remain in `apps/marketing/docs/repository-subscriptions.md`; legacy backend routes are removed and billing has moved to account ownership without changing payment identities.

## Historical account subscription direction (2026-11-01)

Superseded by the organisation/seat model below.

Supersedes repository-bound subscription and CLI licensing requirements above. One account subscription covers unlimited local projects and repositories. The website handles identity and billing only; Git provider connection belongs in the CLI/agent integration. The backend now stores billing in `commercial.accounts`, keyed by Supabase user. Migration 005 preserves customer/subscription identities. Old organization/project/membership tables are inaccessible historical records; they are not runtime authorization or repository entitlements.

Pending CLI work:
- Implement browser/device login using the website’s existing Supabase identity and explicit installation approval, then signed account entitlements with renewal, cancellation and offline grace. `forge init` must not fetch a purchased-repository list or require a GitHub binding; projects remain local.
- Give each installation its own revocable session. Do not share account credentials with the agent skill; use the CLI session.
- Provide session listing and revocation. Define a generous simultaneous-active-installation policy before enforcing a limit; accommodate laptops, CI and agents. Repository count and seat billing are not enforcement inputs.
- Detect sustained abnormal concurrency and token replay; apply proportionate throttling or reauthentication before suspension. Do not use IP addresses as identity or hard-block ordinary travel/VPN changes.
- Add tests for expiry, revocation, concurrent renewal, offline grace and automation. These protections are planned, not currently implemented.
- [x] Retire repository registration/invitation, organization and project APIs; migrate account billing with preservation of customer/subscription identities and deny runtime access to historical tables.


## Organisation and project identity direction (2026-11-03)

The marketing website/API is the source of truth for human identity, organisation memberships, project access and billing. Supabase remains the identity provider and private database. Personal workspaces have one seat; teams use the same individual monthly/annual unit price with a seat quantity. Projects are unlimited and have backend UUIDs independent of repositories. Project guests count once per organisation. Pending invitations are free; owners explicitly purchase capacity before acceptance and reduce unused capacity when desired.

The CLI uses website-approved renewable/revocable credentials. `.forge/settings.json` commits the backend project UUID and local model descriptor without secrets. Retry keys and transactional uniqueness prevent duplicate registrations; existing bindings are verified rather than silently replaced. The implementation and migration contracts are in [commercial architecture](../apps/marketing/docs/architecture.md).

Source implementation and isolated integration tests are not production deployment evidence. Existing repository-bound tables remain inaccessible history; the new workspace model is additive and preserves Stripe references. No live migration or purchase is implied by this plan.

### Project-work implementation — 2026-11-11

The repository now implements the first P8/D3 work-management slice: one Project
management page, validated model-linked tickets, explicit existing-agent handoffs,
a foreground outbound local connector, GitHub PR/check reads, and acceptance evidence
separated into unit/deployed-E2E layers. The hosted reader keeps one current branch
model and updates changed relevant blobs/annotations transactionally. See
[project work](project-work.md) for commands, persistence and recovery boundaries.

This does not mark the whole commercial/product checklist complete. Live GitHub App
permissions and existing-provider CLI authentication need deployment-specific smoke
verification. Customer application E2E journeys require their actual isolated
infrastructure; absent infrastructure is reported as unverified. GitHub owns review,
merge and deployment; Forge does not add a generic remote executor or production gate.
