---
id: deployment_tracking
name: Local deployment tracking
kind: runbook
relates_to:
- component:dashboard_deployments_view
- component:cli_dashboard
---
# Local Forge deployment tracking

The declared local environment covers the dashboard viewer/model service (4174)
and commercial website/API (4173/4175). These declarations describe configuration,
not proof of a running process. The GitHub authorization handler is declared locally through its existing Vite
adapter, with separate App configuration required. Model tools, the CLI and repository
tools are on-demand local targets. The publisher has an intended CI target describing
the shipped workflow template; this does not assert a running Forge repository job. No production host or domain is configured.

## Observe existing services

From the repository root:

    forge run observe --local

The dashboard checks both the viewer and /forge-model.json; the commercial
target checks the website and API /readyz. HTTP 200 is readiness evidence at
the recorded time, not ongoing monitoring. Failure is recorded and exits nonzero.
Observing an existing endpoint never assigns it the checkout revision.

## Start a tracked local target

    forge deploy --local --input target=dashboard
    forge deploy --local --input target=commercial

Install dependencies first. Commercial configuration still follows
deploy/marketing/README.md; this adapter never reads or writes credentials,
migrates the database, provisions cloud resources or starts Stripe forwarding.
The startup scripts use existing local configuration. Stop any existing target
before deploying; occupied ports are rejected rather than taking over a process.

Successful deployments run in the background. Readiness must pass within 45 seconds.
The private record contains the process-group leader PID; logs remain beside it.
To stop a launched target, inspect that process and its command first, then stop
its process group. This adapter does not provide automatic restart or supervision
after initial readiness. An interrupted startup stops its owned process group.
Use observations to record subsequent readiness; old results are explicitly dated.

With the Forge CLI package installed in the selected Python environment, invoke the scripts directly with:

    bash .forge/scripts/deploy/local.sh --target dashboard
    bash .forge/scripts/observe/local.sh

The CLI additionally supplies identity-bound run history and artifact checksums.

## Evidence and dashboard

Runtime records use contracts/execution/deployment-record.schema.json and live in
ignored .forge/local/deployments/. Writes are atomic and target launches are
serialized. The local dashboard exporter reads up to 100 recent records with a
32 KiB per-record limit. It rejects invalid or linked files and never exports logs,
process IDs or free-form messages. Runtime evidence is separate from the authored
Forge model. Hosted GitHub snapshots do not automatically access local records.

Refresh the model to load new evidence. The page distinguishes configuration,
latest observation/attempt and last successful tracked deployment. A dirty source
revision is labelled dirty; it is not an immutable artifact identity. Readiness
does not prove the running revision. Rejected evidence is visible as a load notice.

## Verified scope

Developer tests start a disposable HTTP service, check readiness, reject occupied
ports without stopping existing services, exercise failed startups and reject
unsafe evidence. Real local observation was exercised through the Forge CLI.
Public hosting, production rollout and provider deployment adapters remain
unconfigured until their concrete targets are chosen.

## Environment graph

The authored deployment entries in .forge/containers.yaml are the source of truth
for intended environment membership. The single graph retains these targets without
runtime records in a compact alphabetical grid within the system boundary. External
dependencies referenced by model flows sit outside that boundary with globe icons
and dashed borders; internal containers use the same kind-specific icons as Architecture. It does not draw flow arrows: authored transitions are
not evidence of observed service traffic. The dropdown inside the graph pane selects one environment at a time, defaulting to local when
provided by the model, otherwise the first declared environment. Status colours
have text labels and refer to the latest recorded check or deployment attempt, not
continuous monitoring. Cards retain the latest matching observation across saved records
and show its age and freshness separately; stale results do not establish current health. The graph and persistent details sidebar share the same workspace layout as the
other model pages. Selecting a node updates the sidebar; narrow screens stack it
below the graph.

## Model-declared HTTP monitoring

Container deployment entries may declare `monitoring.checks` with `id`, `kind: http`,
root-relative `path` and `stale_after_seconds`. The deployment endpoint is an HTTP(S)
origin without credentials, query or fragment. Declare only known routes. No checks
run during model extraction or dashboard reads, and no schedule is installed.

Run all declared checks for one environment explicitly:

    forge run observe --local

Or invoke the repository adapter directly:

    bash .forge/scripts/observe/local.sh

Install the Forge CLI package first; in this source checkout use `make cli-install`.
Direct shell invocation requires `FORGE_PYTHON` to name that environment’s Python
when it is not the default `python3`.
This adapter accepts up to 20 checks per invocation. It validates all configuration
before making requests, disables redirects/proxies, uses a two-second timeout and
accepts HTTP 200. Results include stable check IDs, observation/expiry timestamps
and duration; no response bodies or credentials are captured. The dashboard matches
configured check IDs and exact URLs and treats expired observations as unknown/stale.
Refresh the model to load observations. The project observer always uses declared
model checks; dashboard/commercial launch targets are repository maintenance tooling.

Checks run with the caller's network access; review configuration before executing
it. Do not run untrusted pull-request monitoring declarations with privileged runner
network access. Hosted scheduling, provider adapters and external report ingestion
are not configured by this addition.

### Enforced readiness

The local tracked deployment launcher now runs the model-declared checks for every
container in its target before reporting success; missing checks or failed response
assertions fail the deployment. Startup retries are bounded by the existing deadline.
API readiness asserts JSON `status: ready`. The website and large model-snapshot
endpoint checks assert HTTP availability only; they are not small readiness responses. Observations bind all
check settings to their container/environment/URL via a configuration fingerprint.
Readiness from before a configuration change is not accepted. The local evidence
reader verifies fingerprints, and response bodies remain private and discarded.

### This repository's real provider checks

Commercial API declares three required checks: `/readyz` checks the configured
PostgreSQL account schema and signing configuration; `/readyz/supabase` reads the
configured Supabase project's Auth settings with the application key; `/readyz/stripe`
reads the configured monthly/annual prices and verifies active recurring per-seat
prices in the correct billing mode with matching currencies. These are read-only;
no user, charge, checkout, subscription or webhook event is created.

Provider credentials stay in server configuration. Public probe responses contain
only `status: ready` or `status: not_ready`. Provider calls have 1.2-second deadlines,
no retries, and a 15-second shared cache to bound traffic; the model observer has a
two-second HTTP timeout. All three checks must pass for the commercial container
aggregate to be healthy. Provider endpoints are checked from the API's network,
not the viewer browser. This verifies connectivity/configuration, not end-to-end
login, checkout, webhook delivery or billing-worker progress. The existing preflight
command reuses the same provider assertions.

### Dashboard controls and hosted operation

Both the development dashboard and the packaged local dashboard discover `/api/forge/observe` and offers **Check
now** for environments with declared checks. This explicitly runs `.forge/scripts/observe/local.sh`
for the server-configured repository, using the installed CLI observer, then reloads evidence even when checks fail.
The endpoint only accepts loopback Host values, exact same-origin POSTs with a custom
intent header, a bounded environment-only JSON body, and one execution at a time.
There is no request-controlled command or repository path. Static/hosted builds do
not register this endpoint, and GitHub-backed views do not discover local execution.

Individual check results show relative age and response time; a local one-second
clock updates expiry without making network requests or moving the graph layout.
**Refresh model** only reloads saved evidence. It does not execute checks.

For a cloud-hosted viewer, run observations in customer-owned infrastructure after
deployment and on a schedule. Publish sanitized runtime evidence through a trusted,
validated publication pipeline, then let the viewer refresh those observations.
GitHub Actions is suitable for periodic reporting; a private runner or existing
monitoring service is needed for private endpoints or continuous monitoring. Cards retain the latest matching observation across saved records
and show its age and freshness separately; stale results do not establish current health. Keep
credentials there, never in the browser or published snapshot. Automatic cloud
scheduling and evidence publication are not provisioned by the local UI controls.
A future cloud Check now action should explicitly dispatch a configured customer
workflow through authenticated authorization; the read-only viewer should not be
given broad repository write permissions solely to run monitoring.

## Customer-project portability

The canonical observer and evidence reader ship in the CLI package. The model
schema comes from the installed model package and execution contracts are bundled
at build time. Initialization installs the canonical observation shell template
under the customer's `.forge/scripts/`, preserving existing scripts. The
development server and packaged local server share the snapshot exporter and
observation implementation; they never invoke Forge's repository deployment script
to check customer projects.

`scripts/track_deployments.py` and `.forge/scripts/deploy/local.sh` remain
Forge-repository-specific launch tooling for the dashboard/commercial applications.
They are not installed into customer projects. A customer supplies its own deploy
scripts. Cloud scheduling and runtime evidence publication remain separate,
unprovisioned capabilities; the static GitHub viewer never runs checks.

## Explicit observation scripts

Check now and `forge run observe --local` select the same configured script through
the generic local runner. Environment names are resolved through operations.yaml;
missing or ambiguous bindings fail. The fixed result shape, expiring observations
and failed-check evidence remain. No scheduler runs in the dashboard server; old
monitoring schedule settings are inert and may be removed.
