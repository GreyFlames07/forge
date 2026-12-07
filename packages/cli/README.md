# Forge CLI

See the [test matrix](../../docs/cli-test-matrix.md) for command, malformed-input, concurrency and real-script coverage.

The public CLI implements the agreed project, named-script and run-history surface.
It imports the canonical product model engine, never the archived runtime.
Target execution hosts: macOS and Linux with Python 3.11+ and Bash; local verification
was performed on macOS/Python 3.14, with the wider matrix configured in CI. Windows/WSL
and provider-hosted integrations have not been accepted as a support matrix.

```sh
make cli-install
npm --prefix apps/dashboard ci
packages/cli/.venv/bin/forge --help
make cli-check
make cli-smoke
make cli-coverage
```

`make cli-check` runs lint, types, CLI tests, model self-crawl, dashboard/model/CLI
builds and a clean wheel installation smoke test. `make model-check` remains the
separate full model verification suite. Root `make check` still means archived implementation.

Release installation uses both the model and CLI wheels from the same release;
package managers resolve the exact model dependency once these are published.
`python -m pip uninstall forge-workbench-cli` removes the CLI without deleting
customer project data or revoking installation identity; deactivate when retiring an installation. A subscription belongs to the signed-in account. Upgrade with the package manager, then `forge update skills`.

## Named scripts

```text
.forge/scripts/
  cleanup.sh
  check_authentication/
    dev.sh
    staging.sh
  test/
    dev.sh
    integration.sh
  deploy/
    staging.sh
    production.sh
```

```sh
forge run --list
forge run check_authentication --list
forge run check_authentication --dev
forge run cleanup --env staging
forge test --dev
forge deploy --staging
```

The folder selects the operation; the flag selects a filename. Discovery is automatic
and does not require an operation entry. Custom groups use exactly the same resolution
as test/deploy. A single custom script can also be named with `.sh` explicitly.
One selector is allowed. A direct script and same-name directory are ambiguous and
rejected. Built-in options are reserved names. Bare test/deploy lists selectors.

A selector does **not** infer environment: configure `environment` for it in
`.forge/operations.yaml`, or supply `--env`. Deployment requires a target; production
execution uses the selected local script. Provider approvals belong to the deployment tool.
Unknown overrides, malformed manifests and missing dependencies fail before execution.
Scripts are trusted project code running with the invoking user's permissions; this
runner is not a sandbox for untrusted PRs. Do not expose credentials to fork jobs.

## Commands and flags

All commands accept `--help`, `--project <path>`, `--json` and `--verbose`; project is
ignored for account-only commands. `forge --version` prints the installed version.

| Command | Specific arguments/options |
|---|---|
| `login` | `--server <website-origin>`, `--no-browser` |
| `logout` | Revokes the CLI session and clears local login credentials |
| `activate`, `deactivate` | `--headless`, `--token-stdin` |
| `license status` | Shows signed cached lease validity/grace |
| `license refresh` | `--headless`, `--token-stdin` |
| `init [path]` | `--agent codex\|claude` (repeatable), `--dry-run` |
| `launch [cloud]` | `--port <number>`, `--no-browser`; cloud also supports `--build-only`, `--platform linux/amd64\|linux/arm64` |
| `doctor` | Checks local configuration and prerequisites |
| `cloud doctor` | Inspect the already-bound Docker worker, source/auth state, execution location and resource limits |
| `cloud backup` | `--output <new-file> --key-file <private-32-byte-key>`; quiesce an idle worker and encrypt its persistent volume |
| `cloud restore <backup>` | `--key-file <private-32-byte-key>`; restore into a fresh owned volume; `--activate` recovers an absent Docker worker and reconnects Work; `--image <sha256|current>` selects or packages a compatible image |
| `cloud upgrade` | `--image sha256:<immutable-id>`; replace an idle compatible runtime and retain the previous container/data |
| `cloud rollback` | Reactivate the exact retained compatible runtime; refuse incompatible storage or uncertain operations |
| `cloud github-app` | `--app-id <id> --installation-id <id> --private-key <private-PEM>`; configure coordinator-only repository access |
| `status` | `--watch` |
| `check` | `--base <trusted-policy-revision>`; runs `.forge/checks.yaml`, retaining native logs and source identity; native command success alone does not establish connected infrastructure E2E |
| `maintenance status` | Runner heartbeat, incident episodes, captured configuration and review packets |
| `maintenance import-review <project-path>` | Retain a local proposal for dashboard review with `--incident <id>`; imported examples remain separate from running incidents |
| `maintenance run` | Persistent customer-owned foreground runner; `--once` performs one cycle; use the host's native service manager for unattended operation |
| `maintenance mode <target> shared\|isolated` | `--expected-digest <digest>` from maintenance status; compare-and-swap per-target verification deployment mode |
| `maintenance controls` | Optional `--pr <number>`; read authenticated native GitHub branch protection and candidate-specific maintainer review, with unknown access remaining unverified |
| `update skills` | `--agent codex\|claude` (repeatable), `--dry-run` |
| `run [operation]` | Optional `--<selector>`, `--list`, execution flags below |
| `test`, `deploy` | `--<selector>`, `--list`, execution flags below |
| `runs list` | `--state <state>`, `--env <name>`, `--limit <number>` |
| `runs inspect <id>` | `--logs`, mutually exclusive `--watch` / `--wait` |
| `runs cancel <id>` | Request cancellation; acknowledgement is distinct from rollback |
| `evidence import <directory>` | Import external `result.json` and artifacts; optional `--operation test/dev` selects mappings |
| `agent context` | `--task <text>`, repeatable `--scope <reference-or-path>` and `--require-flow <flow-ref>`, `--mode plan\|build\|review`, `--format markdown\|json\|yaml`, `--output <path>` |
| `model export` | `--format json\|yaml\|html`, `--output <path>` |
| `diagnostics` | `--output <path>` (default `forge-diagnostics.json`) |
| `completion bash\|zsh` | Prints a shell script for dynamic selector completion |

Execution flags shared by run/test/deploy:

| Flag | Meaning |
|---|---|
| `--env <name>` | Explicit environment; overrides must be allowed by operation settings |
| `--ref <branch-or-sha>` | Require the selected revision to match the local checkout; never switches branches |
| `--input key=value` | Repeatable unique structured nonsecret input, validated against declared input definitions |
| `--deployment <id>` | Bind evidence to an exact existing deployment |
| `--timeout 30s\|5m\|1h` | Local process deadline; default 30 minutes |
| `--detach` | Persist the run and start a detached supervisor |
| `--request-id <id>` | Return the original run for identical submissions; changed inputs conflict |
| `--dry-run` | Show resolution and invocation digest without running or reserving a job |
| `-- <args>` | Pass literal argument-array entries to Bash, with no shell interpolation |

Completion: `source <(forge completion bash)` or `source <(forge completion zsh)`.
Completion discovers names from the current project; use `--list` when selecting a
project outside the current directory with `--project`.

Exit codes: 0 success/listing/submission acknowledgement; 1 unsuccessful operation or
validation; 2 usage/configuration/service failure; 3 unknown execution state; 124 local
timeout; 130 cancellation/interruption. A queued/running submission with code 0 is not
operation success: use `forge runs inspect <id> --wait` in automation.

## Local dashboard

`forge launch` opens `http://<project-folder>.forge.localhost:<port>` and serves the current working files, including uncommitted changes, on loopback. Folder names are normalized to a lowercase DNS label. The server also accepts `127.0.0.1` and `localhost`; readiness checks use the loopback IP. The retired hosted viewer/`--remote` interface remains unsupported. Use `forge launch cloud` for client-owned remote Work.

## Cloud Work

`forge launch cloud` locates the configured client-owned worker, packages a portable Docker
image and provisions only when absent, starts an existing stopped worker, then opens
`http://127.0.0.1:<available-port>/?page=Work` through pinned SSH. The browser transport is
local; the project, agent and persistent execution state are on the worker. Existing
uncommitted remote work is preserved on reconnect. Closing the connection does not stop it.

Configure nonsecret `.forge/cloud.yaml` once:

```yaml
version: 1
worker: acme-forge
scope: client-docker-context
branch: main # branch to track on the worker
platform: linux/amd64
authority: .forge/scripts/cloud/worker.sh
```

For a private GitHub origin, launch requests a device code inside the worker and shows
GitHub's URL and code in your terminal. Authorize it in your normal browser; interactive
launch waits for verified repository access, then opens Work. `--no-browser` prints the
instructions without opening tabs. Noninteractive/JSON launch returns public pending
progress so automation does not wait for a person. Work shows the same code and offers
**Reconnect GitHub** when authentication expires or access needs repairing. Network
failures remain distinct from authentication rejection. Native GitHub credentials persist
only in the worker home; review GitHub CLI's consent permissions when authorizing.

The project-owned authority uses the client's native deployment tools and credentials.
For an existing authenticated Docker context, its Bash script can delegate to the bundled
reference implementation:

```bash
#!/usr/bin/env bash
set -euo pipefail
exec "${FORGE_PYTHON:-python3}" -m forge_cli.cloud_docker
```

Commit the project before its first onboarding. Ignored/untracked files and local agent
credentials are not transferred. Native agent/Git credentials and application dependencies
remain customer runtime configuration. The image includes Codex and Claude CLIs, not their
login state. Its HTTP server stays private; the authority supplies persistent storage and
reachable authenticated SSH. The reference Docker context authority provisions containers,
not cloud VMs or firewall rules. Other platforms implement the same authority contract.

The worker polls `origin` every 60 seconds using its own native Git credentials and
fast-forwards a clean idle checkout on the configured `branch` (default `main`). Work
shows the worker branch, commit, sync status and last check, with **Check for updates**
for an immediate check. Dirty files (including versioned tickets), active/unresolved
sessions, worker commits and divergent history pause updates with an explanation.
Forge never resets, stashes or discards work. Cloud ticket agents retain separate
`forge/work-<session>` worktrees; their branch is named in session details. Existing
worker images require a deliberate runtime replacement retaining the data volume.

`forge launch cloud --build-only --platform linux/arm64` packages the installed runtime
without deployment or project upload. Authority scripts receive the immutable local image
identity and own pushing/loading it on their target. Worker config changes, lost creation
replies, pending/unknown state, ownership conflicts and foreign ports fail without blindly
creating a replacement. Private identity, request state and SSH keys live in `FORGE_HOME/cloud/`.
See `contracts/execution/cloud-worker.md` in the Forge repository for recovery and limits.

Cloud Work stores ticket edits in durable `.forge/local/work/tickets`, overlaying read-only repository
`.forge/tickets` templates. Saving a ticket does not dirty the model/source checkout. The worker
migrates pre-existing untracked tickets after durable preservation; tracked templates remain intact.
Codex connection/reconnect is available in cloud launch and Work. Credentials remain worker-native.
Cloud ticket execution currently supports Codex in a dedicated unprivileged UID with private coordinator directories, with a 30-minute
wall deadline, bounded output and cancellation. The coordinator imports only committed candidate
objects into fresh Git metadata before publishing. A saved **Allow this cloud task to push a feature
branch and open a draft PR** permission is required; completion never merges/deploys or proves tests.
Source sync and runtime upgrades remain separate operations.

The Docker authority defaults to 2 CPUs, 4 GiB memory and 512 PIDs. These are overall single-customer
worker limits, not hostile multi-tenant isolation. Task processes have outbound network access;
provider firewalls and egress policy remain deployment responsibilities. The private Work API uses
an owner-only Unix socket forwarded over SSH so task code cannot invoke coordinator controls.
Encrypted recovery archives include credentials: keep the external random recovery key separately,
restrict backup access and rehearse restoration on an isolated host. Restore does not replace a live
volume. Pending runtime-operation receipts require native reconciliation before another replacement.


## Scripts, evidence and local execution

See [execution contract](../../contracts/execution/README.md). Forge runs the selected
local Bash script and records exit status and logs. An ordinary script needs no
`result.json`. Exit zero means the process succeeded; it does not prove test coverage,
application health or deployment success. Supplied structured evidence is validated.
Native reports can also be imported with `forge evidence import <directory>` without
Forge launching the producing job. Source identity is producer-reported, not certified.

Run/session JSON metadata, logs, inputs and result artifacts live under ignored `.forge/local/`.
Tickets live in versionable `.forge/tickets/*.json`. See `docs/project-work.md` for migration and archival rules.
The store deduplicates request IDs; it does not own environment/deployment locks.
Secrets and logs remain private; diagnostics exclude them. `runs inspect --logs`
returns a bounded redacted tail. Cancellation stops the owned process group; it does
not promise infrastructure rollback. Provider lifecycle and approval controls remain
in provider tooling. Interrupted legacy runs remain historical records.

Migration: remove retired `executors`, operation `executor`, `mutating`,
`approval_required` and `requires_entitlement` settings after moving any needed
controls into your native scripts/provider. Unsupported configuration is rejected,
not silently interpreted. `--executor`, `--approval`, `runs collect` and `runs reconcile`
are removed. Existing history and evidence are not deleted.

## Project observation scripts

`forge init` installs `.forge/scripts/observe/dev.sh` when no existing observer script
or observer group is present. Re-running init preserves customer edits. Both the
local dashboard's **Check now** button and `forge run observe --dev`
use this project entry point. It invokes the installed CLI's shared HTTP observer;
it does not require the Forge source repository, Node.js, or a model development
virtual environment. The runner and dashboard supply their own Python interpreter.

The observer reads `.forge/containers.yaml`, validates checks against the installed
model schema, and writes private evidence under `.forge/local/deployments/`.
Each script is bound to one environment. The default dev script and observe/dev
operation metadata both select dev. Add staging.sh or production.sh with matching
environment bindings as needed; the dashboard selects the corresponding script
and never falls back to another environment. Failed checks are retained and
return a failed result. The local dashboard schedules explicitly configured environments
using `.forge/settings.json` and runs checks only while its server is running. The default
interval is 60 seconds; configure environments and frequency on the Deployments page.

The local dashboard accepts only explicit same-origin loopback requests for this
fixed script, with bounded requests and serialized execution. Project scripts are
trusted code with the local user's permissions; **Check now** is not a sandbox.
Missing or ambiguous configured scripts reject the check. Hosted viewers never execute local scripts.

## Incident-to-fix maintenance

See the [maintenance operation contract](../../contracts/execution/maintenance.md)
for project configuration, typed observations, connected infrastructure journeys,
native agent CLI invocation and review packets. A missing `.forge/maintenance.yaml`
is disabled. Initialization does not copy Forge's own checks or environments.
The persistent runner is independent of dashboard lifetime; its **shared/isolated**
deployment mode is editable from the Deployments page or CLI. It never falls back
to another environment or automatically merges/deploys to production.

`forge check` records native check results, source stability, configured dependency
rules and required model reviews. Its local command results do not authenticate a
maintainer or establish a complete infrastructure journey. Candidate maintenance
additionally requires actual baseline/candidate deployments, native regression
reports, all configured user-flow steps/services/readbacks and trace artifacts.
Failed, skipped, substituted, missing or materially different infrastructure evidence
cannot produce verified functionality. Changes to acceptance machinery require
maintainer review under native repository controls.

In **Work**, select an incident or retained proposal and open **Review proposal** to read the exact
baseline/candidate diff, changed files, generated tests, native cases and evidence
without leaving the dashboard. Retained snapshots survive temporary worktree and
environment cleanup. Missing or altered evidence is reported as unavailable.
Review links can include `?page=Work&review=<review-id>`. Repository/provider
controls still own merge and deployment approval.


## Project and dashboard behavior

Initialization preserves authored records and uses generic placeholders for unknown
business intent. It installs the canonical Forge guidance, architecture, build, verification and operations skill suite at
`.agents/skills` for Codex or `.claude/skills` for Claude. Managed updates detect local
edits. Canonical skills, templates, contracts and built dashboard assets are bundled at
build time, not maintained as duplicate source trees.

Local launch serves the built dashboard and the canonical `/forge-model.json` endpoint on loopback, checking repository identity before reusing a port. Local operation controls invoke configured repository scripts.

## Commercial integration boundary

See [licensing contract](../../contracts/licensing/README.md). Device pairing and
activation/refresh/deactivation clients require a deployed service and provisioned public
trust keys. No production authority URL or key is invented. Tests use disposable keys
and loopback fixtures; they do not prove real billing or hosted deployment acceptance.

Signed installation lease validity is reported by the license commands. The
retired operation setting `requires_entitlement` is rejected; it must not be used
as an execution or deployment security boundary. Provider permissions and approvals
remain in native tools. The commercial product's final paid-feature boundaries
remain a separate business decision.

## Website accounts and project identity

The marketing website is the sole account authority. First use: `forge login --server https://<account-website>`; subsequent logins reuse it. Use the browser to approve the terminal code with your existing website account. Credentials remain in the OS keychain.

`forge init` creates a local model and does not register a remote project. It preserves existing `.forge/settings.json` identities and authored configuration; `--dry-run` changes no files. Legacy `.forge/project.yaml` is migrated without retaining a competing identity file.

`forge activate` obtains a signed installation lease after account subscription checks. The marketing service must have its signing key configured. Provider/CI service identity provisioning remains separate from human login. See [licensing contract](../../contracts/licensing/README.md).

### Shared agent context

Tickets, incident fixes and continuous repository audits consume the same versioned
`contracts/execution/agent-context.schema.json` packet generated by `forge agent context`.
It binds model records and source identity to affected flows/steps, criteria, mapped
native test sources, architecture review status, authoritative checks and configured
verification environments. `--require-flow` adds an explicit journey obligation.

`blockers` have stable codes, refs, remediation text and a stage. Dispatch blockers
(unknown scope/required flow/review ref, malformed inventory, invalid model) prevent
native agent execution. Missing flow/criterion/test mappings, differing guidance and
outstanding reviews block acceptance; agents can author the missing artifacts.
Exit 1 means dispatch is blocked; exit 0 does **not** mean acceptance or test success.
`context_complete` describes context only. Model assertions never authenticate approval.

Each handoff retains private `context.json`; incident/audit proposals refresh candidate
context and expose its blockers in retained dashboard reviews. Incomplete mappings keep
proposals unverified; architecture review obligations remain open for maintainer review.
Real E2E execution against the exact configured candidate remains separate evidence.

### Production release gates

The reference deployment is a single-customer worker. GitHub OAuth is supported for
an operator-owned Desktop pilot; repository-scoped GitHub App credentials are the
production option when separating operator and worker permissions. Install an App
only after the repository owner has authorized it. App credentials remain outside
task source and task environments.

Before a remote release, run the connected cloud journey against the actual remote
authority, rehearse encrypted recovery and runtime rollback there, and verify native
GitHub branch protections and a maintainer review for the exact candidate. A local
Docker run does not satisfy remote-host acceptance. `forge maintenance controls`
remains blocked when GitHub cannot expose or enforce required protections; upgrading
the GitHub plan is an account-owner action. Do not make a private repository public
or bypass the protected-acceptance check to get a passing status.

Cold-host recovery does not require an old worker or client binding:

```bash
forge cloud restore worker.enc --key-file /private/recovery.key --activate
```

Without `--activate`, restore only extracts a fresh, labelled volume. Activation refuses
an occupied worker name, verifies restored project identity and an idle queue, holds
background automation until the private SSH/Work endpoint is verified, then writes the
new client binding and releases the hold. Native login files remain in the encrypted
volume; expired provider credentials still require reconnect in Work.

The pinned backup image is transported to the configured Docker context when available
locally. If that image is unavailable on a cold host, add `--image current` to package
and transport the installed Forge runtime automatically. `--image sha256:...` also
selects an explicitly available compatible image. Activation requires the recovery
startup hold; the CLI never silently changes the backup runtime.
After an SSH interruption, repeat the same restore command to resume the recorded
activation. A partial/uncertain extraction is retained and refused rather than replayed;
inspect the private `recovery-operation.json` and retained volume before reconciling it.
After successful activation, use `forge launch cloud` for ordinary reconnects.

Docker Desktop pauses with host suspension. Keep the host awake for Desktop acceptance
and use a dedicated remote host for an unattended production maintainer. A successful
Desktop journey is not evidence that work continues while the laptop is asleep.
