---
id: ci_delivery
name: CI and delivery costs
kind: runbook
relates_to:
- code:manage_project_tickets
- component:cli_model_views
---
# CI and delivery

Forge's repository workflows are in `.github/workflows/`. The validation workflows
run on pull requests and pushes to `main`. PR checks use Linux; the CLI's macOS
compatibility matrix runs on manual dispatch and as part of release preparation.
A PR update cancels superseded runs of the same workflow and PR. Release checks
and pushes to `main` are not cancelled by those PR updates.

Before publishing a change, inspect the current workflows and applicable branch
rules, since configuration, required checks, runner prices and account limits may
change. Batch coherent work and run relevant local checks first; keep required
checks and explicitly requested incremental reviews. The GitHub PR URL can be
reported without committing it to a ticket solely to record the link. External
providers and repository owners determine authorization, billing and review.
