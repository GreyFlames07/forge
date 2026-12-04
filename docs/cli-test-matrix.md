# CLI test matrix


The suite verifies behavior through direct API tests, real CLI subprocesses, real Bash
scripts, disposable Git repositories, native JSON persistence and read-only SQLite migration coverage and loopback HTTP fixtures.
It does not execute cloud provider mutations or contact production account services.

| Area | Cases and assertions |
|---|---|
| Every public command | Every command family's help works outside a project; removed legacy commands fail clearly. |
| Malformed commands | Missing commands/arguments, unknown subcommands, invalid formats/modes/states, port/limit/duration boundaries, conflicting selectors and options, traversal, malformed structured inputs and trailing arguments; no unintended script execution. |
| Configuration | Invalid YAML, aliases, duplicate keys, executable tags, incompatible versions, incorrect collection/value types, retired executor/approval settings and ambiguous script/directory names; no overwrite or dispatch. |
| Script failures | Nonzero exits, shell syntax errors, malformed supplied results, result directories/symlinks, identity/version/type mismatches, invalid artifacts and reports; durable terminal failure; absent optional evidence never fabricates tests. |
| Native evidence | JUnit, pytest JSON, Playwright and Go reports; malformed nested values, XML entity rejection, unknown/missing identity, native failures overriding claimed success, Go package failures, distinct Playwright browser-project IDs. |
| Smoke workflows | `tests/smoke/operation.sh` runs through the actual executable for direct and grouped custom scripts, test variants and local deployment variants; validates inputs/literal arguments and generates artifacts/native reports. |
| Run lifecycle | Detached execution, wait exit status, cancellation, timeout including TERM-resistant descendants, idempotency, detached launch failure and abandoned supervisor detection. |
| Concurrency | Simultaneous identical requests create one run; independent scripts can share an environment; simultaneous evidence imports have one writer. |
| Exports and agents | JSON/YAML/HTML exports, no overwrite, all context modes/formats, Codex/Claude installation combinations, local-edit conflicts, dry runs and dynamic Bash completion. |
| Project binding | Backend UUIDs, repeated/concurrent local init, persisted retry keys, lost-response recovery, existing-project access, malformed JSON settings and conflicting registration flags. |
| Website authority | Disposable PostgreSQL plus real Python HTTP client exercises shared account configuration, project registration, signed activation/refresh/deactivation and remote logout. |
| Identity/policy | Disposable signed commercial leases, audience and installation binding, grace and expiry, device polling, headless lifecycle, unconfigured service errors and refresh identity preservation. |
| Dashboard | Real loopback server, same-origin fixed script requests, explicit monitoring status, rejected schedule writes and read-only model serving. |
| GitHub viewing | Current branch URLs, validated repository/ref inputs, shared model export and cloud archive boundary tests. No publishing branch or workflow. |
| Installed package | Fresh virtual environment installs built wheels and executes init/doctor/export/context plus actual custom/test/deploy smoke scripts, run inspection and malformed-command rejection; model/CLI/shared UI resources match the source. |

## Current simplification coverage

Generic scripts run without envelopes or production tokens. Optional supplied evidence
still validates identities and artifacts. External import preserves producer revisions,
failed cases and native reports, rejects conflicting IDs, deduplicates simultaneous imports
and resumes an interrupted copy. Missing digests never claim current local verification.
Focused tests cover ordinary/test fingerprint differences and manual monitoring.

## Historical local evidence before simplification

The GitHub publishing update (5 November 2026) passed `make cli-check` with 308 tests,
builds, clean-wheel publishing setup/export, existing script smoke checks and self-model
validation. Subsequent targeted verification passed 132 publishing/parser checks and,
after the final Git-environment hardening, all 37 publishing tests. Lint/type checks
passed on the final source. The installed `forge` command was upgraded from the verified
wheels and its new command help was checked. No live GitHub repository or workflow was
mutated; publication tests use disposable bare Git repositories and controlled gh responses.

### Earlier identity baseline

The organisation/project update passes 275 CLI tests and the full `make cli-check`,
including clean-wheel smoke checks. Marketing integration verification passes 155
tests, including the real Python client against the disposable account API.

The earlier 263-test baseline measured 87% Python coverage, including branch
measurement and subprocesses. Coverage has not been remeasured for the new identity
and project-binding work; see `docs/organisation-project-delivery.md` for its validation
counts. This is not a claim of exhaustive coverage. The installed wheel also passed the extended real-script smoke checks, and
Forge's self-model validates without errors. These checks used no production accounts.

## Reproduction

- `make cli-check`: lint, types, full pytest suite, distribution builds, clean-wheel
  smoke journeys and self-model validation.
- `make cli-smoke`: public-command malformed-input checks plus actual script, export,
  context and shell-completion smoke journeys.
- `make cli-coverage`: full pytest suite with branch measurement, including Python
  subprocesses and detached workers; combines per-process data and writes
  `packages/cli/build/coverage/html/index.html`.

Coverage uses the documented [Coverage.py subprocess patch](https://coverage.readthedocs.io/en/latest/subprocess.html).
It measures exercised Python statements/branches; it does not establish Bash branch
coverage, live service compatibility or exhaustive correctness. The HTML report retains
uncovered paths rather than excluding them to inflate the percentage. The local macOS keychain and configured Supabase website session have now passed a
real CLI login and activation smoke journey. Hosted public deployment and live billing
remain separate acceptance work.
