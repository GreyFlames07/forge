# Forge example inventory

Active examples demonstrate Forge workflows with disposable data. The root
`.forge/` model remains authoritative for the shipped product.

| Surface | Current example | Evidence boundary |
| --- | --- | --- |
| `examples/forge_workspace/` | JSON knowledge reads, review policy, context selection, verification retries | Real local Python and JSON; planned adapters explicitly labelled |
| `examples/model_evolution/` | Architecture identity changes, history, impact and review reconciliation | Actual model APIs and disposable Git |
| `packages/cli/tests/fixtures/maintenance/` | Ready Forge ticket, native CLI/JSON readback, session ownership and replay reservations | Real installed Forge commands; HTTP is owned fault-injection infrastructure |
| Dashboard Maintenance | Retained Forge ticket-readiness proposal | Imported controlled-agent example; no automatic merge or deployment |
| Marketing previews | Forge Workbench with real source paths; reduced Forge workspace reference for model teaching | Illustrative previews, separate from runtime evidence |
| Bundled agent references | Generated Forge workspace model and schema examples | Canonical schemas and source examples; never hand-edit generated copies |
| CLI execution contract | Local observed/isolated Forge verification instances | Customers supply their own real environment adapters |

The maintenance journey exercises populated JSON backup/restore, permissions,
foreign session denial, duplicate launch prevention and interruption immediately
before a real atomic rename. The default coding executable is controlled;
`forge test --maintenance -- --live-agent` separately exercises real Codex.

SQLite migration fixtures remain because they prove compatibility with old data.
Archived implementation and dated validation reports retain historical facts.
Forge marketing's PostgreSQL billing/licensing and authentication email are real
product integrations, not stray examples. Invalid-path and malicious-input fixtures
also remain intentionally generic to exercise rejection behavior.

Regenerate portable references with:

```sh
packages/cli/.venv/bin/python scripts/sync_skill_model_reference.py
packages/cli/.venv/bin/python scripts/sync_skill_cli_reference.py
```

Both generators have `--check` gates in product CLI verification. New examples
must use Forge-owned workflows, distinguish implemented behavior from target
architecture, and disclose controlled executables or substituted dependencies.
