# Forge architecture CLI

Forge reads and maintains the architecture model. Explicit test/deploy commands transparently
forward to canonical native scripts. It does not dispatch agents, schedule jobs, manage cloud
workers or ingest runtime results.
The model engine and schemas remain canonical in `packages/model`.

## Model commands

| Command | Purpose |
| --- | --- |
| `forge init [path]` | Create missing model files and model-focused agent skills; `--agent codex\|claude`, `--dry-run` |
| `forge doctor` | Check local Git/model prerequisites without contacting providers |
| `forge status` | Inspect model source, freshness and findings |
| `forge check` / `forge model validate` | Validate the model without executing customer code or `.forge/checks.yaml` commands |
| `forge model export` | Export JSON/YAML/read-only HTML; `--format`, `--output` |
| `forge context` | Compact reading index; `--task` lexical discovery, repeatable `--scope` / `--require-flow`, `--limit 1..100`, `--detail index\|full`, `--mode plan\|build\|review`, `--format`, `--output` |
| `forge model show REF` | Read one record in full with its source location; `--format`, `--output` |
| `forge model migrate-layout` | Preview individual-file migration; apply with `--write --expected-digest DIGEST`, retaining backups |
| `forge test --list` / `forge deploy --list` | List canonical native script targets without execution |
| `forge test TARGET -- ARGS` / `forge deploy TARGET -- ARGS` | Transparent native handoff; project CWD, unchanged output and exit status |
| `forge launch` | Open the read-only loopback architecture viewer; `--port`, `--no-browser` |
| `forge update skills` | Update canonical guidance with conflict detection; `--agent`, `--dry-run` |
| `forge diagnostics` | Export allowlisted local support metadata; `--output` |
| `forge upgrade` / `forge uninstall` | Manage website-installed application files while preserving customer content |

Commands support `--project`, `--json` and `--verbose`; inspect installed `--help` and `--version`.
Advanced extraction, tracing, comparison, review bookkeeping and migration use `forge-model`.
The context projection uses format version `3.0.0`; it returns bounded file pointers, requirements, decisions and relevance reasons,
not factory policy, runtime results or a dispatch/release-authority decision.

## Project and viewer boundary

New projects get settings, system and containers/flows/entities/decisions/requirements/specifications/knowledge folders
and model guidance. Initialization never creates operation manifests, execution scripts, tickets,
workers or provider credentials. Existing customer files and private state are preserved.

The viewer reads one server-configured repository on loopback. It serves canonical snapshots and
bundled assets, with no mutation APIs or background factory services. Requirements and authored
verification mappings describe design; there are no test-results or deployment-results views.

Forge 4.0.5 is a breaking scope reduction. Retired source/tests are preserved under
`future-updates/factory` and are not part of maintained or installed products. Older installed
runtimes and customer operation/run data are not remotely stopped, deleted or migrated by this
source change. Updating a source checkout never replaces an installed runtime; native installation
and `forge upgrade` are explicit actions.

## Individual-file model

- `.forge/containers/<id>.yaml`: one container envelope; `.forge/flows/<id>.yaml`: one container-level flow envelope.
- `.forge/entities/<id>.yaml`: one entity envelope, including its shape/lifecycle.
- `.forge/decisions/<id>.md`: endpoints in frontmatter; rationale in its Markdown body.
- `.forge/requirements/<id>.md`: requirement and criteria in frontmatter; optional rationale in its body.
- `.forge/specifications/<id>.md`: scope and references to requirement IDs, with shared design prose.

`forge init` preserves existing files. Legacy aggregate files and embedded requirements remain
readable; migrate explicitly rather than keeping duplicate records. IDs survive moves. Context
indexes intentionally omit full document bodies; follow file paths or use `forge model show`.

## Native script interfaces

Context includes a `scripts` group for source-owned canonical entrypoints. Each item has exact
preferred CLI `command`/`help` argv and low-level `native_command` argv, repository-relative `working_directory`, operation, target, prerequisites,
arguments and effects. Metadata comes from `Code.extensions.org.forge.script` and its canonical
model schema. Paths must match `.forge/scripts/test/<target>.sh` or `deploy/<target>.sh`; model
relations identify relevance. Reading/indexing never invokes the script.

External agents and factories run scripts directly, for example:

```sh
forge test --list
forge test local -- context-e2e
forge deploy local -- --port 4176
```

These are Forge-repository commands: tests delegate to its native inventory and local deployment
only starts/reuses the loopback model viewer. Other projects own their native commands. Local
startup reports `started` so callers can distinguish a new process from a reused viewer. No
operation manifest, runner environment, run database or result contract is needed. `forge test`
and `forge deploy` replace their process with Bash for one explicit canonical script. See the bundled `forge/references/native-scripts.md` guide.

## Verification contracts

Declare `verification.required` and `verification.additional` obligations beside model records;
test annotations identify `covers` subjects/types, `environment` and `execution.target`.
`system.verification_policy` registers project types and environment dependency profiles and
activates strict enforcement in normal model checks. New system files created by `forge init`
include the policy by default; existing files are preserved. Existing models can be audited without
modification using `forge check --verification`, `forge doctor --verification`, or
`forge model validate --verification`. Unmet declarations, baseline coverage, source/targets and
environment requirements produce precise findings and nonzero exit status. Doctor includes them.

For modeled live tests, use `forge test --environment PROFILE TARGET -- ARGS`. The selected
profile's canonical preflight script must succeed before the test script is invoked. Test targets
bind to one live profile; separate targets for different environments. Static reads and target
listings never contact services. Project preflights/tests must actually verify services and user
outcomes; annotations alone do not prove runtime fidelity or test success. See the portable
`forge/references/verification.md` guide for schemas, examples, baselines and limitations.
