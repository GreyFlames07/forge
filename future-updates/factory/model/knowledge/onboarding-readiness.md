---
id: onboarding_readiness
name: Customer onboarding and release readiness
kind: runbook
relates_to:
- system:forge_model
- code:initialize_cli_project
- criterion:maintenance_clean_initialization
- criterion:maintenance_check_inventory_portable
---
# Customer onboarding gates

The supported first journey is copying the public website's installation command,
which installs a native bundle with its own Python runtime. Customers do not manage
Python environments or wheels. Initialize a customer-owned `.forge` model, inspect
it in the local dashboard and wire native project scripts. `forge upgrade` and
`forge uninstall` manage the application while preserving project data. Forge is
MIT licensed and requires no account, activation, subscription, Supabase or Stripe.
The private portable worker is an optional customer-owned execution target.

## Forge-side preparation

1. Run `make product-check` from a stable checkout. It executes every ID in
   `.forge/checks.yaml`, including the connected local maintenance/context journeys,
   Docker/SSH worker journey and cold-host recovery. Preserve failed attempts and
   rerun affected checks after fixes. Source changes invalidate source-bound test runs.
   Dashboard browser checks use two workers locally and in CI so concurrent Chromium,
   model exports and isolated services do not exhaust the same host. An explicit
   Playwright `--workers` override remains available; no cases or assertions are removed.
2. `make cli-check` builds the dashboard and matched wheels and runs
   `scripts/verify_cli_package.py`. The verifier installs outside the checkout, checks
   actual installed module paths, both Codex/Claude skill suites, initialization,
   real scripts, run history, uninstall/reinstall preservation and the packaged
   dashboard/model HTTP endpoints. `make model-check` separately verifies the engine.
3. Keep one wheel per package. Record artifact hashes and the source revision/digest
   in the readiness evidence; do not equate a version string with a particular build.
   Only publish a release using the authorised distribution procedure.
4. Use the skill suite shipped by that installation. `forge update skills --dry-run`
   exposes managed conflicts. Old global Forge V4 skills may use retired commands;
   current commands include `forge model export`, `forge-model` and
   `forge agent context`. Global developer skills are not customer package resources.
   Installer-generated Python bytecode is excluded from customer skill discovery
   and managed hashes; reinstalling identical guidance must preserve those records.
5. Complete the final UI walkthrough against the intended build. Track agreed UI
   changes, then rerun affected tests and rebuild/reverify the changed artifact.

Generated results live under `.forge/local/ostire-readiness/` and ordinary native run
directories. They are private evidence, not canonical model pass/fail declarations.
The dated readiness report records what actually ran and any substitutions.

## Ostire onboarding after those checks

Use shipped `forge-setup` and `forge-hydrate` guidance. Inspect repository status,
existing `.forge`/legacy roots and native tooling before `forge init --dry-run`.
Preserve existing source, configuration and customer skill edits. Hydrate a bounded
critical flow first; do not invent business intent or infer successful tests from
annotations. Run `forge doctor`, review findings and open `forge launch`.
Equivalent safe roots (`src`, `./src`, `src/.`) and the repository root (`.`) retain
their authored spelling while using normalized internal ownership and historical
discovery. Equivalent roots for one container do not create duplicate owners;
conflicting container ownership and overlapping roots remain errors.
For repository-wide roots, configure crawler exclusions for installed agent guidance,
generated artifacts and `.forge/local`; selecting `.` does not infer those exclusions.

Reuse Ostire's native test frameworks and deployment tooling. Add project-owned
`.forge/scripts/test`, `deploy` and `observe` bindings with explicit environments.
Author its `.forge/checks.yaml`; never copy Forge's internal acceptance inventory or
maintenance adapters. Keep automatic maintenance disabled until its actual target,
credentials, native repository controls and recovery evidence are configured.

Deliver one bounded ticket through the actual agent, maintainer review, nonproduction
deployment and connected E2E readbacks. Record exact source/artifact/environment identity,
manual interventions and remaining gaps. This customer journey cannot be certified
by Forge's generic examples in advance.

## Remote and unattended operation

Select an actual remote authority/host before provisioning. The worker needs native
agent/repository authentication and project-specific build/test dependencies. A local
Docker journey proves that reference implementation, not a remote host, firewall or
cloud account. Verify GitHub protections and candidate-specific maintainer review;
`forge maintenance controls` must disclose missing access or unenforceable rules.

On the selected nonproduction target rehearse populated backup/restore, interrupted
operation reconciliation and runtime upgrade/rollback; verify permissions and replay
protection. Keep the external archive key separate. A laptop worker stops while its
host sleeps; unattended maintenance needs an appropriate persistent host.

## Open-source publication

Build and verify native archives for macOS and glibc Linux on ARM64 and x86_64.
`forge test --install` exercises the actual website, copied command, isolated customer
home without Python/uv on PATH, bundled dashboard, upgrade rejection/recovery and
uninstall/reinstall preservation. Keep its genuine reports and screenshots.

Deploy the generated public website with the GitHub Pages workflow in
`deploy/marketing/README.md`. Public installer archives/manifests live on GitHub Releases.
The public site has no runtime application API, account database, payment provider or
signing keys. Root/custom-domain and project-subpath direct loads and refreshes are
verified through `npm --prefix apps/marketing run test:static`. Pricing and sign-in
pages are removed. Historical commercial fixtures remain inactive; remote data is
not deleted. Public repository access, native platform CI and actual publication must
be verified separately from local static and loopback installer acceptance.
