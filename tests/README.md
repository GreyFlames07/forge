# Forge cross-product tests

Add real compatibility and acceptance tests as Forge code lands. Include signup/licensing, model provenance, script failure/recovery, self-hosting and clean installation. Keep package-specific tests beside the relevant product where appropriate.

The archived tests remain under `../legacy/` and run via `make legacy-test`. This scaffold does not count them as Forge acceptance.

Product-model schema, relationship, extraction and isolated-Git-history tests live in `packages/model/tests/`. Run `make model-test`; it also executes the Forge knowledge-workspace example tests. Broader cross-product acceptance remains separate.
