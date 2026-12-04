# Dashboard deployment

The same React UI reads a live local directory or a GitHub source branch. There is
no publishing workflow, manifest, or dedicated model branch.

## Local development and installed CLI

Run `make cli-install`, `npm --prefix apps/dashboard ci`, then `make dashboard-dev`.
Vite proxies model/test/monitoring requests to the packaged CLI server. Set
`FORGE_MODEL_ROOT` to choose another local project. Builds contain UI assets only.
Installed users run `forge launch --local`; each refresh reads current working files,
including uncommitted changes. Navigation reuses the last response until refresh.

## Cloud backend

Build and run from the repository root:

```sh
make cli-install
npm --prefix apps/dashboard ci
npm --prefix apps/dashboard run build:hosted
npm --prefix apps/dashboard run build:server
FORGE_MODEL_PYTHON="$PWD/packages/cli/.venv/bin/python" npm --prefix apps/dashboard run start:hosted
```

The Node backend listens on loopback port 4180 by default. It serves the frontend,
GitHub OAuth and `/api/model?repository=OWNER/REPO&ref=main` from one origin. Set
`PORT` and `HOST` for your hosting platform; terminate HTTPS at your ingress. There
is no separate auth deployment. Python runs the existing shared model library.

For private repositories, register a GitHub App with Contents, Pull requests, Checks and Commit statuses: read and configure
these server environment variables:

- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- `STATE_SECRET` (at least 32 random characters)
- `AUTH_ORIGIN` and `DASHBOARD_ORIGIN` (the same public HTTPS origin)

The callback is `/auth/github/callback`. The existing
`scripts/register_dashboard_app.py` can prepare App registration. Public repository
viewing works without OAuth. Keep secrets outside builds and version control.

Select OWNER/REPO and the source branch in the dashboard, or use
`forge launch --remote https://your-viewer.example` from a project with a GitHub
origin. Every model request resolves the branch, checks access through GitHub and
reads one exact commit. Refresh obtains the latest branch head. The response includes
source previews and validation findings, including incomplete models.

Repository code is never executed. The current reader uses Git tree/blob responses,
checks blob hashes and bounds the selected file set to 128 MiB and 20,000 files. Symlinks, submodules, `.git`
and `.forge/local` are not imported. Each read has a 60-second process deadline;
two compilations can run concurrently. Temporary files are removed after exit,
including timeouts. Credentials travel in the Authorization header and process stdin;
they are not saved, logged or placed in URLs. The backend retains the current branch model and file contents, including private
source, in a restricted SQLite cache under `FORGE_DATA_DIR` (default `~/.forge-cloud`).
Every request checks branch access with GitHub before cache reuse. The operator must
protect this directory, define retention/deletion and include it in privacy disclosures.
Compiled branch reads lack Git history and workstation test/deployment evidence.

Build a deployment image with:

```sh
docker build -f deploy/dashboard/Dockerfile -t forge-dashboard .
docker run --rm -p 4180:4180 -v forge-dashboard-data:/data --env-file /secure/path/dashboard.env forge-dashboard
```

Deployment requires your hosting environment and GitHub App configuration. Building
the image or passing fixture tests does not claim those external services are live.

## Migration

`forge publish` and publishing options on `forge init` are retired. Replace old
viewer links with `?provider=github&repository=OWNER/REPO&ref=SOURCE_BRANCH`. Remove
`manifest=manifest.json`. After switching, remove the old generated
`.github/workflows/forge-model.yml`, `.forge/publishing.json`, and
`.forge/scripts/forge_publish.py` through normal repository review. The CLI leaves
existing customer files and remote branches untouched. Old snapshot branches may
be retained as history, but are no longer read.

## Verification

`make dashboard-check` runs frontend, real local API, incremental model-reader and browser
checks. `npm --prefix apps/dashboard run build:server` packages the cloud backend.
GitHub fixture tests verify revision binding, blob integrity and transactional cache boundaries without live
credentials. GitHub's [branch API](https://docs.github.com/en/rest/branches/branches#get-a-branch)
and [Git tree API](https://docs.github.com/en/rest/git/trees)
are the external read interfaces.

### Persistent model and work data

Mount a private persistent volume at `/data` (`FORGE_DATA_DIR`). The backend keeps
one current model plus source/annotation caches per repository/branch and a separate
work database per repository. Every request still checks current GitHub access;
caching never grants access. See [project work](../../docs/project-work.md) for
connector setup, ticket persistence, evidence and deployment limits. The image now
includes the shared workbench package for ticket contracts; it never launches a
coding agent or customer script in the cloud.
