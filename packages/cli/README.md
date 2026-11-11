# Forge V4 CLI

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
customer project data or revoking installation identity; deactivate when retiring an installation. Seats belong to organisation members, not installations. Upgrade with the package manager, then `forge update skills`.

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
| `login` | `--org <UUID>`, `--server <website-origin>`, `--no-browser` |
| `logout` | Revokes the CLI session and clears local login credentials |
| `activate`, `deactivate` | `--org <UUID>`, `--headless`, `--token-stdin` |
| `license status` | Shows signed cached lease validity/grace |
| `license refresh` | `--headless`, `--token-stdin` |
| `init [path]` | `--agent codex\|claude` (repeatable), `--dashboard <url>`, `--dry-run`, `--org <UUID>`, `--project-id <UUID>`, `--name <name>`, `--offline` |
| `launch` | Mutually exclusive `--local` / `--remote <url>`, `--port <number>`, `--no-browser` |
| `doctor` | `--remote` |
| `status` | `--watch` |
| `update skills` | `--agent codex\|claude` (repeatable), `--dry-run` |
| `run [operation]` | Optional `--<selector>`, `--list`, execution flags below |
| `test`, `deploy` | `--<selector>`, `--list`, execution flags below |
| `runs list` | `--state <state>`, `--env <name>`, `--limit <number>` |
| `runs inspect <id>` | `--logs`, mutually exclusive `--watch` / `--wait` |
| `runs cancel <id>` | Request cancellation; acknowledgement is distinct from rollback |
| `evidence import <directory>` | Import external `result.json` and artifacts; optional `--operation test/dev` selects mappings |
| `agent context` | `--task <text>`, repeatable `--scope <reference-or-path>`, `--mode plan\|build\|review`, `--format markdown\|json\|yaml`, `--output <path>` |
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

## GitHub branch viewing

`forge launch --local` serves current working files, including uncommitted changes.
`forge launch --remote https://viewer.example` opens the GitHub `origin` repository
and current source branch. Alternatively select OWNER/REPO and a source branch in
the hosted dashboard. Refresh reads that branch again. Private repositories require
GitHub sign-in through the same cloud backend. The shared model engine compiles source
files as data; repository scripts are never executed by cloud viewing.

No publishing command, workflow, dedicated branch or generated manifest is required.
Existing customer publishing files are not automatically deleted: after migrating,
remove the old workflow/config/helper through normal repository review. Old snapshot
branches can be retained for history; they are not used by the new viewer.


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
return a failed result. Checks run only on explicit request; Forge has no monitoring scheduler.
Old monitoring schedule settings are inert and may be removed from settings.json.

The local dashboard accepts only explicit same-origin loopback requests for this
fixed script, with bounded requests and serialized execution. Project scripts are
trusted code with the local user's permissions; **Check now** is not a sandbox.
Missing or ambiguous configured scripts reject the check. Hosted viewers never execute local scripts.

## Project and dashboard behavior

Initialization preserves authored records and uses generic placeholders for unknown
business intent. It installs the canonical Forge guidance, architecture, build, verification and operations skill suite at
`.agents/skills` for Codex or `.claude/skills` for Claude. Managed updates detect local
edits. Canonical skills, templates, contracts and built dashboard assets are bundled at
build time, not maintained as duplicate source trees.

The existing dashboard is a UI prototype. Local launch serves that built UI and the
canonical `/forge-model.json` endpoint (including bounded source previews and deployment evidence)
on loopback, checking project identity
before reusing a port. It does not implement hosted multiuser execution controls.
Hosted launch resolves GitHub origin and the current branch locally. Repository access
is checked by GitHub on each cloud model request; launch itself does not prove access.
`doctor --remote` checks the configured backend's `/api/health` endpoint.

## Commercial integration boundary

See [licensing contract](../../contracts/licensing/README.md). Device pairing and
activation/refresh/deactivation clients require a deployed service and provisioned public
trust keys. No production authority URL or key is invented. Tests use disposable keys
and loopback fixtures; they do not prove real billing or hosted deployment acceptance.

Operations declaring `requires_entitlement: true` check their cached signed lease before
new execution. The commercial product's final paid-feature boundaries remain a separate
business decision. Status, export, cancellation and reconciliation remain available.

## Website accounts and project identity

The marketing website is the sole account authority. First use: `forge login --server https://<account-website>`; subsequent logins reuse it. Use the browser to approve the terminal code with your existing website account. Credentials remain in the OS keychain.

`forge init --org <UUID> --name <name>` registers a project; `forge init --project-id <UUID>` links an existing accessible project. Repeated calls verify the committed binding rather than creating duplicates. `.forge/settings.json` contains `version`, backend `projectId`, and a model descriptor. Commit it; never put credentials in it. Legacy `.forge/project.yaml` is migrated without retaining a competing identity file.

`forge init --offline` creates an unregistered local model. It can later be registered by running init while signed in. `--dry-run` changes neither local files nor backend state. UUID access is always verified server-side; copying a binding into a fork does not grant access.

`forge activate --org <UUID>` obtains a signed installation lease after paid-seat and membership checks. The marketing service must have its signing key configured. Provider/CI service identity provisioning remains separate from human login. See [licensing contract](../../contracts/licensing/README.md).
