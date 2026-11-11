---
name: forge-model-maintain
description: Reconcile Forge model changes and review freshness, or migrate supported older project formats while preserving identities, history and customer content.
---

# Maintain the product model

Read [the shared model contract](../forge/references/model.md) and [interview and delivery contract](../forge/references/delivery.md). Use the installed model schema/help and the project’s matching glossary/query documentation when available as the authoritative contract. This workflow uses the shipped `forge-model` CLI; it does not introduce architecture terms or test-result storage.

1. Establish the authorized change, repository and base revision. Run `forge-model compare --root ROOT --base BASE`. Keep the returned source identity; do not treat model-inferred impact as complete code analysis. Read coverage findings and changed files that have no modeled owner.
2. Trace the changed requirements, architecture, flows, data, code and tests with `forge-model trace REF --root ROOT`. Follow the explanations and inspect their authoritative source. Preserve the single authored `TestCase.verifies` relationship.
3. Reconcile actual discrepancies in the owning source annotations or documents. Update requirements/criteria only when the authorized intent changed. Record a superseding decision when the design choice changed; do not erase the original rationale. Add missing coverage where the change warrants it, without fabricating unsupported intent.
4. After a substantive item change, preview `forge-model maintain REF --root ROOT --action update --reason REASON --actor ACTOR`. Apply using `--write --expected-digest DIGEST` from that preview. A stale digest means inspect the new state and preview again. Unknown extensions and surrounding source/prose must survive.
5. Run the project's relevant tests and model validation. Review the diff semantically: structural validity and a passing test are not proof that the documentation reflects the implementation. Use an independent reviewer when the delivery process requires one; never label your own check independent.
6. Once the intended state has been committed through the authorized Git workflow, record explicit review with `maintain --action review`. For an affected item requiring no change, use `--action no_change` and explain why its current contract still holds. Both need a genuine reviewer and rationale. Do not invent identities or record review merely because extraction succeeded. If the work is still dirty, leave the review pending; do not commit solely to bypass that condition.
7. Commit review metadata through the same authorized workflow, then run `forge-model reviews --root ROOT --base BASE --ref REF --check` for the selected item and downstream dependants. Use the whole-model queue when full model readiness is the task. Report remaining items, missing history, source comparison gaps and coverage limitations rather than suppressing findings.

Model commands never execute customer tests or operations. Run native verification separately. Keep execution evidence outside the authored documentation model. This workflow guides an existing agent; it does not autonomously invoke agents or authenticate review assertions.

## Migration mode

Read [migration procedure](references/migration.md) when converting an older root, schema, snapshot or managed skill set. Ordinary reconciliation does not require migration. Migration owns Forge formats; application database migrations belong to architect/build/devops. Never delete a legacy root or replace customer-edited skills merely because new resources exist.

## Completion

Report the delivered scope, changed artifacts, checks and observed evidence, model reconciliation or justified no-change, unresolved findings and the next concrete action. Distinguish implemented, tested locally, verified on infrastructure and not verified. Leave a resumable checkpoint when work remains; never equate a passing command with the whole outcome being complete.
