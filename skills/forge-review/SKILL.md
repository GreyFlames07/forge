---
name: forge-review
description: "Review architecture, requirements, security boundaries, verification design and source alignment with evidence-backed findings."
---

# forge-review

Review the requested model/source scope against the intended requirements and canonical schemas.
Read [the model guide](../forge/references/model-authoring.md). Check boundaries, ownership,
interfaces, data and flow continuity, requirements/criteria, source anchors and documented mappings.

Separate structural validation, semantic findings and source coverage gaps. Read source without
assuming modeled relationships cover every code path. Verify that proposed records are identified
as proposals and historical/retired records are not presented as live implementation. Keep runtime
results, release authority and deployment status outside the architecture model.

Report actionable findings with source locations and practical consequences. Make scoped model
corrections when authorised, validate them, and preserve unresolved assumptions. Do not introduce
another delivery pipeline or treat model validity as proof that the software works.

Check that requirements still address the stated user problem and that assumptions remain explicit.
For security-relevant changes, trace trust boundaries and sensitive-data flows through the source;
check that the intended controls have criteria and meaningful verification mappings. Review the
oracles and failure cases, while distinguishing authored design from tests actually executed by
native tools. Model validity alone establishes neither software correctness nor security assurance.

For flow changes, read [verification enforcement](../forge/references/verification.md).
Compare source guards, negations, compound predicates and failure exits with modeled decisions.
Require every feasible vector and taken/not-taken result, not just any branch/test link. Review
infeasibility claims, predicate-order changes, assertions and actual native test selection.
Check real service preflight and connected execution evidence separately from static completeness;
reject mocked substitutions presented as live acceptance. Report unmodeled source conditions.

For CI/CD, merge gates or release changes, review against
[deployed acceptance](../forge/references/deployed-acceptance.md). Check the actual configuration
for required deployed journeys before merge, fail-closed completeness, current candidate identity,
protected policy/identities and post-merge promotion of tested artifacts. Flag skipped or stale
evidence, agent-controlled clearance, unverified rebuilds and missing rollout recovery. Distinguish
a proposed design from configured enforcement and from a pipeline actually exercised.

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
