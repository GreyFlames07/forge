# Semantic model and complexity review

Review the extracted model against authoritative source and actual criteria, not merely the intended diagram. Report extraction/reference failures as model-review blockers while continuing independent code checks if useful; do not certify an unavailable merged model.

## Contract checks

Apply [architecture contract continuity](../../forge-architect/references/design-reasoning.md) to the affected flows and code contracts. Inspect every affected handoff's available inputs, branch state, transformations, outputs and consumers, including local retained context, durable reloads and async correlation. Flag unexplained values and ownership changes with the exact producer/consumer evidence.

Confirm actual runtime boundaries, non-overlapping responsibility, meaningful business entities, data representations/storage, source-root ownership and correct test/criterion links. Distinguish planned declarations from existing implementation. Check source annotations are extractable and current; inspect missing source coverage rather than assuming a clean validator sees everything. Supporting docs can expose drift but do not silently override approved intent.

## Complexity and usability

Look for unused/dead records, duplicate descriptions, speculative containers/options, single-use abstractions and behaviour the platform already provides. Explain a concrete simplification and the contract it preserves. A single caller alone is not a defect when a security or testing boundary justifies the abstraction. Do not count fewer lines as proof of improvement or remove unrelated material during a focused review.

When human model inspection is in scope, check scoped context, rendered relationships and diagrams: meaningful names, visible flow direction, comprehensible density, accessible detail and clear declared-versus-observed status. A valid graph may still be misleading to a reader.

Lead with actionable findings: evidence/location, trigger, impact, smallest fix, verification and owner (architect, security, build or maintain). Order by actual consequence, not a rigid category priority. Preserve justified exceptions/accepted risks in decisions, and state residual coverage limits when no defects are found.
