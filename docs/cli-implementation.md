# Forge CLI implementation evidence

> Historical verification below predates the local-runner simplification. This dated report includes the former SQLite store and remote execution design. Active local state is JSON, and periodic maintenance monitoring is supported. Remote execution and signed production approvals remain deferred; see packages/cli/README.md and contracts/execution/README.md for current behavior.

> **Commercial integration (3 November 2026):** The CLI now uses marketing website approval, renewable/revocable sessions, organisation membership and backend project UUIDs. Committed `.forge/settings.json` replaces the local YAML descriptor. See [the current authority contract](../contracts/licensing/README.md). Local cross-language tests exercise the real Python client and Node/Postgres API with disposable identities; production deployment and live-provider acceptance remain separate.

Verified 28 October 2026 on macOS with Python 3.14.

The CLI is implemented in `packages/cli`, with its public command/flag reference in
`packages/cli/README.md`. Custom multi-environment operations use the same directory
selection as test/deploy. Canonical execution contracts live in `contracts/execution`;
authority-client requirements live in `contracts/licensing`.

## Verification

- CLI: 263 tests passed (expanded from the original 36), including real Bash execution, script selection, traversal and
  symlink rejection, literal arguments, structured inputs, request idempotency, target
  mutation locks, process-tree timeout/cancellation, detached failure waiting, native
  report adapters, evidence identity, signed approvals, device polling and headless
  activation/refresh/deactivation, read-only dashboard identity, skill conflicts and
  non-overwriting exports.
- Ruff lint/format and mypy passed (13 runtime modules).
- Branch-aware Python coverage is 87%, including CLI subprocesses and detached workers;
  uncovered paths remain visible in `packages/cli/build/coverage/html/index.html`.
- The expanded [test matrix](cli-test-matrix.md) includes malformed commands, configuration,
  script results, report structures and remote responses; real concurrent SQLite submissions;
  and real installed-wheel custom/test/deploy smoke journeys.
- Regressions fixed: malformed native reports leaving runs running or raising exceptions;
  ambiguous script/folder selector bypass; lost Go package failures; Playwright project-ID
  collisions; malformed remote state handling; and malformed OAuth error-body crashes.
- Source and wheel distributions built; a clean virtual environment installed released
  model/CLI wheels and passed init, doctor, export, agent-context and resource checks.
- Wheel contents match final runtime source and exclude the repository's generated model
  snapshot; canonical skills, contracts and built UI assets are bundled.
- Full model check passed: 198 tests, lint/types, examples/self-model crawl and isolated
  package checks. Final self-model crawl has no errors after CLI reconciliation.
- Dashboard tests passed: 11 frontend tests and 3 model-export server tests; production
  assets built successfully.
- CI is configured for macOS/Linux and Python 3.11/3.14; those remote matrix jobs were
  not run in this local session.

Reproduce with `make cli-install`, `npm --prefix apps/dashboard ci`, `make cli-check`,
`make model-check` and `make dashboard-test` (model installation is required for the
separate model/dashboard Python targets).

## Boundaries and residual work

This is CLI implementation evidence, not acceptance of every Forge product-plan package.
The hosted commercial authority and customer-hosted multiuser dashboard are separate
products. Their clients were exercised against controlled fixtures; no live account,
production deployment, billing transaction, GitHub job or GitLab pipeline was invoked.
Provider lifecycle scripts remain customer-owned integrations; core defines and enforces
the common lifecycle/result protocol.

The existing dashboard UI remains a prototype. Local launch serves its built assets and
a fixed project's read-only snapshot endpoint. It does not create hosted execution APIs.
The canonical Forge skill suite is documented in `skills/README.md`: general Forge guidance/orchestration, setup, business, architect, hydrate, security, build, test, review, devops and model maintenance (including migration). Legacy operations/migrate entry points are compatibility redirects. These are authored agent workflows, not proof of autonomous delivery or provider acceptance.

The local SQLite store coordinates one checkout. Cross-host mutation exclusion and remote
job deadlines belong to executor/provider contracts. A lost local supervisor can leave
uncertain external effects, so reconcile preserves unknown state and its mutation lock
instead of assuming safe retry. Logs and inputs remain private customer runtime data;
support bundles exclude them. Commercial paid-feature boundaries remain undecided;
configured entitlement-required operations enforce signed cached validity/grace.

No production keys, credentials, public release, Git commit or deployment were created.
