# Forge V4

Forge is a customer-owned software lifecycle workbench in development for its first public release. See each product README for implementation status and verification boundaries. Internal archived implementation is preserved under `legacy/`.

## Products

| Path | Responsibility |
|---|---|
| `packages/model/` | Architecture/data models, annotations, extraction, validation and versioned evidence contracts |
| `packages/cli/` | CLI, script runner, project lifecycle and agent handoffs |
| `skills/` | V4 coding-agent skills; agents maintain model and docs alongside code |
| `apps/dashboard/` | Local dashboard interface and project inspection controls |
| `apps/marketing/` | Marketing, accounts, billing, entitlements and distribution (see local MVP note below) |
| `recipes/` | Customer CLI/workflow templates adapted into `.forge/scripts/` |
| `contracts/` | Shared execution and licensing interfaces; model schemas remain in `packages/model/schemas/` |
| `deploy/` | Deployment assets for Forge Dashboard and Marketing themselves |
| `examples/` | Generic projects for hands-on development |
| `tests/` | Cross-product acceptance and compatibility tests |
| `scripts/` | Repository development and release tooling |
| `legacy/` | Previous implementation, tests, skills, packaging, docs and archived workflows |

Start with the [product checklists](docs/v4-product-plan.md#product-checklists). The [business review](docs/v4-business-review.md) records commercial assumptions. Ostire is reserved for final fresh-customer acceptance after all products work.

## Packaging and customer workspace

The CLI distribution bundles `packages/cli/`, the model engine and schemas from `packages/model/`, project templates and canonical `skills/` resources. Source directories are development boundaries, not a requirement for separately published packages. Build outputs are generated; do not hand-maintain resource copies.

Customer models, configuration, knowledge, outcomes and operation scripts live under `.forge/`, with scripts in `.forge/scripts/` and their manifest in `.forge/operations.yaml`. Local generated state is ignored under `.forge/local/`. Agent skill discovery paths and CI workflow paths follow their respective platforms.

The CLI distribution includes the local dashboard assets. Run `forge launch` from a repository to open its dashboard on loopback. `apps/marketing/` contains the existing account and billing implementation; subscriptions and CLI installations are owned by individual accounts. The detailed [repository and packaging layout](docs/v4-product-plan.md#repository-layout) contains historical product plans.

## Development

Run `make help` and see each product README for current status. Product runtime code does not import the archived implementation; reuse must be explicit, tested extraction.

To validate the retained implementation:

```sh
make legacy-install
make legacy-check
```

The familiar `make lint`, `make typecheck`, `make test`, `make compile`, `make build`, `make verify-package`, `make smoke-init` and `make check` currently forward to the archived implementation and print that scope. The product model has dedicated `make model-install` and `make model-check` targets; see [its README](packages/model/README.md). No product distribution is published by these checks.

Separate GitHub workflows validate the product model, CLI, dashboard and marketing application. Release packaging is prepared by the release workflow; publication and provider deployment still require their own configuration and review.

## Simplified runtime

The local dashboard uses the CLI's loopback server and reads the current repository's
working files. The model engine is a shared library; build/release scripts are
development tooling. Cloud dashboard sources are deferred in
[`future-updates/cloud-dashboard`](future-updates/cloud-dashboard/README.md).
See [dashboard deployment](deploy/dashboard/README.md).
