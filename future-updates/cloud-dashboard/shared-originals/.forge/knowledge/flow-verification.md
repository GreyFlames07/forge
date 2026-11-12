---
id: flow_verification_evidence
name: Flow verification coverage and local evidence
kind: explanation
relates_to:
- specification:flow_verification
- test_case:self_model_flow_coverage
- system:forge_model
---
# Flow verification

The hydration originally mapped native suites to system/container requirements. The dashboard correctly requires exact flow or step scope, so those links did not establish flow coverage. The original verification pass declared 33 behavioral obligations across 14 flows and 52 steps; the runtime simplification below retires publishing obligations and verifies direct branch reads. Eight new native tests cover previously missing model-command, extraction, popup, foreign-project, checkout-wrapper, refresh-recovery and coverage-regression assertions; existing behavioral cases supply the other mappings. The script execution case also explicitly checks persisted run state.

A regression crawls the current repository and calls the real dashboard verification projection. It requires every flow and step to resolve to cases. Its negative control removes the inspection criteria links from a cloned snapshot and requires that flow to become unmapped. Broader component ownership cannot conceal a missing flow link.

## Local verification on 2026-11-07

| Boundary | Command | Result |
| --- | --- | --- |
| Model | `packages/model/.venv/bin/pytest packages/model/tests -q` | 201 passed |
| CLI | `packages/cli/.venv/bin/pytest packages/cli/tests/test_services.py packages/cli/tests/test_binding.py packages/cli/tests/test_remote.py packages/cli/tests/test_publishing.py packages/cli/tests/test_cli.py -q` | 108 passed |
| Dashboard | `npm --prefix apps/dashboard test` | 105 passed |
| Commercial API, persistence and UI | `npm --prefix apps/marketing run test:integration` | 163 passed, disposable Postgres |
| Real local dashboard | `npm --prefix apps/dashboard run test:browser -- e2e/self-model.spec.ts` | 4 passed across desktop and narrow layouts |
| Static checks | TypeScript checks for both apps; Ruff for touched Python tests | Passed |
| Model | `packages/model/.venv/bin/python -m forge_model . --write` | No validation errors |

The final persistence assertion was rerun independently after the CLI suite. Native logs and a source-hashed snapshot are saved under `.forge/local/flow-verification/` (ignored local evidence). An initial dashboard coverage-test harness failure used a browser-transformed import URL as a filesystem path; it was corrected to resolve the package working directory. Its failed log is retained. No production behavior was changed to make these tests pass.

## Boundaries and remaining acceptance

Real local execution includes Python CLI processes, filesystem persistence, isolated Git repositories, loopback HTTP, browser rendering, API handlers and disposable Postgres. Stripe, GitHub and hosted identity responses are substituted where the individual case descriptions say so. Mapping a provider step means a tested request/response contract; it does not prove live consent, payment collection, webhook delivery or hosted deployment behavior. Actual hosted-provider acceptance remains unverified. A mapped case is a test obligation, not an execution result stored in the documentation model.

The observed source was the uncommitted `codex/full-project-hydration` working tree. Native suite counts describe this run, not a released revision or the archived V3 implementation. The full CLI suite and unrelated browser journeys were not rerun for this change.


## Runtime simplification verification — 2026-11-10

The current self-model has five runtime containers: CLI/local server, dashboard
frontend, cloud dashboard backend, commercial website, and commercial API. The
model engine remains a shared library. Development tooling and the retired
snapshot publisher are not product containers. Local requests read current working
files; cloud requests resolve and compile a selected GitHub source branch.

| Check | Result |
| --- | --- |
| Full model checks | 225 tests passed; lint, types, example/self-model crawls and isolated wheel passed |
| Full CLI checks | 309 tests passed; lint, types, builds and clean-wheel onboarding passed |
| Final CLI/package check | Passed after local serving consolidation and final UI changes |
| Dashboard unit tests | 136 passed |
| Cloud HTTP backend test | Passed with a real Python child and temporary-source cleanup |
| Final model/backend/export integration | 20 passed |
| Browser suite | 79 passed, 1 existing skip across desktop and narrow layouts |
| Cloud image | Built successfully; HTTP/UI/error-path smoke passed |
| Public GitHub read | Docker backend read octocat/Hello-World at an observed commit; this repository has no Forge model, so compilation diagnostics were expected |

Generic archive fixtures verify real model compilation, changing branch heads,
path traversal rejection, expansion limits, credential-free archive redirects and
cleanup on compilation failure. A real local HTTP test edits an uncommitted model
file and verifies the next request returns the update. OAuth tests use substituted
GitHub exchanges; live private-repository consent and production deployment were
not exercised. The final self-model has no validation errors.

Native verification logs are retained in `.forge/local/runtime-simplification/`.
The earlier dated verification table remains historical evidence, including paths
retired by this change. Deployment and migration instructions are in
`deploy/dashboard/README.md`.


## Local runner simplification — 10 November 2026

Operator scope: Forge wraps existing coding agents and provider tooling. Remove generic
remote job lifecycle, signed production approval, environment mutation locks and automatic
monitoring. Keep a generic local script runner and the fixed observation result shape.

Implemented local process execution with optional structured evidence, basic timeout/cancel,
request deduplication and logs. Plain zero-exit scripts succeed without fabricated test or
health evidence. Monitoring is explicit through the same runner. External result directories
can be imported without launching a process; unknown working-tree digests never establish
current verification. Skills now make verification proportional instead of forcing a separate
agent pipeline. Commercial sign-in/licensing is separate and unchanged.

Verification on the final working tree:
- `make cli-check`: 306 tests, lint/types, builds, clean-wheel installation and real-script smoke passed.
- `make model-check`: 225 tests, schema/self-model validation and isolated model-wheel checks passed.
- Dashboard: 136 frontend tests and production build passed.
- Browser: 79 passed, one existing skip; final run used two workers without relaxed assertions.
- Independent evaluator reproduced concurrent import writers and abandoned supervisor states;
  fixes passed focused regression checks, including import recovery and detached-launch failure.

An earlier full CLI run found seven obsolete smoke expectations for retired collect/reconcile
commands; those now assert rejection. Early browser load assertions failed while parallel suites
were running; the complete quieter rerun passed. No production provider execution or deployment
was performed. Existing local history is preserved; retired operation configuration is explicitly
rejected and migration is documented in the CLI README. Detailed logs are under the ignored
`.forge/local/runner-simplification/` directory.


## Project workbench and current branch model — 11 November 2026

Implemented one Project management page, revision-controlled tickets, thin handoff to
installed coding CLIs, a foreground outbound cloud connector, GitHub PR/check reads,
and ticket acceptance evidence. Customer checkout execution remains local. The hosted
backend retains one current compiled model per repository/branch, reusing unchanged
blobs and parsed annotations; visible dashboards probe the branch head every minute.
The workflow and operational limits are documented in `docs/project-work.md`.

Verification:
- Full CLI suite: 315 passed, one stale editable-model schema failure. Reinstalling
  the editable model resolved that failure; both skill distribution tests passed.
  One intervening skill-copy test observed files changing during the run; its repeat passed.
- Final CLI lint/types, distribution builds and clean-wheel onboarding passed.
- Model suite: 225 passed, including isolated wheel checks. Final self-model: zero errors.
- Dashboard: 143 frontend tests, two server tests, production build, and 20 backend/export
  tests passed. A subsequent focused run including the added head-only test passed 22 tests.
- Browser suite: 81 passed, one existing skip. Final ticket journey passed twice across
  desktop/light and narrow/dark against a real local API and SQLite store.
- Rebuilt cloud image passed real HTTP startup, anonymous mutation rejection, installed
  ticket schema and persistence across container restart.
- Independent evaluator ran focused regressions; final recheck passed 10 CLI and two
  branch-refresh tests and reported no remaining material blocker.

Provider API responses and CLI harnesses were substituted in contract tests. No live
GitHub authorization, authenticated coding-agent session, customer deployment or
production E2E was verified. No commit, push or deployment was performed. Existing
GitHub App installations need the added read permissions approved for PR/check views.
Native logs, including failures and subsequent checks, are retained under the ignored
`.forge/local/project-work-verification/` directory.


## Agent session viewer — 11 November 2026

Added a read-only Agent activity panel to Project management. Local registered
sessions expose bounded, credential-redacted messages and tool results, excluding
prompt/reasoning protocol records. Active open panels refresh every three seconds;
completed sessions remain inspectable and cloud logs stay on the executing machine.
Claude launches now request native stream-json output; its provider-authenticated
stream was not exercised here.

Validation: 150 frontend tests, 17 focused Python/API tests, production dashboard
build and the activity reader typecheck passed. The model has zero error findings.
Independent review found structured credentials escaping redaction; recursive and
JSON-text redaction fixed it, with four Python and three UI regression checks passing.
Real browser inspection used the previous authenticated Codex session log, expanded
activity and checked desktop and 390px layouts (no horizontal overflow). Polling and
abort/error behavior were checked by component tests; no fresh paid agent run was
started solely to test this viewer. Cloud lifecycle-only behavior was component-tested.

Full CLI typechecking remains blocked by existing execution.py entity-shape comments
such as `#     type: string`, which Python's type-comment parser treats as invalid
standalone type comments. This unrelated annotation was not changed by this work.
Logs are under `.forge/local/agent-view-verification/`. No commit, push or deployment.


## Portable file work records — 11 November 2026

Tickets now live in `.forge/tickets/*.json`. Run and agent session metadata live
beside their native artifacts; evidence links, connector state and replay
reservations are separate JSON records. Writes use atomic replacement and POSIX
locks. Cloud work uses the same file store on its private persistent volume; the
cloud compiled-model SQLite cache is retained. Automatic Git synchronization of
local/cloud tickets is not introduced by this change.

The local cutover preserved all 917 run payloads, one ticket, one completed agent
session, one evidence link and one connector. Original SQLite files are byte-for-byte
unchanged. Read-only migration refuses active records, resumes interrupted exports
and rejects differing destination files. Completed records can be archived while
request reservations prevent accidental execution replay.

Validation: full CLI run had 325 passes and one test-fixture directory collision.
The fixture was updated for the new session metadata directory; all 14 dashboard,
migration and independent-review regressions then passed. Dashboard verification
passed 150 frontend tests, two server tests and 21 Python backend/export tests.
Two real browser ticket journeys, production build and clean-wheel installation,
onboarding, actual scripts and run-history verification passed. Model crawl has
zero error findings; CLI Ruff passes and the four new storage modules typecheck.
Full CLI typechecking remains blocked by the previously recorded execution.py
entity-shape type comments; no claim of a complete cli-check pass is made.

Independent review found an interrupted reservation repair gap and a run.json
artifact collision; both are fixed with passing regression tests. The restarted
local dashboard displays the migrated ticket and completed native agent activity.
Logs and migration comparison evidence are in
`.forge/local/file-migration-verification/`. Cloud code is updated but not deployed.
No commit or push was performed.


## Ticket board and completion visibility — 11 November 2026

Init explicitly creates `.forge/tickets/`, reports it in dry-run output and
preserves existing records on reinitialization. Project management now defaults
to a searchable workflow board with a list alternative. Cards and ticket review
summaries distinguish declared status, latest agent state and current acceptance
evidence. Every criterion requires unit and deployed E2E checks; done with incomplete
evidence stays visibly unverified. Evidence updates with the existing work polling.
Unknown test outcomes cannot count as passing. Status edits still require Save;
no automatic agent-driven workflow transitions or new orchestration were added.

Validation: 36 CLI initialization/configuration tests and eight focused ticket/UI
tests pass. Two real API browser journeys (1438px light and 900px dark) pass save,
reload, unsaved edits, workflow movement, search and board/list switching. Manual
browser inspection of the existing ticket shows the finished agent, stale unit
evidence, missing deployed E2E and the dirty-source explanation. No page overflow
was observed at 1438px. Model validation has zero error findings and changed Python
files pass Ruff. Full UI suite reported three failures in concurrently changing
Testing page/model-flow tests; no complete-suite success is claimed.

The existing ticket status and evidence were not rewritten to manufacture completion.
Logs and screenshot are in `.forge/local/ticket-board-verification/`.


## Branch tickets and factory trial — 11 November 2026

Cloud ticket operations now read `.forge/tickets/` at a selected GitHub branch
head. Saves create a branch commit and compare the prior blob SHA, rejecting stale
writes. Tree reads are scoped to ticket directories, unchanged blobs are cached,
and sessions, evidence and connector state are branch-scoped. Existing cloud-only
ticket records must match files copied to the branch before migration; originals
are retained and queued/running sessions block migration. Old connector outboxes
are not silently moved to another branch. GitHub App registration now requests
contents write access. Existing installations must approve it independently.
Local working-tree files exchange changes with GitHub through ordinary Git
fetch/pull and commit/push; no automatic synchronization is claimed.

Real GitHub test: a temporary branch was created from the repository default
branch. Branch ticket create, list, update and stale-revision rejection passed;
the temporary branch was deleted. Branch tree/cache and concurrent blob-SHA
conflict coverage, migration, connector and registration tests passed. No cloud
dashboard deployment or GitHub App permission change was made.

The local browser created WORK-e5c24672 and launched the installed Codex CLI.
It created branch `codex/WORK-e5c24672-clear-search`, added a Clear search button
and ran four component tests and two browser cases against the real local API.
The clear action was also exercised manually. Native unit evidence was linked;
its source is dirty, and the local browser run cannot establish deployed-revision
E2E. The dashboard therefore correctly reports unverified acceptance. The agent
reported 154 UI tests passed and one pre-existing model-flow coverage failure.
No product commit, push, PR or deployment was performed.

The final focused backend/CLI/registration run passed 19 tests, the related CLI
regression run passed 22, Ruff passed, dashboard build passed and model crawl had
zero error findings. Logs and screenshot are in `.forge/local/factory-trial-verification/`;
the agent's native evidence is in `.forge/local/ticket-evidence/WORK-e5c24672/`.
