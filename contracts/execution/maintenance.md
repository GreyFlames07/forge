# Project-owned maintenance

## Dashboard proposal review

The Deployments → Maintenance workspace retains read-only proposal reviews: exact committed diffs,
bounded changed-file previews and hash-checked native reports. **Review proposal**
opens Changes, Tests & evidence and Architecture tabs. Reports can be read inline
or downloaded. Code/report text is displayed as text, never executed by the browser.
Oversized, unavailable or altered evidence is explicit; previews are not a substitute
for inspecting omitted changes. Native repository/provider controls own approval.

Review records follow `maintenance-review.schema.json` under ignored private local
storage and survive original deployment/worktree cleanup. `forge maintenance
import-review <source-project> --incident INC-...` can retain an existing local
proposal without running its code or changing its approval state. Imported examples
are labelled separately from this project's operational incidents.

The optional `.forge/maintenance.yaml` follows `maintenance.schema.json`.
Absence means disabled. The customer supplies the execution host, native coding
CLI login/permissions, observation and verification environments, operation scripts,
native check inventory and repository/provider approval controls. Forge's own
local CLI is verified locally; web applications use their chosen real dev targets.

## Minimal shape

```yaml
version: 1
enabled: true
agent: codex
interval_seconds: 60
agent_timeout_seconds: 1800
targets:
  forge_cli:
    observe: observe/local
    environment: local-observed
    component: container:app
    verification: dev
    consecutive_failures: 3
    recovery_samples: 2
    stale_after_seconds: 300
    signal_limits:
      backlog_age_seconds: 120
verification:
  dev:
    environment: dev
    mode: isolated
    differences: []
    checks: [native]
    operations:
      deploy: deploy/dev
      regression: test/regression
      verify: test/dev
      recovery: test/recovery
      cleanup: cleanup/dev
    journeys:
    - id: save
      flow: flow:create_forge_ticket
      steps: [request, persist]
      services: [app]
      readbacks: [saved_forge_ticket]
```

This illustrates the isolated Forge CLI ticket-verification host in
`packages/cli/tests/fixtures/maintenance/`. It uses real installed Forge commands
and private JSON state. The HTTP host is owned fault-injection infrastructure,
not Forge’s product API. Observed and verification instances are separate local
processes. Web applications configure their own real dev and production targets.
Every referenced operation must bind the same environment in `operations.yaml`.
Regression and full verification must reference `test/<selector>` operations,
the same scripts exposed by `forge test --<selector>`. The supervisor uses the
shared command resolution/execution implementation; it does not require a second
shell CLI process for each stage. External acceptance enters through the actual
public CLI. New native journeys may add test wrappers beneath a trusted existing
dispatcher; configured dispatchers and deployment scripts cannot be changed by
an unattended candidate.
Observed and automatic verification targets must be separate; production cannot
be an automatic verification target. Scripts are trusted project code, not a
sandbox. The execution host must restrict filesystem/credential/provider access.
Only explicitly named environment variables are forwarded to maintenance scripts
and unattended candidate checks, alongside the minimal process environment;
the native agent receives a minimal native-login environment without ambient
provider tokens. Names are references, never secret values in config/evidence.

## Persistent host and target mode

Run `forge maintenance run` through the customer's service manager, or use
`--once` from existing scheduling infrastructure. It does not depend on an open
dashboard. One runner owns the checkout's maintenance lock. JSON heartbeat loss
becomes unknown, not healthy; a native service manager owns process restart.

The Deployments page and `maintenance mode TARGET shared|isolated` update mode
using the digest from `maintenance status`. Isolated mode requires the project
deploy adapter to provision/select a candidate-owned target. Shared mode permits
the configured dev target and serializes its baseline/candidate lifecycle on the
host. Project scripts must coordinate shared targets across hosts where needed.
Missing isolation never falls back to shared or production execution. A captured
configuration change blocks further operations for an existing candidate.

## Observations and episodes

Observation scripts emit the existing `result.json` plus `maintenance_observation`,
validated by `maintenance-sample.schema.json`: `healthy`, actual `environment`,
`component`, timezone-aware `observed_at`, observed `revision` (null if unknown),
and supported numeric `signals`. Signal names currently cover duration, backlog
age and reconciliation age. Unknown/missing required signals are not healthy.

An optional anomaly rule selects a signal, sample count and multiplicative
factor. Only sufficient recent healthy samples of the same observed revision
establish a median baseline. An anomaly triggers investigation, not a root-cause
claim. Consecutive failures create one incident episode; repeated observations
update it. Recovery observations end the episode without approving a fix.

Records and structured events live under `.forge/local/maintenance/`. Retain
private native logs and reports according to the project's storage policy. No
automatic retry of an uncertain deployment, restore or abandoned agent session
occurs. Inspect native state and the candidate before an operator restarts work.

## Native agent and candidate lifecycle

The observed commit must be available locally, and the owner checkout must be
committed. Forge creates baseline and candidate Git worktrees, invokes installed
Codex/Claude through its native CLI, and runs the trusted check inventory. A single
bounded correction is allowed for observed model metadata errors, preserving the
original failure. Failed behavioral checks do not trigger retries until green.
The supervisor commits a checked candidate branch, then verifies the actual
deployed revision. It never merges or automatically mutates production.

Adapters receive captured job identity in `FORGE_INPUT.maintenance`: incident,
stage, environment, shared/isolated mode, configuration digest and deployment ID.
Operation settings/scripts are trusted from the owner checkout; a changed adapter
requires maintainer reconciliation instead of unattended execution.

Deploy results must include actual `deployment.observed_revision` and
`deployment.mode`, as well as the existing deployment ID. Baseline regression must
fail an actual journey assertion, not merely fail startup. Candidate regression,
full verification and any configured recovery operation must pass native tests.
Both regression runs execute the candidate's test harness against their respective
deployment IDs, so a newly authored regression can reproduce the old deployed bug.
`maintenance.deployed_revision` identifies that target separately from the run's
source revision, which identifies the harness. Adapters must query the supplied
deployment, rather than implicitly testing their current checkout's service.
Configured cleanup applies to owned baseline/candidate resources; failed cleanup
keeps the proposal unverified. Review packets retain native run IDs and actual
candidate identity in `candidates/INC-.../review.json`.

## Connected infrastructure E2E gate

Each regression/verification/recovery result includes existing native reports and
artifacts plus `verification`, which must echo captured identity and add:

- `revision`: observed candidate revision.
- `dependencies_real: true`, `material_differences: false`, and disclosed `differences`.
- `services`: required service IDs with actual `target`, `mode: real|sandbox`,
  and the actual revision for owned (`real`) services.
- `journeys`: required IDs and model flow refs, executed native `test_ids`,
  exactly one primary connected native case in `test_ids` (supporting cases remain
  separate), completed `steps`, asserted durable `readbacks`, and integrity-checked trace/
  readback `artifacts` from the result envelope.

All required steps, services and readbacks must be exercised together. Split
mocked browser and separate API/Postgres tests cannot satisfy this gate. Empty,
skipped, failing, substituted or stale results remain incomplete. Provider sandbox
limits must be disclosed. The report contract validates identity, coverage claims
and artifact integrity; native tests and maintainer review assess semantic truth.
A producer can lie, so local reports are not authenticated independent attestations.

## Acceptance authority

`.forge/checks.yaml` is the project-native check inventory (`checks.schema.json`).
`forge check --base COMMIT` reads its trusted base version, enforces configured
import and review obligations, and records source-bound results. A successful
native command is not full user-flow evidence. Forge's own CI consumes the same
inventory through `scripts/run_product_check.py` without imposing those paths on
customers. Runtime constraints, behavioral tests and real deployment evidence
remain distinct checks.

Protected tests, criteria, schemas, migrations, policies, CI and skills require
maintainer review. `forge maintenance controls --pr NUMBER` reads actual native
GitHub controls/reviews; it never changes them and fails closed on unknown access.
Configure project maintainer logins in the trusted inventory. Code-owner review,
stale-review dismissal and required CI checks must be enabled in native repository
settings. Repository files alone cannot enforce those settings. The acceptance
workflow executes its base revision's gate; initial gate bootstrap needs explicit
maintainer review before activation. Do not bypass it with a candidate-owned gate.

After passing dev verification, proposals await maintainer review. An optional
configured `propose` operation may publish a branch/PR through native repository
tools. Without it the branch and review packet remain local. Production recovery
remains unverified until an explicitly approved production action and subsequent
business-journey observations establish it.

## Repository-owned audit controllers

An optional `controller: {operation: maintain/forge, environment: local-audit}`
binds one project-owned nonproduction operation through the same native script
resolver and source/evidence contract. It cannot coexist with ordinary targets or
verification profiles. The runner owns the persistent heartbeat and restart lock;
the project controller owns its explicit audit cadence, snapshot policy, limits
and review evidence. Script failures are retained and logged, never reported as
healthy processing or replayed incident fixes. Controller scripts remain trusted
project code, not a sandbox. Forge's own configuration and operational limits are
in `.forge/knowledge/continuous-forge-monitoring.md`.
