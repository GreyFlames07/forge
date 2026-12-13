# Forge product model

The engine implements the [product model glossary](../../docs/product-model-glossary.md): C4 architecture, data, flows, specifications containing requirements and criteria, test-owned verification links, decisions and supporting documents. It has no runtime dependency on the archived package.

## Installation and development

Customers get `forge-model` and this engine inside the [Forge native installer](https://greyflames07.github.io/forge/get-started/).
Do not install an older PyPI package to use the current model. The internal library
version is independent of the Forge application release; its wheel is a build input,
not a separate customer distribution.


From the repository root:

```sh
make model-install
make model-check
packages/model/.venv/bin/forge-model examples/forge_workspace
packages/model/.venv/bin/forge-model examples/forge_workspace --write
```

Without `--write`, the command only reads files and prints JSON. Exit codes are `0` for no error findings (warnings may remain), `1` for extraction/schema/reference errors, and `2` for command or filesystem failures. `--write` produces `.forge/local/model.json`, `indexes/references.json`, `indexes/history.json` and `findings.json`; keep this directory ignored. It never executes customer source or tests.

Python consumers use `crawl(Path(...))`, `validate_model(model)` and `schema_errors(record, definition)` from `forge_model.schema`. Result contains the merged authored `model`, typed findings, navigation links, source locations, history provenance and freshness. Forward links are indexed once; consumers derive the reverse view by target. `verifies` links include the test's explanation of coverage.

See [queries, comparison and maintenance](../../docs/product-model-queries.md), [authoring and wire format](../../docs/product-model-format.md) and the runnable [Forge workspace example](../../examples/forge_workspace/README.md).

## Boundaries

- Schemas use JSON Schema 2020-12 and exact authored core version `1.0.0`; exported snapshots use `1.1.0`, with an explicit lossless upgrade from snapshot `1.0.0`. Unsupported versions fail clearly. Canonical resources live in `schemas/` and are bundled into wheels; there is no separately maintained generated schema copy.
- Structural and graph validation are deterministic. Prose conditions, assertions and business intent still require semantic review. A valid test link is not evidence that a test passed.
- Python extraction uses comment tokens and AST symbol lookup, not imports. Other configured whole-line comment profiles support annotation extraction but report unverified symbols. Native source/document type references are navigable; native type semantics are not inferred.
- Unknown namespaced extensions are preserved and marked unvalidated. No plugin code or remote schema is loaded automatically.
- Historical lookup inspects at most 100 commits by default (`--history-limit N`) plus explicitly recorded reviewed commits. Missing/unsupported history produces warnings rather than pretending historical targets are live. No network fetch or checkout occurs.
- Update timestamps participate in freshness: newer upstream changes flag downstream dependants transitively, and updates after an item's own review require review. Findings identify the upstream item and time. Later edits do not count as reviews. Missing timestamps are not fabricated.
- Review bookkeeping is persisted with authored records. Current freshness is derived conservatively; any dirty working tree requires review. Unrelated committed files do not invalidate otherwise unchanged relevant files.
- `source.input_digest` hashes the inspected input paths and bytes, including uncommitted source. It is not a fingerprint of ignored or undiscovered repository files. `model_digest` separately identifies canonical merged model content.
- This is the schema/extraction/validation milestone, not a dashboard, generic runner, code-semantic proof or automatic migration from older formats.

## Checks

`make model-check` runs Ruff, formatting, mypy, the complete model and runnable-example pytest suites, crawls both the example and Forge's own model, builds source/wheel distributions, and installs and smoke-tests the wheel in an isolated environment. `.github/workflows/model.yml` configures these checks across Python 3.11–3.14. Local verification is recorded in [the implementation report](../../docs/product-model-implementation.md).

Model commands: `trace`, `compare`, `reviews`, `maintain`, and `migrate`. Run `forge-model COMMAND --help` for options. The [evolution scenario](../../examples/model_evolution/README.md) exercises multiple containers, partial coverage, deletion, supersession and review.
