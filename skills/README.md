# Forge model skills

Canonical model guidance is bundled at build time. Forge supplies architecture, requirements and
model context to an existing agent; it does not supply a factory or execution harness.

The maintained roles are `forge`, `forge-setup`, `forge-architect`, `forge-hydrate`,
`forge-model-maintain` and `forge-review`. Product goals, security constraints and verification
design belong in architecture and review. Implementation and direct native-script guidance belong
in `forge`; supported migration belongs in model maintenance. External tools own tickets, CI,
deployments and operations. The separate compatibility skills are retired.

`forge/references/model-contract` is generated from canonical model schemas/docs/examples.
`model-authoring.md` explains ownership and extraction; `cli.md` is generated from the CLI README.
Do not maintain separate schema or skill copies. `forge update skills` preserves customer edits
using managed-file hashes. Retired managed files are removed only when their hashes still match;
edited retired files are reported as conflicts, and unmanaged customer files are preserved.
Dry-run reports both updates and proposed removals.

Retired factory guidance lives in `future-updates/factory/skills` and is not bundled or maintained
as part of the active product. Model validity and authored verification mappings do not prove
software correctness, test outcomes or production readiness.
