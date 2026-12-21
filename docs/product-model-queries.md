# Model queries and maintenance

The model engine owns tracing, comparison and freshness rules. `forge-model` is a JSON CLI adapter; Python consumers and the dashboard can use the same APIs. The commands below run from the repository root after `make model-install`.

## Trace an item

```sh
packages/model/.venv/bin/forge-model trace requirement:project_isolation --root examples/forge_workspace
packages/model/.venv/bin/forge-model trace code:read_document --root examples/forge_workspace --direction upstream
packages/model/.venv/bin/forge-model trace requirement:project_isolation --root examples/forge_workspace --direction downstream --to code:read_document
```

Results contain the selected record, one deterministic shortest path per reachable item in each requested direction, relationship names, decision/verification explanations where present, source locations and freshness. Both directions follow the glossary's influence rules; they are not arbitrary undirected graph searches. `--depth N` bounds traversal and `truncated` discloses incomplete results. Cycles terminate without returning the origin. Retired records are excluded from current traces; canonical crawl output retains historical relationship provenance.

Use `--revision COMMIT` to read Git blobs without checking out a branch, or `--snapshot FILE` for a current-format export. These options are mutually exclusive. Unknown or retired references fail with an actionable message.

## Compare revisions or snapshots

```sh
packages/model/.venv/bin/forge-model compare --root /path/to/project --base HEAD~1
packages/model/.venv/bin/forge-model compare --root /path/to/project --base HEAD~1 --head HEAD
packages/model/.venv/bin/forge-model compare --base-snapshot before.json --head-snapshot after.json
```

Omitting `--head` compares against the working tree, including Git tracked and nonignored untracked source outside model roots. Reports contain added/removed/changed live records, changed fields, separate review metadata fields, changed files, source-change flags, affected items and flows, reasons and current findings. Deleted targets still affect surviving referencing items. Unknown/unmodeled changed files are listed explicitly. Repository identities must match.

Impact is **inferred from the model**, not complete program analysis. File hashes conservatively associate a source change with all modeled items in that file; they do not identify which function changed. Unsupported, excluded or undiscovered files remain coverage limits. Migrated snapshots without file hashes report `source_comparison: unavailable`, never a fabricated empty source delta. `--fail-on-change` returns 1 when changes are found or source comparison is unavailable.

## List outstanding reviews

```sh
packages/model/.venv/bin/forge-model reviews --root /path/to/project
packages/model/.venv/bin/forge-model reviews --root /path/to/project --base HEAD~1 --check
```

Use `--ref KIND:ID` to limit the queue to that live item and its transitive downstream dependants. Omitting it checks the entire model.

The queue includes unreviewed, needs-review and unavailable-history items, with source locations, findings and optional comparison impact. A current verified review acknowledges earlier impact. `--check` returns 1 while any queue item remains. This is a documentation review gate; it does not execute tests or certify business correctness. Source/model errors also produce nonzero status.

## Record updates and explicit reviews

```sh
packages/model/.venv/bin/forge-model maintain code:read_document --root /path/to/project --action update --reason "Updated tenant filtering" --actor agent
packages/model/.venv/bin/forge-model maintain code:read_document --root /path/to/project --action no_change --reason "Existing query already enforces the clarified requirement" --actor reviewer
```

Commands preview a diff by default. To apply it, repeat the command with `--write --expected-digest DIGEST`, using `expected_digest` from the preview. Changed inputs reject the write. YAML/frontmatter or the selected annotation block is serialized; surrounding source and Markdown prose remain intact, and unknown extension data is retained. YAML comments/formatting inside the serialized section may change, so inspect the preview.

- `update` records the actual command time as `updated_at`. It does not review the item or make an implementation change on the agent's behalf.
- `review` records explicit review time and the exact current Git revision.
- `no_change` records the same review evidence plus the supplied explanation that no downstream edit was needed.

Reviews require a clean committed baseline. Commit the resulting review metadata afterward; dirty working trees still require review. A later source or upstream change invalidates the acknowledgement. The actor and rationale are authored assertions, not authenticated identity or an automated independent review.

The reserved extension `org.forge.maintenance` stores `schema_version: 1.0.0`, action, reason, actor, recorded time, revision and input digest with the item. Its previous values remain in Git history. Only this known namespace and review/update fields are excluded from semantic review comparisons; unrelated extensions remain significant. Agents must do the substantive reconciliation and semantic review before recording these actions.

## Snapshot compatibility

Authored core records and central envelopes remain **1.0.0**. Generated snapshots are **1.1.0**, adding `source.files`: Git tracked and nonignored untracked repository-relative paths mapped to mode-and-content SHA-256 fingerprints (inspected paths only outside Git), or `null` when unavailable. This is a separate version boundary from authored model records.

```sh
packages/model/.venv/bin/forge-model migrate old-snapshot.json --output upgraded-snapshot.json
```

The explicit supported migration is snapshot 1.0.0 → 1.1.0. It validates the old shape, preserves the authored model, IDs, links, history, extensions and existing evidence, and sets unavailable file hashes to null. Migrating 1.1.0 again is a validated no-op. Unsupported versions and malformed input fail; output files are created exclusively and never overwrite the original. No historical hashes are reconstructed from today's checkout.

Future authored-core changes require their own versioned conversion, fixtures, data-loss checks and documentation before acceptance. This command does not pretend that older architectural formats can be converted without a defined mapping. Snapshot loading validates structure; exports are supplied evidence, not signed attestations.

## Python API and exit codes

`forge_model` exports `crawl(root, history_limit=100, revision=None)`, `trace(result, ref, direction="both", max_depth=20, target=None)`, `compare(before, after)`, `reviews(result, comparison=None, scope=None)`, `load_snapshot(path)` and `migrate_snapshot(value, target="1.1.0")`. Authored maintenance is `forge_model.maintenance.maintain(...)`. Query report envelopes use report version 1.0.0; embedded source and records retain their own versioned contracts.

CLI exits: 0 for successful reporting, 1 for model errors or an explicitly requested unmet check, and 2 for invalid requests/input/IO failures. Findings remain visible in query output. The original `forge-model ROOT [--write]` command remains supported, with `forge-model crawl ROOT` as an explicit alias.

The [evolution example](../examples/model_evolution/README.md) runs an isolated end-to-end scenario covering these capabilities.

## Compact agent discovery and expansion

```sh
forge context --scope component:model_engine --limit 12
forge context --task "local model validation" --limit 8 --json
forge context --scope packages/model/src/forge_model --json
forge model show requirement:validate_records
forge model show decision:offline_schema_validation
```

Context format `3.0.0` returns a bounded reading index: relevant architecture, requirements,
decisions, documents and authored verification design, with file/line locations, summaries,
freshness and reasons. Explicit scope and local lexical task matches seed the selection;
ownership and typed design relationships explain relevance. Matching is deterministic, not
semantic search or complete program analysis. Document bodies and nested records are omitted.
Unmapped explicit source paths are listed honestly; use native search to inspect unmodeled code.

`--limit` is 1–100 (default 12); selection reports candidate counts and truncation.
`forge model show REF` reads one live record in full, without traversing its neighbors.
`--detail full` explicitly expands the bounded context selection; it can be much larger.
The compact diagnostics summary points to `forge model validate --json` for full findings.
Markdown context is a human/agent reading guide, not fenced raw JSON.

## Migrate authored storage

```sh
forge model migrate-layout --json
forge model migrate-layout --write --expected-digest DIGEST --json
# Equivalent engine entry point:
forge-model migrate-layout --root /path/to/project
```

Preview is read-only. Apply requires the preview digest, validates that records/relationships
and Markdown bodies preserve the canonical model, and saves original source bytes in a local
backup before replacing files. Destination conflicts, invalid inputs or concurrent changes fail.
A failed application restores touched originals. Git retains historical source locations;
old aggregate layouts remain readable. No runtime data is migrated or removed.

## Find project-native test and deployment scripts

```sh
forge context --scope code:shared_agent_context --limit 8
forge context --task "start local viewer" --json
forge model show code:canonical_deploy_local
forge test context
```

Relevant scripts are indexed under `index.scripts`, sharing the context item limit. Their preferred CLI argv and low-level native argv,
repository-root working directory, target, prerequisites, arguments and effects derive from
validated source-owned metadata. Matching never invokes help or executes shell code. The caller
reads the script/help and invokes the native tools directly. CLI/viewer routes remain read-only;
test/deploy are transparent native handoffs, with no factory execution service or results ingestion. If a project has no modeled entrypoint,
use ordinary file discovery and native project configuration rather than inventing a command.
