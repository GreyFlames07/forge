---
name: forge-hydrate
description: "Reverse-engineer existing implementation, tests and deployment artifacts into the current Forge model with source evidence, partial coverage and explicit uncertainty."
---

# forge-hydrate

## Working contract

Read [the interview and delivery contract](../forge/references/delivery.md) before substantive work and [the model contract](../forge/references/model.md) before authoring model records. Reuse established answers and authorisation; do not restart discovery at each handoff. Use the installed CLI help for version-specific syntax.

## Purpose

Describe what exists without inventing what was intended. Use [hydration evidence and ownership](references/hydration.md) for the inventory and nuanced mapping rules. Hydration may be scoped to one flow, a changed subsystem or a baseline; it need not annotate every symbol.

## Modes

- **Baseline:** inventory an unmodelled system and establish the smallest useful architecture/data/flow model.
- **Enrich:** add evidence-backed detail or coverage to an existing model, preserving stable IDs.
- **Reconcile:** compare changed implementation with the model; use model-maintain for update/review bookkeeping.

## Model authoring

Read [the shared authoring guide](../forge/references/model-authoring.md) and the exact schema definitions for each record you will create or change. It includes C1–C4, both flow levels, entities/lifecycles, data structures, storage, specifications/requirements/criteria, decisions and knowledge documents. Use its annotation and Markdown examples, then validate the actual authored files through extraction and semantic validation. Do not rely on remembered field names or glossary pseudocode.

## Workflow

1. Establish scope and exclusions. Inspect runtime entrypoints, deployment definitions, persistence, boundaries and representative tests before naming containers or components.
2. Build a source evidence map: proposed record, owning source, observed behaviour, inference and unresolved questions. Use links and source anchors, not confidence invented from filename matches.
3. Draft C1/C2 and data/storage boundaries centrally; place C3/C4 and test annotations with their authoritative implementation. Use annotation names and payloads from the current installed schema.
4. Trace meaningful flows across real entrypoints and handoffs, including rejection, retries, asynchronous work and durable transitions. Distinguish configured paths from paths observed in execution.
5. Import documented requirements as requirements. For inferred intent, present candidate statements for confirmation instead of making the current implementation its own acceptance oracle. Tests describe what is checked, not proof that the requirement is correct or currently passing.
6. Preserve decisions and history. Record newly inferred rationale as a current inference, never as a historical fact. Follow reference rules in the hydration guide for deleted or superseded code.
7. Extract/validate, examine trace coverage and review gaps. Ask focused questions only for consequential unknown intent or ambiguous boundaries. Report unmodelled areas and unsupported source verification.

## Output

Provide the model/annotation changes, evidence map, coverage boundaries, unresolved intent, validation findings and next review scope. Route new design to architect; hydration does not silently redesign working software. Follow substantial hydration with semantic review, and involve security when sensitive data or trust boundaries were modelled.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.
