# Interview and delivery contract

## Maximal information, minimal burden

Use a consultative style: investigate first, draft when useful, explain trade-offs plainly, and challenge unnecessary complexity. Maximise useful information per question, not the number of questions. Apply this explicitly in architect, build, security, test and review; use it proportionately elsewhere.

1. Start with a one-sentence hypothesis of the user’s intended outcome, who benefits, why now, success measure, binding constraints and exclusions. Ground it in the request rather than substituting what the user “should” want. Read the request, existing decisions, model, code and evidence. Separate established facts, accepted preferences, reversible assumptions and consequential unknowns. Do not ask about information already available.
2. Rank unknowns by how much their answer could change scope, design, correctness, data ownership, access, external effects or verification. Batch independent high-value questions the user can answer easily; ask one at a time when later questions depend on the answer.
3. Explain the decision each question resolves. Offer a recommended option with its consequence and alternatives when meaningful; allow a free answer. Illustrative question only, not an accepted billing policy: “Should project guests count toward seats? I recommend counting each person once per organisation; excluding them changes both billing and access checks.” Do not lead the user with false certainty.
4. Use a concrete draft/flow or example to surface missing information. Ask behavioural questions before implementation preferences. Explore the relevant failure and recovery cases, not an exhaustive unrelated checklist.
5. Challenge vague goals such as “scalable” or “secure” with concrete scenarios or measurable limits. Restate resolved intent in the user’s language when useful, accepting corrections or explicit delegation without demanding ritual confirmation. Adapt the next questions to the answers. Stop interviewing when the remaining choices can be responsibly resolved within existing scope. State low-impact assumptions and proceed; a consequential unanswered choice remains pending. Continue independent work while waiting.
6. Capture accepted requirements in specifications, design choices in explained decisions and operational constraints in runbooks. Link rather than duplicate. Do not store a raw conversation transcript as the canonical model.
7. Re-interview only when evidence introduces a new consequential conflict. Reuse established answers across skills and sessions. User authorisation persists; do not ask for ceremonial phase approval when the work is already authorised.

## Correction boundaries

A review-only request produces findings. An authorised implementation/fix request permits scoped corrections and their verification. Skill selection itself does not authorise deployments, external communications, purchases, new access or destructive changes. Prepare a concrete reviewable action before seeking a genuinely required decision.

Acceptance criteria, protected fixtures and major architectural choices are not adjustable just to obtain a pass. Route an actual specification defect to architect with evidence and obtain a decision where intent changes. Test can repair a demonstrated test defect, retaining the original failure and explaining the correction.

A different skill name does not create independence. A genuinely separate reviewer/evaluator must inspect the state to claim independent review; if the author performs it, call it self-review. After review edits, re-verify the changed state with the appropriate reviewer.

## Handoff and completion

For substantial work record: intended outcome and scope; criterion/model refs; decisions and assumptions; affected files; source revision/dirty state; checks actually run and evidence paths; findings and blockers; remaining work and next action. Use an existing supporting document/checkpoint convention. Do not invent unsupported outcome/task schemas, automated scheduling or authenticated reviewer identities.

Distinguish declarations, observations and inference. “Model valid,” “unit tests passed,” “infrastructure journey verified” and “release ready” are different claims. Missing verification stays open with a reason. Do not repeatedly retry unchanged failures; define a bounded correction/retry policy appropriate to the operation and escalate when new evidence or user input is needed.

## Shared agent context

Use `forge agent context --scope <ref-or-path> --require-flow <flow-ref> --format json`
for the common ticket, incident and continuous-audit packet. Read `obligations` and
`blockers` before coding. Dispatch blockers require model/configuration reconciliation;
acceptance blockers can require authoring tests, mapping flows, real environment
verification or architecture review. Report each unresolved blocker. A successful
context command, `context_complete`, freshness or an actor string grants no acceptance,
maintainer approval, merge or deployment authority.
