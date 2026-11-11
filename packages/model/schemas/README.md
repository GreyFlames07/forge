# Canonical product model schemas

`model.schema.json` is the canonical JSON Schema 2020-12 bundle for core version `1.0.0`. Its `$defs` describe every glossary record, nested type, authored file envelope, project/crawler configuration and generated snapshot (format `1.1.0`). The root validates the merged authored model. To validate a single definition, select `#/$defs/<name>` with the same bundle; no network resolution is necessary.

The schema rejects unknown core properties. Extra data belongs under namespaced `extensions`, which are preserved but not semantically validated by this release. Identity, ownership, cycles, scope, flow synchronization and historical references additionally require the model engine's semantic validator; JSON Schema alone cannot establish those properties.

The package maps this directory to `forge_model.schemas` and includes the JSON as package data. Do not maintain a second manually synchronized schema tree. `tests/fixtures/schema-valid.json` covers every definition; invalid-model patches and direct negative tests cover rejected shapes and relationships.

Compatibility: consumers accept exactly the core versions they implement. A schema change requires fixtures, documented compatibility impact and a supported conversion before an incompatible version ships. Authored core `1.0.0` remains unchanged. `forge-model migrate` explicitly upgrades snapshot `1.0.0` to `1.1.0`, preserving model records and marking absent per-file fingerprints as unknown. See [compatibility policy](../../../docs/product-model-queries.md#snapshot-compatibility).
