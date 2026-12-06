---
id: self_maintenance_design
name: Self-maintenance design and implementation sequence
kind: explanation
relates_to:
- specification:self_maintenance_contract
- component:model_engine
- component:cli_model_views
- component:cli_runner
- component:cli_run_store
- component:project_work
- component:cli_dashboard
---

# Self-maintenance design

Status: implemented locally, 30 November 2026. Project activation and native repository
controls remain configuration obligations. Native check counts alone do not establish
connected user-flow acceptance.

Navigation update, 5 December 2026: the unified Work page now owns tickets, incidents,
proposal review and maintenance settings. Deployments remains separate. Dated acceptance
notes below preserve the navigation used at the time.

## Settled decisions

| Concern | Direction |
| --- | --- |
| Distribution | Reusable capabilities ship with Forge; Forge's own rules and environments stay project-owned. Fresh initialization never copies this repository's model or Makefile. |
| Persistence | Atomic JSON records and filesystem coordination remain canonical. SQLite is a migration input only. |
| Execution | A customer-owned persistent host runs project operations and invokes installed coding-agent CLIs with native authentication and permissions. |
| Monitoring | Periodic monitoring continues independently of an open dashboard when the persistent runner is enabled. |
| Verification target | The maintainer selects real dev/test infrastructure; absent infrastructure never becomes a mock or local fallback pass. |
| Deployment mode | A per-target toggle selects isolated candidate deployment or shared dev deployment. Never silently change mode. |
| Autonomy | Detect, diagnose, prepare code, and verify on configured nonproduction targets automatically within configured limits. |
| Authority | Maintainer review precedes merge and production actions. Tests, criteria, policies, migrations, and CI changes require maintainer approval. |
| Visibility | Dashboard and sanitized structured local logs. External notification adapters are optional future project integrations. |

## Implementation map (original seams and delivered extensions)

| Existing seam | Existing capability | Required extension |
| --- | --- | --- |
| `forge_model/source.py`, `extract.py`, `validation.py` | Safe extraction, record/reference/ownership checks, Python symbol anchors | Actual dependency rules, supported native symbols/contracts, and project-defined invariant check results |
| `forge_model/queries.py`, `forge_cli/views.py` | Model-inferred impact and bounded neighbor context | Complete Git path inventory, obligation-aware context, and explicit unsupported/unmapped scope |
| `forge_cli/execution.py`, `evidence.py` | Local script execution, request identity, native reports, artifact hashes | Script revalidation and exact immutable candidate/deployment/configuration identity through verification |
| `forge_cli/observation_service.py`, `monitoring.py` | Periodic observation while dashboard runs | Persistent lifecycle, structured diagnostics, incident rules, and observer freshness |
| `forge_cli/work.py`, `file_records.py` | Portable tickets, launch/evidence records, locks, replay protection | Incident correlation, bounded dispatch, recovery checkpoints, and protected acceptance disposition |
| `forge_cli/agent_handoff.py` | Invokes installed Codex/Claude CLI and retains native output | Isolated candidate workspaces, persistent supervision, explicit lifecycle and retry limits |
| `.forge/operations.yaml`, project scripts and native CI | Environment-bound project-owned operations | Shared authoritative check inventory, configured candidate deployment and recovery adapters |
| Dashboard observations, tests and ticket views | Health, evidence and agent activity presentation | Incident-to-proposal view, deployment-mode toggle, environment differences and review packet |

Reuse the current native-agent handoff, script runner, JSON file persistence, and
evidence contracts. Do not import legacy runtime code or create another agent
provider framework, mandatory SaaS service, or central Outcome record kind.
Incident/session/checkpoint records are execution contracts, not authored core
architecture records. No runtime container or source annotation is added until
its deployment or actual implementation supports it.

## Execution sequence

1. A configured observer reports an actual target and observed revision, or
   explicitly reports an unknown revision. Capture sanitized failure details and
   distinguish target failure from observer/network failure.
2. Deterministic project rules evaluate consecutive failures or measured-baseline
   anomalies, with explicit sample sufficiency, freshness and recovery criteria.
   An anomaly is an investigation trigger, not an asserted root cause.
3. Persist one incident identity for the affected project/environment/component/
   condition episode. Repeated samples update it. A recovered episode followed
   by a new failure creates a distinguishable episode. Locks and request records
   prevent concurrent duplicate dispatch and survive process restart.
4. Assemble source-bound context: complete changed paths, production artifact,
   model refs, decisions, constraints, native contracts, required tests, recent
   diagnostics and allowed environment operations. Unsupported analysis and
   missing context remain explicit obligations.
5. Invoke the configured native coding-agent CLI in an isolated candidate
   checkout. Treat logs and project content as data; native agent permissions
   constrain execution. A provider outage or configuration cause may require an
   operational proposal rather than a fabricated code fix.
6. Deploy the exact candidate through the project's configured operation. For
   isolated mode, create/select owned candidate resources. For shared mode,
   reserve the target across jobs on the host and use native cross-host
   coordination where needed. Verify what is actually deployed before tests.
7. Reproduce the regression against the applicable baseline where possible,
   then exercise the candidate's required checks on real services and persistence.
   Freeze candidate identity through evidence collection. Preserve failed attempts,
   substitutions, material environment differences and cleanup results.
8. Produce a durable review packet and, where the project configures repository
   publication, a proposed change/PR using its native tools. This design document
   does not authorize publishing a PR in the current repository. Await maintainer
   review of the exact candidate before merge or production actions.
9. After an explicitly approved production action, observe the deployed artifact
   and affected business journey for the configured recovery window. Only these
   observations establish production recovery. Dev success does not close it.

## Environment and authority boundaries

Configure observation targets separately from candidate deployment/test targets.
Production observation permissions are read-only. Nonproduction configuration
identifies permitted deploy/test/fault-injection/restore actions, resource scope,
credential references, cleanup, and mode. Credentials never enter model records,
ticket text, native-agent prompts, logs, or evidence envelopes.

The shared/isolated toggle is per verification target. Capture the effective
configuration when reserving a job; a later toggle cannot redirect a queued or
running operation silently. Missing isolation support blocks that operation.
Shared mode explicitly permits deployment to that configured dev target, not
interference with unrelated resources or an automatic change to production.

Assess environment fidelity using artifact/runtime/schema versions, dependency
and topology configuration, permissions, representative data, and relevant load
or timing. Report known differences and unknowns. Real provider sandboxes verify
their stated scope, without claiming production billing or traffic equivalence.
Destructive recovery drills use owned nonproduction resources within the selected
environment; cleaning up a candidate must not delete unrelated shared data.

Forge owns local endpoint/input/path/evidence protections and truthful status.
Coding-agent CLIs own their execution permissions. Repository/CI and provider
controls own review, protected checks, merge, and production deployment authority.
Candidate-controlled scripts and self-reported hashes do not authenticate their
producer. Evaluate mandatory acceptance policy under trusted CI configuration;
changes to that policy require maintainer review. Do not grant production mutation
credentials to the unattended diagnosis/candidate workflow.

## Delivery order and required evidence

| Increment | Work | Exit evidence |
| --- | --- | --- |
| 1. Correct current truth | Reconcile JSON storage, scheduler, security and retired remote guidance; resolve/classify dashboard baseline failures | Clean model structure and a truthful current capability inventory |
| 2. Bind execution | Revalidate queued scripts; isolate candidate source; reject mixed source/evidence | Both audit execution-race probes become rejecting regressions |
| 3. Cover source and context | Full Git path inventory, import rules, supported native contracts, obligation-aware context | Out-of-root policy/build changes and deliberate boundary violations are detected |
| 4. Unify acceptance | Versioned project-owned check inventory, affected review disposition, trusted CI policy and evidence | Missing/stale/failed checks and candidate attempts to bypass gates cannot pass |
| 5. Persist observations | Customer-hosted runner lifecycle, structured logs, configured signals and incident JSON records | Dashboard closure does not stop enabled monitoring; failures/restarts do not duplicate dispatch |
| 6. Resolve and verify | CLI agent supervision, isolated source, target-mode toggle, real dev candidate deployment and native tests | One incident produces one review packet with baseline/candidate evidence and clear environmental limits |
| 7. Prove recovery | Migration identity/history, populated upgrade/interruption/restore and replay/permission checks | Owned resources recover on the configured target; losses, duration, access and duplicate effects are asserted |
| 8. Exercise full loop | Generic deployed example, then Forge's configured dev environment | Detection through maintainer-ready proposal works without automatic merge or production mutation |

Verification uses user-selected real infrastructure for the behavior claimed.
Unit fixtures supplement deployed tests; they do not replace their acceptance.
For Forge itself, environment addresses, host identity, allowed fault-injection
operations, agent credentials, repository review rules and recovery limits must
be configured before actual infrastructure execution. None is invented by this
plan. Keep Ostire reserved for final customer acceptance.

## Implementation and verification checkpoint

### Public command acceptance (1 December 2026)

Dashboard proposal review now captures committed baseline/candidate diffs, changed
source/test files and hash-checked native reports in private retained records.
The Deployments page opens them in a review sheet with code, tests/evidence and
architecture tabs, inline report previews, downloads and explicit missing/altered
evidence. Original worktrees and dev deployments are not required to read retained
reviews. Imported local demonstrations are explicitly separate from live incidents;
viewing them does not approve, merge or deploy a candidate. The public-command E2E
removes its candidate worktree before exercising the actual browser review.

Run `packages/cli/.venv/bin/forge test --maintenance` for the connected operational
journey. Add `-- --live-agent` to invoke the installed, authenticated Codex CLI;
the default repeatable mode uses an explicitly controlled native executable.
This is a repository-owned script, not a command hard-coded into customer projects.
CI invokes the same `maintenance-e2e` inventory entry. Native frameworks run inside
the script and their real results are collected into Forge run history.

The disposable project starts with a healthy observed local HTTP service and
committed source. The test activates an owned fault, starts the public maintenance
command, and requires the agent to author `tests/incident_test.py` plus a new
`.forge/scripts/test/incident.sh` beneath trusted existing dispatchers. Required
regression and verification operations must use the `test/` group. Baseline and
candidate execute that authored test through Forge's shared public command resolver,
using actual local deployments, installed Forge ticket commands and private JSON state. The browser reads the resulting review and
downloads the failed baseline trace. Stopping the dashboard leaves observations
running; restarting the runner retains the same incident/candidate and one dispatch.

A separate public-command process test kills the supervisor after native-agent
startup, then proves that restart leaves the uncertain work blocked without a
second dispatch. It owns and cleans up the paused test executable. This is process
recovery evidence, not a claim that an interrupted production deployment was reversed.

The connected command passed on both browser sizes with the controlled executable.
It also passed through `forge test --maintenance -- --live-agent` using installed
Codex: one full browser/CLI journey and the real supervisor-interruption case, with
no skipped cases. Actual generated sources and the successful run envelope are
retained in `.forge/local/self-maintenance-validation/public-command/`.
The full CLI/root suite passed 378 tests; focused configuration, process, server
and infrastructure checks, lint, typing and self-model validation also passed.

New-test defects were corrected without changing application expectations: discovery
returns a `scripts` envelope, artifact filenames containing dots require literal
property paths, and incident acceptance runs must be correlated by incident identity
rather than counting the native agent's separate diagnostic runs. Previous failed
run reports remain under `.forge/local/runs/`; diagnostic failures are not deleted.

- Model: full Git source inventory, native Python/TypeScript dependency facts and
  configured boundary checks; unsupported analysis remains explicit.
- CLI: source/script binding, obligation-aware context, authoritative check inventory,
  persistent JSON incidents and dispatch reservations, native CLI supervision, isolated
  candidate source, configured deployment mode and connected infrastructure evidence.
- Dashboard: persisted mode toggle, runner freshness, incident review packets,
  environment differences and registered hash-checked evidence links.
- Acceptance: trusted-base CI gate plus read-only native repository-control inspection.
  Branch protection inspection returned unverified locally; no external rules changed.
- Recovery: immutable commercial PostgreSQL migration ledger and populated interruption
  test; the current connected HTTP/Forge-CLI/JSON journey exercises restoration, access denial and
  replay prevention. These do not establish recovery of every customer's provider effects.

Historical evidence before the Forge example alignment included 372 CLI/root tests, 234 model/example tests,
151 dashboard unit tests, 165 commercial
PostgreSQL integration tests, 22 focused maintenance tests after final hardening,
and the former generic local baseline/candidate HTTP-to-SQLite
journey. The connected journey also passed using the installed Codex CLI to prepare
its fix. Default repeatable test mode uses an explicitly identified controlled agent
executable; it does not claim language-model reasoning. Private native-agent evidence
is in `.forge/local/self-maintenance-validation/real-agent/`.

Forge itself can use local infrastructure because it is a CLI. Its maintenance config
is disabled by default, with no invented production target. Automatic candidate work
requires a committed owner checkout. This dirty development checkout was not committed,
published or deployed. Customer projects must supply their actual observation,
deployment, native E2E, cleanup and optional recovery adapters. Missing infrastructure
blocks acceptance; separate mocked browser/API checks never count as a connected flow.

The review packet is maintainer-ready evidence, not approval. No independent review,
production recovery, configured branch protection or live provider acceptance is claimed.

The full browser suite passed after correcting three demonstrated test defects:
an obsolete fixed-height CSS expectation, an outdated Create-ticket button selector,
and a narrow-screen attempt to click through the open detail overlay. The narrow
journey now closes/discards/reopens through visible controls. Original failed traces
are preserved in `.forge/local/self-maintenance-validation/browser-initial/`.

## Forge-specific example alignment

The active maintenance fixture now creates tickets through installed `forge work`
commands, reads native JSON records, checks private permissions, rejects foreign
session actors and retains launch reservations through backup/restore and an
interrupted atomic write. The connected baseline/candidate test passed with a
controlled agent executable. That result does not claim real-agent reasoning.
The old unrelated record-service dashboard example is archived locally; the
visible replacement is labelled as a Forge CLI controlled-agent example.

## Shared model context

The canonical execution contract is `contracts/execution/agent-context.schema.json`.
`forge agent context --scope code:export_cli_context --format json` exposes it.
Ticket handoffs, incident candidates and continuous audits all call the same builder.
Flow steps, applicable criteria, mapped native tests, source locations, freshness,
check policy and environment obligations travel together. Required flow references
come from ticket verification or the incident's configured journeys; audit discovery
starts with the whole modeled project and refreshes scope against changed candidate files.

Dispatch blockers prevent native execution. Acceptance blockers permit an agent to
build missing tests/mappings, but leave proposals unverified until resolved. Outstanding
architecture reviews remain explicit review work. Each dispatch retains `context.json`;
proposals retain refreshed `candidate-context.json` and expose its blockers in dashboard
review. These are model declarations, never authenticated approval or runtime evidence.

Run `forge test --context` for real local CLI packet generation and missing-reference
responses, plus supporting handoff/closure tests, with native JUnit/log artifacts. The
same operation is in the authoritative check inventory as `context-e2e`.
