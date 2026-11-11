---
name: forge-setup
description: "Set up or attach a Forge project, configure agent skills and external prerequisites, and establish project-owned scripts for the CLI without overwriting existing work."
---

# forge-setup

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Make a new or existing project usable with Forge. Read [CLI usage](../forge/references/cli.md) and [script authoring](../forge-devops/references/scripts.md) when wiring operations. Project-owned means files in the customer's repository, reviewable and runnable with their tooling, not provider logic embedded in Forge.

## Discovery and interview

Inspect Git status, `.forge/`, legacy `forge/`, agent discovery folders, package scripts, CI and existing deployment configuration. Establish account website, workspace/project, desired agents and execution targets from evidence. Ask only missing ownership, provider, spending or deployment choices; do not ask users for secrets in chat.

## Workflow

1. Check installed versions and `forge init --dry-run`. If competing/legacy roots exist, use model-maintain migration mode before initialisation. Preserve unrelated work.
2. Use website-assisted `forge login`; the user approves their own terminal request. Select the intended workspace. Link with `--project-id` or register with `--org`/`--name`; reuse `.forge/settings.json` and let the backend verify access. Do not generate a replacement backend UUID or erase a binding to bypass an error. Use `--offline` only for deliberately unregistered work.
3. Initialise missing resources and selected Codex/Claude skill discovery paths. Inspect managed-skill conflicts rather than overwriting custom edits. Activation and paid-seat availability are separate from login; inspect licence status and activate the selected organisation when required.
4. Configure provider access through existing official CLIs/credential systems. Read-only checks first; explain missing prerequisites. A Git remote is not evidence of authenticated provider access. Do not silently create cloud resources, buy seats or grant new permissions.
5. For hosted viewing, use `forge launch --remote <dashboard-url>` with a GitHub origin and source branch. Sign in through the dashboard for private repositories; no publishing workflow is needed.
6. Reuse native scripts and test frameworks. Wire `.forge/scripts/test/<selector>.sh`, `deploy/<selector>.sh`, custom `<operation>/<selector>.sh` or `<name>.sh`. Test owns test design; devops owns infrastructure and deployment behaviour. Setup wires contracts, not fabricated passing example results.
7. Run doctor, inspect operation lists, dry-run representative invocations and run an authorised safe smoke operation. Show exact unresolved checks and next command. An existing unmodelled codebase goes to hydrate; a new system design goes to architect.

## Guardrails

Commit the nonsecret project binding and authored configuration, not `.forge/local/`, tokens or run logs. Choose the target environment explicitly; scripts run locally and may invoke native provider tooling. `forge launch --remote` opens an existing dashboard; provisioning a dashboard is devops work. Never imply successful login means all integrations or subscription gates are ready.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.
