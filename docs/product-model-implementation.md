# Product model implementation

Completed 28 October 2026. The four approved foundation deliverables are implemented: versioned schemas, a runnable generic example, valid/invalid fixtures, and an extraction and validation pipeline. The [glossary](product-model-glossary.md) remains the conceptual contract; the [wire format](product-model-format.md) defines its serialization.

## Delivered

| Deliverable | Location and behavior |
|---|---|
| Machine-readable schemas | [`packages/model/schemas/model.schema.json`](../packages/model/schemas/model.schema.json): core `1.0.0` JSON Schema 2020-12 definitions for records, authored envelopes and generated snapshots. Bundled in the installed package. |
| Forge workspace example | [`examples/forge_workspace`](../examples/forge_workspace/README.md): C1–C4, data shapes/storage, flows, specifications, requirements, criteria, decisions and test-owned verification links. JSON knowledge-read behavior and parallel validation have runnable tests. |
| Fixtures and tests | [`packages/model/tests`](../packages/model/tests): valid schema examples, invalid shape/reference/scope/flow fixtures, extraction boundaries, and isolated Git histories for historical links and freshness. |
| Model engine | [`packages/model/src/forge_model`](../packages/model/src/forge_model): safe YAML/Markdown/source extraction, semantic validation, navigation links, history provenance, freshness and a CLI that can write ignored generated indexes. |

Forge also has an authored `.forge/` model scoped to this model package. It documents the engine's requirements and code/test links; it does not claim to describe every product in the repository.

Acceptance criteria link to tests through the single authored `TestCase.verifies` relationship, including an explanation of the aspect tested. Reverse navigation is derived. Test execution results are not added to the documentation model. Namespaced extensions are preserved and reported as unvalidated.

## Verification evidence

The following checks passed locally against this implementation:

- `make model-check` on Python 3.14.5: Ruff lint and formatting, mypy across nine source files, **166 tests**, example and self-model crawls, source/wheel builds, and isolated wheel installation.
- Python 3.11: **166 tests passed** using a separate virtual environment and editable package installation.
- Installed-wheel smoke: bundled schema loaded from the isolated environment and the forge-workspace example compiled with no error findings while running outside the checkout.
- `git diff --check`: no whitespace errors.

The model suite includes the three runnable example tests. These are product-model checks, separate from the archived implementation's checks. The added [CI workflow](../.github/workflows/model.yml) configures Python 3.11–3.14; hosted CI results are not claimed here.

To reproduce from the repository root:

```sh
make model-install
make model-check
packages/model/.venv/bin/forge-model examples/forge_workspace --write
```

## Boundaries for the next stage

The engine validates structure and relationships, not whether prose requirements or test assertions express the correct business intent. Python symbols are checked through AST inspection; other configured comment profiles extract annotations but report symbols as unverified. Native type references are navigable without interpreting their type semantics.

Historical lookup is bounded to 100 commits by default plus explicit reviewed revisions. Missing history is reported rather than treated as a live target. Freshness is conservative for dirty working trees. Input digests cover inspected inputs, not ignored or undiscovered files. Source and tests are never executed by the extractor, and extension code or remote schemas are never loaded automatically.

Dashboard consumption, full product lifecycle/execution contracts, and migration from older formats remain separate work in the [product plan](product-plan.md). This milestone provides the implemented model foundation for those stages.

## Freshness follow-up

Update times now participate in review status, with transitive upstream dependency propagation and findings naming the changed item and timestamp. Updates later than an item's own review also require review. Verified Git baselines detect upstream content changes without timestamps and can acknowledge a reviewed upstream state. Missing times are not fabricated, and merely editing a dependant never counts as a review.

Follow-up verification: `make model-check` passed with **173 tests**, lint, formatting, mypy, both crawls, builds and isolated-wheel smoke. The **12 history/freshness tests** also passed on Python 3.11. These cover timestamp-only updates, upstream content changes without timestamps, timezone ordering, missing times, transitive propagation, downstream edits and explicit review acknowledgement.


## Queries, comparison and maintenance follow-up

Implemented shared engine APIs and CLI adapters for upstream/downstream trace paths, Git or snapshot comparison, review queues and scoped checks. Comparisons include per-file changes even when model annotations are unchanged, retain deleted-target impact, and disclose unmapped files and unavailable source evidence. Trace results exclude retired records and bound cyclic/deep traversal. Snapshot loading rejects a relationship index inconsistent with its authored records.

Authored maintenance previews a diff and requires the inspected-input digest for writes. Updates record `updated_at`; explicit review or justified no-change records retain the actor, reason and exact reviewed revision with the item. Clean committed baselines are required for review. These tools persist an agent's reconciliation and review assertions; they do not perform or authenticate independent semantic review. The repository [maintenance skill](../skills/forge-model-maintain/SKILL.md) documents that workflow without changing installed agent settings.

Snapshot format 1.1.0 adds file fingerprints while authored core stays 1.0.0. The explicit 1.0-to-1.1 snapshot migration preserves authored records, IDs, links, history and extensions, leaving unavailable fingerprints null. The existing dashboard reader accepts both snapshot versions. Other authored-format conversions still require a specified mapping.

The [evolution example](../examples/model_evolution/README.md) runs in a disposable Git repository with three containers, partial coverage, requirement changes, code replacement, decision supersession, historical resolution, comparison, trace and explicit review acknowledgement.

Verification for this follow-up:

- **198 tests passed** on Python 3.14 and Python 3.11, including both native example suites.
- `make model-check` passed lint, formatting, mypy across 13 source files, both model crawls, the evolution scenario, distribution builds and isolated installed-wheel smoke tests for all six model commands.
- `make dashboard-check` passed **11 frontend tests**, **3 server export tests**, TypeScript checking and the production build.
- The maintenance skill passed its frontmatter/scaffold validator; `git diff --check` passed.

See [model queries and maintenance](product-model-queries.md) for API signatures, commands, compatibility policy and the limits of inferred impact.
