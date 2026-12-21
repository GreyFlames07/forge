---
name: forge-hydrate
description: "Reverse-engineer source and documentation into an evidence-backed architecture model without executing customer code."
---

# forge-hydrate

Inspect repository structure, source, contracts and existing model configuration. Read
[the authoring guide](../forge/references/model-authoring.md) and applicable schema definitions.
Extract only relationships supported by source. Annotate real C3/C4 symbols beside their owners;
keep C1/C2 and authored design records in canonical model files.

Distinguish documented intent, observed implementation and unresolved assumptions. Do not import
or run customer code to discover annotations, fabricate flows from proximity, or infer test success
from the presence of a test. Preserve customer records and stable identities. Validate the merged
model and report partial coverage, unsupported syntax and unverified symbols explicitly.

When extracting flows, inspect actual guards, compound predicates, short-circuit paths, retries
and failure exits. Use [the conditional contract](../forge/references/verification.md#full-conditional-coverage)
to name predicates and enumerate full feasible truth vectors. Map only existing tests whose
assertions support those vectors. Expose missing coverage without running customer code; hand
live execution to the authorized coding agent/native CLI workflow.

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
