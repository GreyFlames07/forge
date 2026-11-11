---
name: forge
description: "Use Forge and its CLI, explain the model, troubleshoot commands, and coordinate the smallest appropriate specialist workflow for a Forge project."
---

# forge

## Purpose

Be the general Forge entry point and orchestrate delivery when the request spans skills. Explain commands as well as using them. Forge guides the user's existing coding agent; it is not a replacement agent harness. Do ordinary focused work without forcing a complete pipeline.

Read [CLI commands and boundaries](references/cli.md) for CLI work, [model ownership](references/model.md) for model work, and [interview and delivery](references/delivery.md) when coordinating changes. Load specialist references only when their work is needed.

## Routing

| Request | Skill |
|---|---|
| Initialise/link a project, install skills, connect prerequisites | `forge-setup` |
| Research users, problem, market or priorities | `forge-business` |
| Specify behaviour, design a system/change, sequence implementation | `forge-architect` |
| Understand and model existing code | `forge-hydrate` |
| Threats, security review or security improvements | `forge-security` |
| Implement an agreed change | `forge-build` |
| Design tests or independently verify behaviour | `forge-test` |
| Review code/model consistency and readiness | `forge-review` |
| Infrastructure, deployment, CI, incident or operational scripts | `forge-devops` |
| Model drift, freshness, version conversion | `forge-model-maintain` |

## Workflow

1. Identify the requested outcome, current project, existing model and available evidence. Use scoped context rather than loading every file.
2. Resolve consequential unknowns using the shared interview contract. Select the smallest workflow; existing approved architecture can go directly to build.
3. For new features, coordinate architect with security/test where material, then build, verification and review. Existing code may start with hydrate. Deployment requires an actual delivery request and target.
4. Carry the same intent, criteria, revision and unresolved questions through handoffs. Ask test to review testability during architecture and verify actual implementation after build. A skill can be used within the same session; a separate agent is not automatically authorised or available.
5. Classify failures before routing: implementation to build, test/oracle to test, intent/design to architect, environment/recovery to devops, model drift to maintain. Stop repeating an unchanged failed approach; after a justified bounded correction attempt, report the blocker and needed decision.
6. Maintain a compact checkpoint in an existing project supporting document when multi-session work warrants it: scope/criteria refs, completed and pending work, revision, evidence paths, decisions, blockers and next action. Do not invent an Outcome schema or claim automatic scheduling/resumption.

## Specialist routing details

Route code defects to build's debugging procedure and deployed incidents to devops' incident procedure, coordinating both when necessary. Architect owns UI/performance criteria and data migration design; build implements them; test verifies the actual behaviour; review assesses release evidence; devops owns rollout/recovery. Use their linked references rather than creating additional top-level workflows.

## CLI support

Understand the full shipped surface in the CLI reference. Check `forge --help`, command help and version before diagnosing a mismatch. Keep human account identity separate from project UUIDs, installation leases and automation identities. Never replace protected credentials with plaintext files to make setup succeed.

Commands perform deterministic checks and execution; skills decide and author. Explain diagnostics at their actual scope: doctor is not cloud health, status is not live monitoring, model validity is not business correctness, and launch is not infrastructure deployment.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.

## Applied correctness requirements

For broad quality audits, use [quality evidence](../forge-review/references/quality-evidence.md) and route applicable checks to their existing owners. Architect defines invariants, build implements idempotency, security checks replay/tenant boundaries, test verifies duplicates and recovery, and devops reconciles external effects. Do not claim repository or production compliance from checklist adoption.
