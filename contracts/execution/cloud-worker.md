# Portable cloud worker and deployment authority

`forge launch cloud` delegates infrastructure lifecycle to a trusted project-owned Bash
script. It does not select a cloud provider or take over the client's deployment authority.
A compatible target runs Linux Docker/OCI workloads, persistent storage and SSH; platforms
that cannot expose SSH need a gateway/authority implementation, not a silent HTTP fallback.

## Configuration

```yaml
# .forge/cloud.yaml (nonsecret project configuration)
version: 1
worker: acme-forge
scope: client-docker-context
branch: main # branch to track on the worker
platform: linux/amd64 # or linux/arm64, explicitly matching the target
authority: .forge/scripts/cloud/worker.sh
```

The `authority` script must resolve beneath
`.forge/scripts/` without symlinks. No credentials belong in this file. The supplied
`recipes/cloud/docker-worker.sh` selects the existing authenticated Docker context named
by `scope`. Copy it into the project's configured authority path and commit the project
before first onboarding. Other native deployment tools implement the same protocol.

Existing local launch stays `forge launch`. Cloud launch supports `--no-browser`, an
optional local `--port`, and `--build-only --platform linux/amd64|linux/arm64` for image
packaging without any deployment. No domain or public dashboard listener is needed.

## Authority protocol

The script receives one JSON object on stdin. Stdout is one observation matching
`cloud-worker.schema.json`; native logs go to stderr. The invoking user's native cloud
credentials remain in the client environment. `FORGE_PYTHON` identifies the installed
Forge interpreter for the bundled Docker authority helper.

Request fields are `schema_version: 1.0.0`, `action`, `worker_id`, `repository_id`,
`scope`, `request_id`, `ssh_public_key`, and `image` (null before packaging).
`image` contains local Docker `reference`, immutable `id`, `platform`, runtime content
digest and Forge version. `start` additionally names the bound `resource_id`.

- `inspect`: read actual native state. Return `absent` only after a successful authoritative
  lookup; access errors, timeouts or pending operations must not become absence.
- `provision`: transport/publish the packaged image and atomically create one worker by
  worker ID. Return the existing owned resource if another client won allocation. Pass
  `FORGE_WORKER_ID`, `FORGE_REPOSITORY_ID` and the public `FORGE_SSH_PUBLIC_KEY` to the
  container. Never publish its HTTP port. Mount persistent data at `/var/lib/forge`.
- `start`: restart the exact immutable resource passed by the client, preserving its volume.

An observation always echoes worker/repository identity and state. Running observations
include the full immutable resource ID and `ssh: {host, port, host_key}`. The SSH host key
is read from the actual resource via the authenticated deployment authority; Forge never
turns off host-key checking or trusts `ssh-keyscan` output from an unauthenticated host.
The image supplies user `forge`, SSH port 2222 and a private HTTP listener on port 4174.
SSH endpoints currently use DNS or IPv4 addresses. Unknown/pending resources block launch.

The Docker reference authority uses an explicit Docker context, ownership-labelled
containers and volumes, native image save/load transport and SSH-only port publication.
For local Unix-socket contexts it publishes SSH on loopback. Remote contexts publish the
SSH port on the target host; the client's deployment/network authority must restrict
reachability appropriately. It does not create a cloud VM, a public firewall rule or a
registry account. It never deletes unrelated containers or volumes.

## State, onboarding and credentials

Private client state, SSH key, pinned host key and logs live under `FORGE_HOME/cloud/`.
A worker's initial authority/configuration intent and resource ID are retained. Changed
intent or a missing/replaced bound worker blocks automatic replacement. Before provision,
Forge saves a request ID and the image identity. If a reply is lost, another launch first
locates the resource. If absence persists while creation is uncertain, inspect the native
request/resource before clearing the private `worker.json` intent; do not delete the
persistent volume as a retry mechanism.

Project onboarding runs over authenticated SSH after verifying worker identity. It sends
a bounded Git bundle of committed history, not the working tree or a copy of local agent
credentials. Committed secrets are still committed data; this is not a secret scanner.
Existing remote project files, tickets and agent changes are never overwritten on launch.
The initial remote branch is `main` at the submitted commit. Credential-bearing repository
origins are omitted. Publication still needs separately configured native Git credentials.

The container supervises SSH, an unprivileged dashboard and the existing maintenance
runner. SSH host identity, source, tickets, logs, evidence and agent home survive container
restart on the volume. No Docker socket is mounted inside the worker. Native coding-agent
credentials/permissions and project dependencies must be supplied through the customer's
runtime setup or approved secret mounts. Bundled Codex/Claude installation is not a claim
that either is authenticated. Maintenance remains disabled unless configured by the project.
Closing a browser, CLI or SSH tunnel does not stop the worker. Explicit provider operations
own stopping/deleting infrastructure and retaining its data.

## Checkout synchronization

The persistent worker checks `origin` every 60 seconds using its native Git credentials.
`branch` in `.forge/cloud.yaml` selects the tracked branch (default `main`); first onboarding
checks out that branch at the submitted commit. Pushing locally updates the Git remote;
worker polling then fetches that branch. No client filesystem synchronization is involved.
Work displays the actual worker branch, commit, uncommitted changes, last check and sync
state. **Check for updates** requests the same guarded operation immediately. Without a
configured origin or worker Git access it reports the gap; it does not copy local credentials.

Only a clean, idle checkout on the configured branch fast-forwards. Untracked files and
staged changes count as dirty. Active agent leases and queued/running/unresolved ticket
sessions pause updates. Local commits ahead of the remote, force-push divergence, a different
branch, failed fetches and detached HEAD require explicit reconciliation. Forge never resets,
stashes, discards files or merges divergent histories. Versioned ticket edits are worker changes,
so commit/reconcile those deliberately before automatic updates can resume.
Automatic fast-forwards explicitly disable Git auto-stashing and overwriting ignored files;
an incoming tracked path colliding with an ignored worker file blocks the update.

Cloud ticket agents run in retained `.forge/local/agent-worktrees/<session>` Git worktrees
on generated `forge/work-<session>` branches. Session logs/context remain on the main worker;
the agent's detail names its task branch. Main checkout updates stay paused during native
agent work, including maintenance agents. No automatic task merge, push or branch deletion
is performed. Existing worker images need a deliberate runtime replacement to gain this
service; restarting an older image does not upgrade Forge. The persistent data volume must
be retained. Local `forge launch` reports its checkout but does not auto-fetch or update it.

## GitHub device sign-in

New worker images include GitHub CLI. `forge launch cloud` checks repository access on
that worker. A private `github.com` origin requiring credentials starts native
`gh auth login --web`; Forge displays GitHub's URL and device code in the client terminal
and opens the client's browser unless `--no-browser` is set. Interactive terminals wait
for authorization and repository verification before opening Work. Noninteractive runs
return public pending details in the `github` result; stdout remains valid JSON with
`--json`, while progress goes to stderr. Work can continue the same pending attempt.

Work offers **Reconnect GitHub**, displays the code and **Open GitHub**, and polls for
completion. Requests share one bounded attempt. The application expires attempts after
ten minutes, and GitHub may expire them sooner. Denial, insufficient repository access,
network problems and changed origins remain explicit states. A successful login configures
GitHub's native credential helper, verifies access to the configured repository and requests
the existing guarded synchronization operation. A failing fetch does not discard files.

Only same-origin protected cloud requests can start login. URL/repository/credentials are
never accepted from browser payloads. The verification destination is fixed to
`https://github.com/login/device`; only public code/progress leave the worker. Raw native
output and tokens are not published in Work or launcher JSON. GitHub CLI credentials stay
in the worker's native persistent home and follow GitHub CLI's storage/permission behavior;
this is user-authorized OAuth, not a read-only deploy key restricted to one repository.
Review GitHub's consent page for actual granted access. Closing a client does not stop the
worker's pending login, but worker shutdown cancels its owned process. Expired requests
need a fresh reconnect; they are not silently replayed. Non-GitHub/enterprise remotes keep
native authentication. If an SSH GitHub origin fails authentication, explicit device login
switches that same repository origin to HTTPS after authorization so the native helper works.

Existing images without the advertised `github_device_login` capability need a deliberate
runtime update retaining their data volume; cloud launch does not replace them to add login.
