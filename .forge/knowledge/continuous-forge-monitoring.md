---
id: continuous_forge_monitoring
name: Continuous Forge repository monitoring
kind: runbook
relates_to:
- code:monitor_forge_repository
- code:supervise_maintenance_runner
- requirement:maintenance_repository_audits
---
# Continuous local monitoring

`forge maintenance run` invokes Forge's explicitly configured project controller,
`maintain/forge`, through the ordinary source-bound operation runner. The workstation's
LaunchAgent owns restart and login startup. Closing the dashboard does not stop it.
This local service runs while the account is logged in and the Mac is awake; it does
not provide remote/cloud coverage during sleep or logout.

Authoritative settings:

- `.forge/maintenance.yaml`: enabled flag, 600-second cycle interval, controller binding.
- `.forge/self-monitor.json`: six-hour audit interval, at most two agent attempts per UTC
  day, three pending monitor proposals, twenty retained jobs, twenty-minute native-agent
  deadline, and check IDs from `.forge/checks.yaml`.
- `.forge/operations.yaml`: controller environment, requirements and two-hour timeout.

A cycle runs the configured native check inventory even when an audit is deferred.
Cycles serialize: a long audit/check cycle finishes before the next ten-minute wait.
The controller may seek an additional real issue even if existing checks pass. Known
open review findings are provided to the agent so it does not propose them again.
Changed source with a pending/blocked/uncertain audit is not automatically redispatched.
A clean/no-finding audit can run again after the cooldown, within the daily budget.

Source snapshots include actual tracked and nonignored files, never operator Git
history/index changes or ignored local data. Credential filenames and external source
symlinks are rejected. Automatic maintenance is explicitly disabled in both audit
installations to prevent recursive services; that override is recorded. Baseline and
candidate use separate installed CLI/model environments. Existing native Node libraries
are reused through symlinks and must not be modified. This is process/source isolation,
not a security sandbox for untrusted repository code.

The agent leaves a private `.forge/local/maintenance-audit.json` finding/regression
manifest. Selectors are validated native pytest/Vitest tests, never arbitrary shell
commands. The same new test harness runs against baseline and candidate implementations.
Baseline assertion failure, matching test identities, candidate passes, source stability,
and selected trusted checks are required for `awaiting_review`; other evidence remains
`unverified` or blocked. Existing CI, schemas, policies, dispatchers, build/check commands
and migrations are protected. Model reviews and production/recovery acceptance remain
separate obligations; local evidence never grants merge or deployment authority.

State and evidence remain in `.forge/local/self-monitor/`; proposals and incidents use
normal `.forge/local/maintenance/` JSON records and appear on Dashboard → Deployments →
Maintenance. Raw native-agent sessions remain private. Dispatch reservations are written
before agent startup. An uncertain interrupted attempt blocks replay until a maintainer
inspects it; restarting the service is not approval to rerun it. Retention/disk limits
stop new audits rather than deleting unresolved source or evidence.

## Operations

Prepare and authorize the dedicated macOS launcher, then install startup:

```sh
packages/cli/.venv/bin/python scripts/forge_monitor_service.py prepare
packages/cli/.venv/bin/python scripts/forge_monitor_service.py authorize
# Select this Forge checkout in the native folder chooser, then:
packages/cli/.venv/bin/python scripts/forge_monitor_service.py install
```

The launcher is a locally compiled, identified app in `~/Applications/Forge Monitor
<checkout-hash>.app`. It retains the explicitly selected project-folder bookmark
under `~/Library/Application Support/ForgeMonitor/`. It does not grant a system
shell Full Disk Access or edit macOS privacy databases. The installer verifies
actual CLI access from a fresh **launchd** probe before handing over the working
session runner. A probe failure leaves that runner undisturbed. The app and its
bookmark retain scope across service restarts; revoked access requires reauthorization.
Source: `deploy/monitor/ForgeMonitor.swift`; native code is checked by the Swift compiler.

The installed login service launches the app binary outside protected Documents;
the app holds the selected-folder access for its child public maintenance CLI.
An app-source update may require a fresh authorization. Identical builds are not
needlessly re-signed. The GUI login domain owns startup/restart, not the dashboard.

Inspect:

```sh
packages/cli/.venv/bin/forge maintenance status --json
packages/cli/.venv/bin/python scripts/forge_monitor_service.py status
```

Pause: set `enabled` to `false` in `.forge/maintenance.yaml`. A running native agent
notices this through its heartbeat and stops; verification already executing has a
bounded command timeout. Resume by setting it to `true`. Stop and remove login startup:

```sh
packages/cli/.venv/bin/python scripts/forge_monitor_service.py uninstall
```

Service logs: `~/Library/Logs/Forge/dev.forge.maintenance.<checkout-hash>/`.
Native operation and audit artifacts remain in `.forge/local/`.
The controller's run history includes `monitor.json`; its events report check failures,
audit state and source revision. A stopped heartbeat is unknown, not proof of health.
Review and merge fixes through repository controls. Nothing automatically merges,
pushes, deploys, edits the operator source, or acts on production services.
