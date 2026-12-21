---
id: source_inventory
name: Architecture product source inventory
kind: explanation
relates_to:
- system:forge_model
---
# Current source inventory

The local architecture CLI and read-only server own `packages/cli/src/forge_cli`,
`packages/model/src/forge_model` and `apps/dashboard/server`. The local browser uses
`apps/dashboard/src`; it requests only its local `forge-model.json`. No remote model source,
hosted authentication, cloud worker, connector or results service is active.

The static public website owns `apps/marketing/src` and its static build helpers.
Repository tooling in `scripts` verifies and packages the local product; it is not a
customer execution API. Inactive commercial code and explicit crawler exclusions are historical.
Factory source, tests and model records are preserved under `future-updates/factory`.
The current crawl and source-coverage tests are authoritative; counts are not maintained here.
