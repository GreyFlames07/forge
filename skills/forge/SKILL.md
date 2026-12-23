---
name: forge
description: "Use Forge’s architecture model, CLI and viewer; route requirements, architecture, hydration and model maintenance."
---

# forge

Forge is the local-only architecture and model layer: repository files, a local CLI and a
read-only loopback viewer. There is no hosted backend, remote project connector or account. The existing coding agent, CI and external platforms
own implementation, test execution, scheduling, delivery and operations. Do not introduce a Forge
factory, ticket scheduler, worker, run store, provider account or results-ingestion workflow.

For CLI usage read [the command reference](references/cli.md). For authoring read
[the model guide](references/model-authoring.md) and only the exact schema definitions needed.
The model covers requirements/criteria, C1–C4, authored test mappings, data, flows, decisions and
knowledge. Authored mappings describe verification design; they are not test outcomes.

Route requirements/design to `forge-architect`, reverse engineering to `forge-hydrate`, model
reconciliation/migration to `forge-model-maintain`, model review to `forge-review`, and model/skill
setup to `forge-setup`. These six skills cover the maintained product.

For CI/CD, merge gates or release design, route to `forge-architect` and read
[deployed acceptance](references/deployed-acceptance.md). Prioritize mandatory journeys against
real deployed infrastructure before merge, then production promotion of the validated artifacts.
During authorized pipeline implementation, apply that contract using native CI/provider tools;
review and maintenance must preserve its enforcement independently of the coding agent.

During authorised implementation, use the existing coding agent and native project tools. Read
scoped design context with `forge context`, update source-owned annotations alongside code, and
use `forge-model-maintain` to reconcile affected design records. External trackers own task state;
native CI/provider tools own tests, deployments and operations. Document resulting topology and
constraints in the model without introducing a Forge execution runtime.

Retrieve context with `forge context`; validate with `forge check` or `forge-model`.
`forge launch` serves the read-only local model viewer. Model commands never dispatch coding agents or run project scripts. Explicit `forge test TARGET`
and `forge deploy TARGET` transparently invoke canonical native scripts, preserving output and exit
status. Forge does not collect results, schedule jobs or grant release authority.

Keep customer `.forge` content, stable record identities, source annotations and private state.
Use the installed schema and report incomplete coverage and missing source honestly. Report which
model/source files changed and what validation actually established; structural validity does not
prove business intent, software correctness or deployment readiness.

Do not add tests of test-support code just to satisfy Forge coverage; use its test-support
classification as described in [the verification contract](references/verification.md).

For flow verification work, require full feasible conditional coverage, not merely a branch link.
Read [the verification contract](references/verification.md), then run strict static validation
and the discovered native live target. Report those results separately; a green unit suite is
not live acceptance, and a passing connected enforcement test does not close unrelated flow gaps.

## Read context progressively

Use `forge context --scope REF_OR_PATH --limit 12` to obtain a compact reading index;
`--task "keywords"` discovers lexical candidates. Follow the relevant file/symbol pointers and
reasons, then use `forge model show REF` for a full record when needed. Respect truncation,
freshness and missing mappings; use native file search to fill coverage gaps. Avoid loading
full exports or unrelated design documents as routine context.

Author containers/entities/flows in individual YAML files and decisions/requirements in individual
Markdown files. Specifications reference requirements; criteria remain with their requirement.
Use the authoring guide for exact envelopes and ownership. Preserve old layouts until an explicit
migration is authorized; never maintain duplicate old/new copies of the same record.

Check the installed command help when capabilities differ. In Forge's development checkout,
use `packages/cli/.venv/bin/python -m forge_cli` and
`packages/model/.venv/bin/python -m forge_model` for the current source implementation.
The separately installed release may lag this branch; do not upgrade or replace managed runtimes
just to reconcile skill guidance.

For native test/deployment work, read [the direct script guide](references/native-scripts.md).
For verification obligations, coverage gaps or live-test environments, read
[the verification contract](references/verification.md). Prioritize actual connected system
journeys for product acceptance; isolated successes cannot replace missing live evidence.
Context returns relevant scripts with exact argv, repository working directory, targets,
prerequisites, arguments and effects. The external agent/factory invokes them through `forge test/deploy`; Forge
never executes a script just because it is discovered. Native reports remain the outcome authority.
