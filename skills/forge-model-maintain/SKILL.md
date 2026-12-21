---
name: forge-model-maintain
description: "Reconcile architecture model freshness and source changes, or migrate supported model formats while preserving identities."
---

# forge-model-maintain

Use [the model guide](../forge/references/model-authoring.md) and installed query help.
Inspect source/model changes and model-inferred impact with `forge-model compare`, `trace` and
`reviews`. These are documentation relationships, not complete program analysis.

Reconcile records at their authoritative source, preserve identities and customer content, and
retain historical rationale. Do not put task state, current test outcomes or deployment health in
authored architecture records. Review assertions are bookkeeping, not authenticated approval.

For supported format migration, preserve unknown extensions and history; reject unsupported versions
rather than guessing. Validate extraction and semantics before reporting completion. Use the
engine's digest-bound maintenance operations when recording updates or reviews; changing an update
stamp does not constitute an independent review.

When adopting verification obligations, read [the verification contract](../forge/references/verification.md).
Inspect actual tests before mapping types. Preserve record IDs and use file-suite locators for
cohesive existing suites. Keep routed/mocked browser checks isolated; use connected journeys for
live obligations. Record genuine non-applicability with an owner and review trigger, never waive
missing infrastructure or fabricate mappings to clear the gate. Run strict validation and the
affected native tests; distinguish declared completeness from observed execution.

When CI/CD, deployment topology, test selection or release policy changes, reconcile the contract
in [deployed acceptance](../forge/references/deployed-acceptance.md). Preserve required real
infrastructure journeys, candidate/artifact identity and independent merge/production gates.
Update affected requirements, flows, decisions and test mappings; surface weakened enforcement
and missing live evidence as gaps rather than silently reducing the acceptance obligations.

When predicates, guards, conditions or transitions change, reconcile their full truth-vector
mappings using [the conditional contract](../forge/references/verification.md#full-conditional-coverage).
Check both taken and not-taken outcomes, including short-circuit inputs. Revalidate case identities,
exceptions, source anchors and canonical target selection. Run affected live targets with their
named environment; report missing infrastructure and remaining strict errors as blockers.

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

Preview authoring migration with `forge model migrate-layout --json`. Apply only with its
`--write --expected-digest DIGEST`; the command checks canonical model equality and backs up
original source bytes. Refuse conflicting destinations and ambiguous reused identities instead
of deleting customer content. Migration is distinct from snapshot-version conversion.
