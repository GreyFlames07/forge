---
name: forge-devops
description: "Configure Forge operation scripts and execution environments, integrate provider CLIs and CI, deploy authorised revisions, and diagnose or recover operational failures."
---

# forge-devops

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Combine deployment and operations. Keep provider-specific integration in customer-owned scripts/recipes and generic execution in the CLI. Read [script and lifecycle contract guidance](references/scripts.md) and [CLI reference](../forge/references/cli.md) before wiring execution.

## Modes and interview

- **Configure:** inspect existing infrastructure, CI, credentials, scripts and runbooks; establish environments and native provider commands.
- **Deploy:** release a specified revision to an authorised target with health evidence and recovery limits.
- **Operate/recover:** observe runs and deployed state, diagnose failure, reconcile uncertain mutations and perform authorised recovery.

Resolve target account/project/region, isolation, access, budget, data durability and rollback expectations before consequential changes. Reuse established answers. Read-only discovery can proceed while decisions are pending.

## Workflow

1. Inspect native provider tools and project conventions. Verify access using safe provider checks; Forge login does not authenticate GitHub, a cloud account or a customer dashboard.
2. Author or adapt version-controlled `.forge/scripts/` wrappers around real native workflows. Declare environment, inputs, prerequisites and optional evidence mappings in `.forge/operations.yaml`. Avoid hidden defaults that select production.
3. Validate scripts and dry-run CLI resolution; use a disposable authorised environment to test success, failure, timeout/retry and cleanup behaviour. Use real reports and observed deployment IDs, never canned success JSON.
4. Before deployment, establish source revision, target, test evidence, secret references and required approval. A production filename or `--env` flag does not provide authorisation. If signed approval machinery is unavailable, report the blocker rather than disabling policy or inventing a signer.
5. Execute with the CLI; inspect/wait for terminal state and collect results. Validate user-visible health and persistence/recovery expectations where relevant. Submission acknowledgement is not completion.
6. For failure, preserve evidence, inspect external state and reconcile before retrying. Reuse request identity for identical local attempts; use provider status and recovery controls for external jobs. Cancellation is not rollback.
7. Perform a separately authorised recovery operation when warranted. Identify irreversible migration effects before rollout; code rollback may not restore data. Maintain environment/runbook/model records after infrastructure changes.

## Boundaries

Local Forge locks protect one checkout only; provider/environment concurrency must protect cross-host mutations. CI automation identities are separate from human sessions. Do not copy personal keychain tokens into CI. `forge launch` starts the local dashboard; a hosted dashboard is deferred.

## Operational references

For persistent incident-to-fix automation, inspect `forge maintenance --help` and
read the installed `forge_cli` package's `resources/contracts/execution/maintenance.md`
and adjacent schemas (locate with Python `importlib.resources.files("forge_cli")`).
In a Forge source checkout the canonical files are `contracts/execution/maintenance*`.
Configure `.forge/maintenance.yaml` and `.forge/checks.yaml` from actual native
operations; do not copy Forge's own Makefile or fabricate a production environment.
Unattended scripts and candidate checks receive only minimal environment variables
plus the configured names. Supply least-privilege dev credentials; this is not an
OS sandbox. Missing connected infrastructure E2E remains blocked.

- Active service failures: [incident response](references/incidents.md).
- Application/database upgrades: [migration rollout and recovery](references/data-migrations.md).
- Load/capacity work: [performance infrastructure and stop conditions](../forge-test/references/performance.md).
- Packaging, upgrades and releases: [release readiness](../forge-review/references/release-readiness.md).

Choose the relevant procedure and preserve its evidence through the CLI run lifecycle. A release, load test or recovery action still uses the existing target and authorisation boundaries.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Applied correctness requirements

Use [operational correctness](references/recovery-readiness.md) for backups/restores, DNS, artifact exposure and payment verification. Explicitly preserve **idempotency** across operational retries and reconcile unknown remote outcomes before redispatch.
