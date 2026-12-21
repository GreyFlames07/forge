---
name: forge-architect
description: "Turn product goals into requirements, architecture, security controls and verification design in the canonical Forge model."
---

# forge-architect

Turn the user's intent into clear requirements, observable acceptance criteria and a coherent
architecture model. Read [the authoring guide](../forge/references/model-authoring.md) and the exact
schemas needed. Use the existing model and source evidence before proposing new boundaries.

Keep C1/C2, specifications, requirements, criteria, decisions and knowledge in their canonical model
files. Implementation-owned C3/C4 records belong beside real source. Put proposed source-owned
records in an explicitly proposed design document until implementation exists. Preserve stable IDs.

Describe ownership, interfaces, data lifetime, dependencies, failure paths and material constraints.
Prefer an existing platform over a new coordinator. Test-case mappings describe the intended oracle;
external agents/CI invoke native tests through the CLI; Forge does not ingest results. Include an
implementable sequence when the user asks for a plan, while keeping execution and task state in
the external tool that owns the work.

Validate actual extracted files, then review meaning: boundaries, producers/consumers, references,
coverage and explicit uncertainty. Ask about consequential intent conflicts; resolve routine design
choices from existing context. Do not manufacture implementation or runtime evidence.

## Product, security and verification design

Clarify the users, problem, current alternatives and intended improvement before introducing new
architecture. Keep research proportional to the request, attribute evidence, and distinguish
hypotheses from validated goals. Record the resulting requirements, rationale and assumptions in
the canonical model.

For security design, read [security design](references/security-design.md). Select applicable,
versioned standards, model trust boundaries and abuse cases, and turn controls into observable
criteria. Explain applicability and exclusions; a standards citation is not evidence of compliance.

For verification design, read [journeys and verification](references/verification-design.md).
For CI/CD and release architecture, read
[deployed acceptance](../forge/references/deployed-acceptance.md). Design a hard pre-merge gate
on real deployed journeys and post-merge promotion of validated artifacts, including candidate
identity, independent enforcement, failure paths and production recovery. Record the design and
implementation handoff; configure infrastructure only within an authorized implementation scope.
Read [verification annotations and enforcement](../forge/references/verification.md) before
authoring obligations, test mappings, environment profiles or native live-test entrypoints.
Make connected user journeys on representative deployed infrastructure the primary product
acceptance evidence. Define realistic workloads, measurable outcomes and environment fidelity;
unit tests, mocked journeys and isolated integrations provide supporting evidence. Narrow changes
still warrant proportionate checks: do not require a whole-platform load run for a text correction.

Use model traceability to expose design gaps: actor and requirement -> observable criterion ->
architecture flow and dependencies -> verification scenario -> real test source and canonical
script. Map risk controls to negative scenarios as well as successful journeys. Review semantics,
not just whether each criterion has any test link. Declare required/additional check types on the
actual subjects, and live environment requirements for connected system tests. Strict validation
enforces mappings, source/target existence and declared dependency fidelity; it cannot prove
assertion adequacy, actual workload generation or release readiness. Proposed checks stay in
design documents until real source exists. Native tools and the existing agent own execution through `forge test`;
model validation and test mappings do not establish test success or security certification.

Flow baselines are mandatory across security, performance, resilience and operational dimensions.
Require direct step happy/failure and conditional-branch mappings; use owned applicability
exceptions for irrelevant dimensions, never for missing tests or infrastructure.

For unimplemented designs, preserve unmet obligations and report structural validity separately
from verification readiness. Missing real tests are implementation gaps, not permission to invent
source annotations or replace connected scenarios with mocks to make strict validation pass.

For conditional flows, model atomic predicates and Boolean logic, both taken/not-taken outcomes,
and every feasible truth vector. Follow [the full conditional contract](../forge/references/verification.md#full-conditional-coverage).
Define live setups and observable oracles for each vector. Treat predicate order as mapping
identity; review mappings whenever the decision changes. Pairwise does not replace full conditions.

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
