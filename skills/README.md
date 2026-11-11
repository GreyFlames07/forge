# Forge V4 skills

Canonical source for agent skills bundled into CLI distributions at build time.
Skills use a consistent purpose, workflow, guardrails and completion structure,
with commands and model contracts aligned to the installed release.

| Skill | Responsibility |
|---|---|
| `forge` | General model/CLI guidance, workflow selection and orchestration |
| `forge-setup` | Account/project onboarding, agent integration and initial script wiring |
| `forge-business` | Problem, user, market and product direction |
| `forge-architect` | Specifications, acceptance, architecture and implementation planning |
| `forge-hydrate` | Evidence-backed reverse engineering with explicit uncertainty |
| `forge-security` | Threat assessment, controls and authorised remediation |
| `forge-build` | Implementation, developer tests and model reconciliation |
| `forge-test` | Direct unit and real-infrastructure E2E verification with independent oracles |
| `forge-review` | Semantic code/model/readiness review and scoped corrections |
| `forge-devops` | Provider integrations, scripts, CI, deployment and operational recovery |
| `forge-model-maintain` | Model freshness/reconciliation and preservation-first migration |

`forge-migrate` and `forge-operations` are compatibility redirects, not additional
specialist workflows. Existing custom skills are never automatically deleted.

The shared interview/delivery and model references live under `forge/references`.
Specialist references supply market sizing, customer/competitive research, commercial
validation, architecture reasoning, hydration nuances, test practices, security prompts,
script contracts and migration procedures. Focused references also cover debugging,
incident response, interface/accessibility quality, performance, application data
migrations and release readiness. Relative links remain valid when the whole
suite is installed. `forge/references/cli.md` is generated from the CLI README by
`scripts/sync_skill_cli_reference.py`; `--check` is part of CLI linting.
The shared model-authoring guide routes to `forge/references/model-contract/`,
generated from the canonical schema, format/glossary/query docs and model examples
by `scripts/sync_skill_model_reference.py`. Its freshness check also runs in CLI
linting; edit the canonical sources rather than these generated resources.

CLI installation uses `.agents/skills` for Codex and `.claude/skills` for Claude.
`forge update skills --dry-run` previews updates; managed-file hashes protect local edits.
The source suite is not automatically installed into the developer's global skills.

Skill instructions guide an existing agent; they do not implement durable workflow
scheduling, authenticate review assertions or prove end-to-end delivery acceptance.

Observable quality requirements are owned by specialist references and indexed in
`forge-review/references/quality-evidence.md`. Reliability explicitly covers idempotency,
concurrent retries, payload conflicts and ambiguous completion. Apply only relevant checks
and retain evidence/unknowns; adopting the requirements does not certify a deployment.
