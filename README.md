# Forge

Forge is an MIT-licensed software lifecycle workbench that runs on your infrastructure.
It includes the CLI, local dashboard, model engine and coding-agent skills, with no
Forge account, activation or subscription.

[Website](https://greyflames07.github.io/forge/) · [Installation guide](https://greyflames07.github.io/forge/get-started/) · [Current release](https://github.com/GreyFlames07/forge/releases/latest)

## Install

On macOS or glibc Linux, on ARM64 or x86_64:

```sh
bash -o pipefail -c 'curl -fsSL https://greyflames07.github.io/forge/install.sh | sh'
```

The native bundle includes Python, the dashboard, skills, `forge` and `forge-model`.
Open a new terminal, enter your repository, then run:

```sh
forge init
forge doctor
forge launch
```

Use `forge upgrade` to update and `forge uninstall` to remove the managed application.
Project files, agent skills, credentials and remote workers are preserved.

The current distribution is the native bundle on GitHub Releases. The former `ai-forge-cli` PyPI distribution and pre-4.0 releases belong to the
[archived implementation](legacy/README.md). The similarly named `forge-ai-cli`
PyPI package points to a different repository. Neither is the customer install path.
The Python projects under `packages/` are maintained build components, not separate
customer package installations.

## Products

| Path | Responsibility |
|---|---|
| `packages/model/` | Architecture/data models, annotations, extraction, validation and versioned evidence contracts |
| `packages/cli/` | CLI, script runner, project lifecycle and agent handoffs |
| `skills/` | Forge coding-agent skills; agents maintain model and docs alongside code |
| `apps/dashboard/` | Local dashboard interface and project inspection controls |
| `apps/marketing/` | Static GitHub Pages website and GitHub Releases installer distribution |
| `recipes/` | Customer CLI/workflow templates adapted into `.forge/scripts/` |
| `contracts/` | Shared execution interfaces and historical commercial contracts; model schemas remain in `packages/model/schemas/` |
| `deploy/` | Deployment assets for Forge Dashboard and Marketing themselves |
| `examples/` | Generic projects for hands-on development |
| `tests/` | Cross-product acceptance and compatibility tests |
| `scripts/` | Repository development and release tooling |
| `legacy/` | Previous implementation, tests, skills, packaging, docs and archived workflows |

Start with the [current onboarding gates](.forge/knowledge/onboarding-readiness.md) and
[product plan](docs/product-plan.md). The [business review](docs/business-review.md)
preserves historical commercial assumptions superseded by the open-source release. Ostire is the customer acceptance target after
Forge-side checks and clean-install verification; development uses isolated examples.

## Packaging and customer workspace

The CLI distribution bundles `packages/cli/`, the model engine and schemas from `packages/model/`, project templates and canonical `skills/` resources. Source directories are development boundaries, not a requirement for separately published packages. Build outputs are generated; do not hand-maintain resource copies.

Customer models, configuration, knowledge, outcomes and operation scripts live under `.forge/`, with scripts in `.forge/scripts/` and their manifest in `.forge/operations.yaml`. Local generated state is ignored under `.forge/local/`. Agent skill discovery paths and CI workflow paths follow their respective platforms.

The CLI distribution includes the local dashboard assets. Run `forge launch` from a repository to open its dashboard on loopback. `apps/marketing/` generates the static GitHub Pages website and installer, with native bundles on GitHub Releases. No production Node server, accounts, subscriptions, Supabase, Stripe or database is required. Retained commercial modules are inactive history. The detailed [repository and packaging layout](docs/product-plan.md#repository-layout) contains historical product plans.

## Development

Run `make help` and see each product README for current status. Product runtime code does not import the archived implementation; reuse must be explicit, tested extraction.

Prepare the contributor environments and validate the current product:

```sh
make model-install
make cli-install
npm --prefix apps/dashboard ci
npm --prefix apps/marketing ci
make check
```

`make check` / `make product-check` run the authoritative product inventory in
`.forge/checks.yaml`. `make lint`, `make typecheck`, `make test`, `make build`,
`make verify-package` and `make smoke-init` also target maintained products.
The full inventory also requires Bash, a running Docker daemon, OpenSSH and
Playwright Chromium for both apps (`npm --prefix apps/dashboard exec -- playwright
install` and the equivalent command for `apps/marketing`). Native installers do not
require this contributor toolchain.

Archived validation requires explicit `make legacy-install` / `make legacy-check`;
see [legacy guidance](legacy/README.md). Local checks do not publish distributions.

Separate GitHub workflows validate the product model, CLI, dashboard and marketing application. The release workflow verifies and publishes native bundles, then refreshes GitHub Pages.
See [release operations](deploy/marketing/README.md). Run local checks before a single
consolidated CI cycle; resume only unfinished jobs when the source is unchanged.

## Simplified runtime

The local dashboard uses the CLI's loopback server and reads the current repository's
working files. The model engine is a shared library; build/release scripts are
development tooling. Cloud dashboard sources are deferred in
[`future-updates/cloud-dashboard`](future-updates/cloud-dashboard/README.md).
See [dashboard deployment](deploy/dashboard/README.md).

## Open-source direction

Forge does not require login, activation or paid entitlements. Install from the website, initialize a repository, and launch the local dashboard. `forge upgrade` and `forge uninstall` manage website-installed runtimes while preserving project data. Third-party agent and infrastructure credentials remain your responsibility.

## Licence

Forge is distributed under the [MIT licence](LICENSE). Third-party components retain their own licences and notices.
