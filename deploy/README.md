# Deploying Forge itself

- `dashboard/`: customer self-hosting bootstrap/configuration assets for Forge Dashboard.
- `worker/`: portable Docker worker runtime for client-owned deployment authorities and SSH Work access.
- `marketing/`: static GitHub Pages website and GitHub Releases publication instructions.

These deploy Forge applications. Customer application integration examples belong in `recipes/`; repository build/release tooling belongs in `scripts/`. Secrets remain outside Git. No infrastructure is provisioned by this scaffold.

The public website is [hosted on GitHub Pages](https://greyflames07.github.io/forge/).
See [release and website operations](marketing/README.md). It has no account, billing,
database or production Node service to deploy. `forge launch` serves a repository's
local dashboard; `worker/` is the optional private execution target.
