# Local dashboard

Run `make cli-install`, `npm --prefix apps/dashboard ci`, and `make dashboard-dev` for development. Installed users run `forge launch`. The local service reads the configured project’s working files and exposes local test, monitoring and ticket operations on loopback.

The cloud dashboard and its deployment assets are deferred under `future-updates/cloud-dashboard`. That historical hosted-viewer/connector interface remains unsupported. The separate portable worker path is now `forge launch cloud`; see [worker deployment](../worker/README.md). No customer data, credentials or deployed infrastructure are migrated or deleted by this change.

The dashboard can schedule configured observation environments using the interval in
`.forge/settings.json` (60 seconds by default). Choose environments and frequency on
the Deployments page. Checks run only while the local dashboard server is running;
the latest saved observation and its freshness remain visible after a restart.

The dashboard binds to loopback. Local operation requests require the dashboard's
same-origin host and an explicit JSON request header. Responses forbid framing to
reduce clickjacking risk. These controls protect against ordinary cross-origin
browser requests; software already running as the same local user can still access
the repository and its scripts. Run only scripts and repositories you trust.
