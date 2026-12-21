# Historical execution contracts — retired

The content below describes the archived factory. Current Forge does not bundle these schemas,
dispatch operations, ingest results or require runner variables. Use
[direct native script entrypoints](../../skills/forge/references/native-scripts.md).

---

# Execution contract 1.0.0

Canonical configuration and result schemas live here and are bundled into CLI wheels.
The CLI validates them before dispatch/result acceptance. Model schemas remain in
`packages/model/schemas`; the execution boundary references repository and source identity.

## Selection and configuration

`forge test --dev` -> `.forge/scripts/test/dev.sh`.
`forge deploy --staging` -> `.forge/scripts/deploy/staging.sh`.
`forge run check_authentication --dev` -> `.forge/scripts/check_authentication/dev.sh`.
`forge run cleanup` -> `.forge/scripts/cleanup.sh`.

Example `.forge/operations.yaml`:

```yaml
schema_version: 1.0.0
operations:
  check_authentication/dev:
    environment: dev
    requires: [python3]
  test/dev:
    environment: dev
    timeout: 5m
    required_criteria: [criterion:authentication]
    case_criteria:
      auth::test_valid_session: [criterion:authentication]
  deploy/staging:
    environment: staging
    require_healthy: true
    inputs:
      region:
        required: true
        enum: [east, west]
dashboard: {}
```

`description` and `allowed_environments` are optional settings.

## Inputs and result

Forge invokes `bash -- <script> <literal-arguments>` with the repository as cwd.
The selected script runs at its configured project path. Environment variables:

- `FORGE_INPUT`: JSON input file containing run `id`, `repository_id`, `operation`,
  `selector`, `script`, `inputs`, `environment`, `requested_ref`, `resolved_ref`,
  `source.actual_sha`, `source.working_tree_digest`, `target_deployment` and settings.
- `FORGE_OUTPUT_DIR`: private run directory for reports/artifacts.
- `FORGE_RESULT`: absolute path where the script writes its final `result.json`.
- `FORGE_RUN_ID` and `FORGE_ENVIRONMENT`: convenience values.

Secrets are supplied by customer credential systems or protected environment variables;
do not put them in structured inputs, CLI arguments, model fields or result files.

An ordinary script needs only its native command and exit status:

```bash
#!/usr/bin/env bash
set -euo pipefail
npm test
```

Optional structured evidence (required for the monitoring script contract):

```bash
#!/usr/bin/env bash
set -euo pipefail
# Perform and verify the operation here; only then write success.
python3 - <<'PY'
import json, os
from pathlib import Path
run = json.loads(Path(os.environ['FORGE_INPUT']).read_text())
result = {
    'schema_version': '1.0.0', 'run_id': run['id'],
    'repository_id': run['repository_id'], 'environment': run['environment'],
    'actual_sha': run['source']['actual_sha'],
    'working_tree_digest': run['source']['working_tree_digest'],
    'state': 'succeeded',
}
Path(os.environ['FORGE_RESULT']).write_text(json.dumps(result))
PY
```

External evidence producers must observe their checkout SHA, not copy a requested ref as evidence.
A mismatch fails acceptance. Local test scripts include the working-tree digest provided at
submission. Ordinary scripts and observations do not fingerprint all repository files. Artifacts are relative paths within the run directory, cannot traverse
symlinks, and receive SHA-256 integrity metadata on collection.

Tests add `reports: [{format: junit, path: report.xml}]` (also `pytest-json`, `playwright`,
`go-json`) or normalized `tests: [{id, status, criteria}]` plus native report artifacts.
Reports override script-supplied normalized cases when present. Required criteria are
mapped in operation settings. Duplicate IDs, empty/skipped-only evidence, failures,
wrong revision/deployment and missing artifacts cannot pass. Coverage files can be
included as artifacts; no percentage-based coverage gate is claimed.

Deployments add `deployment: {id: <observed-id>, url: <optional-url>, health: healthy}`.
Health is separate from process success and required only when configured. Unknown
health stays unknown. `--deployment` requires matching `target_deployment` in the result.

## External evidence import

Run `forge evidence import /path/to/evidence --operation test/dev` to import an
existing `result.json` with its native report/artifact files. No script is launched.
The envelope uses the same schema and identifies the producing repository, revision,
environment and run. Operation settings provide optional test/criteria mappings.
Forge validates identity, report contents and contained artifact paths, copies the
artifacts into private local history and records their hashes. A repeat of the same
run/evidence is idempotent; conflicting run IDs fail. Imported claims are not a
cryptographic attestation. Without a matching working-tree digest, results remain
historical rather than claiming current local verification.

## Local process boundary

There are no remote executors, provider lifecycle adapters, production approval
tokens or environment mutation locks in Forge. Scripts can invoke native provider
commands themselves. Provider permissions, deployment approval and remote job
recovery belong to those tools. Forge records its local process, not remote completion.
Ordinary scripts need no result envelope: zero exit is process success only.
An explicitly supplied result is validated; monitoring requires a structured result.
Existing execution history is retained. Removed options/configuration are rejected.

## Repository-local deployment observations

Forge's own local adapters additionally persist validated runtime records under
ignored .forge/local/deployments/, using deployment-record.schema.json. This is
separate from central container deployment declarations. The local viewer reads
a bounded, sanitized projection; hosted snapshots do not automatically read local
runtime history. Each readiness check identifies its container and observation
time. An observe action never establishes a deployed revision.

The configured adapters are .forge/scripts/deploy/local.sh and
.forge/scripts/observe/local.sh. Use target=dashboard or target=commercial as the
structured target input. Successful CLI runs also collect deployment.json as an
integrity-checked artifact. See .forge/knowledge/deployment-tracking.md for startup,
preconditions and evidence limitations.

Model-declared HTTP observations may additionally include `id` (the deployment's
monitoring check ID), `expires_at` (UTC freshness deadline), and `duration_ms`.
These are optional for backwards compatibility with existing local evidence.
Consumers match the environment, container, check ID and configured URL, require
all declared checks, and never show expired success as current health. The model's
current `stale_after_seconds` may shorten the recorded expiry. Authored monitoring
configuration never contains observed health or secrets.

Asserted observations also carry `configuration` (the exact check declaration),
`fingerprint` (SHA-256 of compact sorted-key JSON containing container, environment,
URL and configuration) and `observer: customer-runner`. The local evidence reader
verifies the fingerprint. The dashboard requires exact current configuration equality
and all declared checks, so older unbound results cannot verify a newly declared check.
The fingerprint binds configuration, not trust: record the evidence producer separately; an imported file does not authenticate its author.

## Uniform test outcomes

Use the existing `result.json` envelope for every implementation language. Its
run/repository/environment/revision and working-tree identity apply to every case.
Native reports (`junit`, `pytest-json`, `playwright`, `go-json`) are normalized by
the runner; other frameworks can emit `tests` directly alongside genuine report
artifacts. Never turn exit zero into fabricated passing cases.

Each collected case has `id` (stable native case identity), `status` (`passed`,
`failed`, `skipped`, `error`), `test_case` (explicit `test_case:<id>` or null),
`duration_ms` (nonnegative, or null when unavailable), `completed_at` (timezone-aware
ISO timestamp), and `criteria`. Optional `message` is bounded to 4,000 characters;
keep secrets out of all evidence. If native reports lack completion times, the
runner records collection time; it does not invent durations. Existing 1.0.0
scripts remain compatible: missing metadata is normalized when collected.

Map native IDs to authored cases in `.forge/operations.yaml`:

```yaml
operations:
  test/dev:
    environment: dev
    case_tests:
      auth::test_valid_session: test_case:valid_session
    case_criteria:
      auth::test_valid_session: [criterion:authentication]
```

A native result without an explicit case mapping remains unmapped. Multiple native
cases may map to one model case (for example parameterized tests); they retain
separate identities. Duplicate native IDs are rejected even on failed runs.
Errors and failed cases cannot produce successful test runs; skipped-only reports
cannot pass. Failed executions with valid result files retain their evidence even
when the process exits nonzero. A nonzero exit contradicting a successful result
is rejected. Missing execution evidence remains unknown.

## Dashboard observation

**Check now** resolves exactly one configured `observe/<selector>` (or `observe`)
operation for the selected environment and runs that script through the same generic
local runner. The script emits the result envelope and bounded observation records
above. Missing/ambiguous bindings fail. Observations serialize across local processes.
The local dashboard also schedules explicitly configured observation environments
at their configured interval while its server is running. Schedule settings live
in `.forge/settings.json`; monitoring declarations alone do not start execution.
A customer-owned persistent runner that continues after dashboard shutdown is an
agreed extension in `.forge/specifications/self_maintenance.md`, not an existing
capability of this scheduler.

`agent-context.schema.json` is the shared ticket, incident and continuous-audit handoff
contract. The CLI builds it from the merged live model. Dispatch blockers stop native
execution; acceptance blockers remain explicit work obligations. Candidate context is
recomputed before proposal review. Source identity, modeled tests and freshness never
substitute for real verification or authenticated maintainer approval.
