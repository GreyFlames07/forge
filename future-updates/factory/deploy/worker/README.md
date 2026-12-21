# Portable Forge worker

`forge launch cloud --build-only --platform linux/amd64` packages the installed Forge
runtime using this canonical Dockerfile. Resources are copied into release wheels at
build time. Customer source, Git history and credentials are not Docker build context.
The runtime supports Linux amd64/arm64 targets explicitly; cloud platforms without SSH
need a compatible gateway/deployment authority.

`forge launch cloud` uses `.forge/cloud.yaml` and a project-owned deployment authority.
It locates an owned worker before building, creates only after confirmed absence, starts
stopped resources without replacement, onboards a committed Git bundle over SSH, verifies
worker/repository identity and opens Work. Once connected, data and processes live on the
worker. The persistent volume is `/var/lib/forge`; only SSH port 2222 is published, while
HTTP remains bound to container loopback port 4174. The dashboard and maintenance runner
execute as the unprivileged `forge` user. A root supervisor manages SSH and service lifecycle.

Use the ready reference `recipes/cloud/docker-worker.sh` against a selected authenticated
Docker context, or implement the [deployment authority protocol](../../contracts/execution/cloud-worker.md)
with the client's native provider tools. That authority owns registry transfer, networking,
firewall policy, storage, quotas, cleanup, native credentials and resource ownership. Forge
must not guess an account or region. There is no mandatory Forge-operated project service.

Native Codex/Claude login, repository publication credentials and project-specific build/test
dependencies are separate runtime setup. Keep them in approved secret mounts or persistent
native credential stores, never image layers or source configuration. No live agent API
session is implied by installing either CLI. The default worker does not receive the host
Docker socket or cloud credentials. Maintenance is active only when the project configures it.

Run `forge test --cloud` in the Forge repository for the connected public-CLI, real-Docker,
real-SSH browser journey. It uses disposable owned projects/containers/volumes, verifies
concurrent provisioning, ticket readbacks, reconnect/restart and denied SSH authentication,
and discloses that local Docker substitutes for a client cloud deployment authority.

The supervisor also runs the Git synchronization service every 60 seconds. Configure
`branch` (default `main`) in `.forge/cloud.yaml` and supply worker-native Git access to
`origin`. Work shows actual branch/commit and last-fetched state. Only idle clean matching
checkouts fast-forward; dirty versioned tickets, agent leases and unresolved sessions
pause updates. Task worktrees and local-only commits are retained for review. See the
checkout synchronization section in the authority contract for recovery and limitations.
