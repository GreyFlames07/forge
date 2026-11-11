# Forge V4

Forge is a customer-owned software lifecycle workbench in development for its first public release. See each product README for implementation status and verification boundaries. Internal archived implementation is preserved under `legacy/`.

## Products

| Path | Responsibility |
|---|---|
| `packages/model/` | Architecture/data models, annotations, extraction, validation and versioned evidence contracts |
| `packages/cli/` | CLI, script runner, project lifecycle and agent handoffs |
| `skills/` | V4 coding-agent skills; agents maintain model and docs alongside code |
| `apps/dashboard/` | Customer-hosted interface, API, audit storage and execution controls |
| `apps/marketing/` | Marketing, accounts, billing, entitlements and distribution |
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

The dashboard ships separately with its backend, frontend and compatible model functionality. `apps/marketing/` stays Forge-hosted and includes accounts, billing and entitlement issuance. The detailed [repository and packaging layout](docs/v4-product-plan.md#repository-layout) is in the plan.

## Development

Run `make help`. New boundaries contain scope documents until implementation lands. See each product README for current status. Product runtime code will not import archived implementation; reuse must be explicit, tested extraction.

To validate the retained implementation:

```sh
make legacy-install
make legacy-check
```

The familiar `make lint`, `make typecheck`, `make test`, `make compile`, `make build`, `make verify-package`, `make smoke-init` and `make check` currently forward to the archived implementation and print that scope. The product model has dedicated `make model-install` and `make model-check` targets; see [its README](packages/model/README.md). No product distribution is published by these checks.

Separate active GitHub workflows validate the retained package and the product model. The previous publish workflow is archived and inactive; V4 publishing requires its own reviewed workflow and package/version decisions.

## Simplified runtime

Forge has five product containers: CLI/local server, dashboard frontend, cloud
dashboard backend, commercial website and commercial API. The model engine is a
shared library; build/release scripts are development tooling. Local viewing reads
working files; cloud viewing reads a selected GitHub source branch. No publishing
workflow or model branch is required. See [dashboard deployment](deploy/dashboard/README.md).
