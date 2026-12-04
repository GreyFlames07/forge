---
id: source_inventory
name: Complete repository source inventory
kind: explanation
relates_to:
- system:forge_model
---
# Source inventory

The product runtime has four containers declared in `.forge/containers.yaml`.
The CLI and local server own `packages/cli/src/forge_cli`; the shared model library
is in `packages/model/src/forge_model`. Development adapters in `apps/dashboard/server`
proxy to that local server. The repository-owned audit adapter in
`.forge/scripts/maintain` executes through the CLI's configured controller boundary. The dashboard browser uses `apps/dashboard/src`.
Cloud dashboard sources are deferred under `future-updates/cloud-dashboard`.
Commercial browser and API sources remain in `apps/marketing/src` and
`apps/marketing/server`. Shared libraries are source dependencies, not separately
deployed services.

Build/release tools in `scripts`, dashboard build scripts, and marketing setup
scripts are development tooling outside the product container model. Legacy V3
remains archived. Tests, examples, generated references and assets are supporting
sources; they do not establish additional runtime containers.

`packages/model/tests/test_self_model.py` checks current supported runtime sources
against extracted records. Use a fresh crawl for the authoritative inventory; a
static file count is not maintained.
