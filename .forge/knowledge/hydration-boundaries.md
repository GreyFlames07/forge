---
id: hydration_boundaries
name: Hydration scope and evidence boundaries
kind: explanation
relates_to:
- system:forge_model
---
# Repository hydration

This enriches the existing model from implementation, preserving stable record IDs and specifications. All nonignored repository-owned files are classified in the accompanying source inventory. Current implementation has source-owned C3/C4 records; UI primitives are grouped by responsibility rather than presented as independent services. Test suites are recorded as suites, with assertion descriptions and explicit criterion links only where supported. This is file/component coverage, not a claim that every private function has an individual record.

## Evidence and interpretation

- Observed: Python and TypeScript runtime entrypoints, CLI commands, source imports, routes, database migrations, provider calls, source-owned types, native assertions and build/deployment configuration.
- Runtime simplification: maintenance scripts are development tooling; the model engine is a shared library. Cloud dashboard authorization and branch reads are deferred. No publishing container is required.
- Archived V3 code is preserved under `legacy/v3` and inventoried individually. It has a legacy schema and runtime and is not imported into Forge. Its examples and vendored reference submodule are archival evidence, not current runtime owners.
- `examples/forge_workspace` and `examples/model_evolution` retain their independent runnable models. Their source, tests and central records are inventoried, not merged into Forge's identity.
- Skills, schemas, contracts, CI, build configuration, recipes and deploy docs are inventoried as supporting artifacts. Generated skill contract copies retain their canonical upstream authority. Recipes/deploy README placeholders do not establish deployed infrastructure.
- CSS, JSON templates, certificates, binary assets and Markdown outside model knowledge are inventory evidence, not source-language symbol verification. Python symbol anchors are AST-checked; TypeScript, SQL and JavaScript comments are extraction-only. Whole-file C4 records deliberately cover cohesive modules, not guessed symbols.
- Ignored environments, build outputs, caches, credentials and `.forge/local` are excluded from authored inventory. The nested archived Git submodule is listed as an external reference boundary; its separate repository is not recursively hydrated.

## Model and runtime limits

The account server's billing timer is in the Express process, not a separate deployment. The marketing support page explicitly states that delivery is unavailable and does not collect messages. Draft terms/privacy disclose the assumed operator and unconfirmed commercial policies. Invitations are surfaced in-app; outbound invitation email is not implemented. Local dashboard access previews remain unmounted. Hosted auth is a separate GitHub App flow, not the commercial CLI login. Deployment pages and some overview sections remain outlines.

Existing requirements retain their authored intent. Test links describe what assertions cover, not proof of full acceptance. Tests with provider substitutes do not establish live Stripe, Supabase, GitHub or OS-keychain correctness. No deployed version, authenticated independent review or production readiness is asserted. The checkout already contained substantial staged and unstaged work; hydration does not erase its dirty-source provenance.

## Local inspection

`make dashboard-dev` serves the root self-model at http://127.0.0.1:4174. The configured `/forge-model.json` endpoint recrawls the repository. `FORGE_MODEL_ROOT` can explicitly select another repository or the Forge Workspace example. Static builds contain a snapshot and bounded source previews, while hosted builds omit customer snapshots. `packages/model/.venv/bin/python -m forge_model . --write` refreshes ignored local model artifacts.
