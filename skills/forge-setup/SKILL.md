---
name: forge-setup
description: "Initialize a Forge architecture model and install model-focused guidance without execution infrastructure."
---

# forge-setup

Forge runs locally. Do not provision a hosted backend, account, connector or worker.

Inspect the repository and existing `.forge` settings before setup. Use `forge init` and its
dry-run mode to create missing model files and install guidance for the selected existing agent.
Do not overwrite customer content or configure workers, factory runners, tickets or credentials.
When asked to prepare native test/deployment entrypoints, follow
[the direct script guide](../forge/references/native-scripts.md): wrap established native tools,
model their ownership/relations and document explicit targets. Do not guess executable commands.

Use `forge doctor`, `forge check`, `forge model export` and `forge launch` to verify model access.
Advanced queries and supported format migration use `forge-model`; inspect installed help.
`forge update skills --dry-run` reports managed-file conflicts; preserve user modifications.

An external factory may install and invoke Forge's CLI through its own supported setup mechanisms.
That optional integration remains external configuration; do not make it a Forge scheduler,
provider-account manager, sandbox host or mandatory dependency of the model.

For verification setup, read [the verification contract](../forge/references/verification.md).
Keep enabled obligations and full conditional coverage intact. Register real environment
profiles and canonical preflight/test targets only from established commands. Validate model
access without executing scripts implicitly; when live testing is authorized, invoke
`forge test --environment PROFILE TARGET` and confirm unavailable services fail preflight.
Do not replace missing live infrastructure with mocks or mark the model ready from static checks.

## Read context progressively

Use `forge context --scope REF_OR_PATH --limit 12` to obtain a compact reading index;
`--task "keywords"` discovers lexical candidates. Follow the relevant file/symbol pointers and
reasons, then use `forge model show REF` for a full record when needed. Respect truncation,
freshness and missing mappings; use native file search to fill coverage gaps. Avoid loading
full exports or unrelated design documents as routine context.

Author containers/entities/flows in individual YAML files and decisions/requirements in individual
Markdown files. Specifications reference requirements; criteria remain with their requirement.
Use the authoring guide for exact envelopes and ownership. Preserve old layouts until an explicit
migration is authorized; never maintain duplicate old/new copies of the same record.
