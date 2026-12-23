# Deployed acceptance and CI/CD design

Use this guidance when designing or reviewing CI/CD, release gates or deployed acceptance.
Prioritize real infrastructure as the product acceptance authority. Discover the project's
existing provider, deployment targets, CI, native scripts and mandatory journeys before choosing
tools. Preserve the chosen stack; do not introduce a factory or replace working CI unnecessarily.
Design-only requests produce model records and an implementable handoff. Implement pipeline
configuration only when implementation is authorized; this guidance does not authorize cloud
resource creation, deployment or production access.

## Default delivery contract

For deployed products, design this sequence as an externally enforced pipeline:

1. Identify the candidate with the current target-branch changes included. Build immutable
   artifacts and record their digests, source identity and material configuration.
2. Deploy the candidate to an isolated acceptance environment on the intended real provider.
   Verify readiness and the deployed revision before testing. Use real managed dependencies,
   authentication and routing for the journeys' declared scope.
3. Run mandatory connected journeys against that deployment through canonical native scripts.
   Assert visible outcomes, persisted state and asynchronous completion. Unit tests, mocks,
   emulators and separate API/database suites support diagnosis; they do not replace the deployed
   journey. Follow [verification design](../../forge-architect/references/verification-design.md)
   for workloads, negative cases and environment fidelity.
4. Publish an authoritative required merge check only after deployment, preflight and every
   mandatory scenario succeed for that candidate. Missing infrastructure, empty test selection,
   skipped mandatory tests, timeouts, cancellations and unavailable evidence must block clearance.
5. Invalidate clearance when source, target branch or material deployment inputs change. Use a
   merge queue with checks on the merge-group candidate, or an equivalent serialized process
   that validates the exact prospective merged source. Specify event/status wiring explicitly;
   a PR-head pass alone does not establish that concurrent changes work together.
6. After merge, automatically promote the tested artifacts to production. Bind authorization
   to the validated source tree, artifact digests and configuration; account explicitly for merge
   or squash commits whose hashes differ. If the merged content or required build inputs differ,
   revalidate before production rather than rebuilding an unverified artifact under the old pass.
7. Verify production readiness and critical journeys, progress traffic under explicit health/error
   budgets, and define stop/rollback behavior. Serialize promotions or prevent older releases
   from superseding newer ones. Specify migration compatibility and recovery where data changes
   make application rollback insufficient. Keep production tests safe for customer data.

Merge is the default release authorization once the required gates pass. Preserve additional
approvals required by the project; do not add a mandatory manual production approval by default.
Define affected acceptance scope from requirements, dependency impact and risk. Any reduced
scope or non-deployed product exception needs rationale and ownership; it must not silently turn
missing live evidence into success. For a local CLI, use its real installed runtime and native
journeys rather than inventing a cloud service. Document what is exercised: deployed acceptance
does not prove every line executed or exclude every defect.

## Keep enforcement independent of the code author

- The coding agent's narrative, sandbox exit status and authored model mappings cannot grant
  merge or production permission. Independent CI owns the required result, tied to the candidate
  and expected status provider. Distinguish a platform's skipped/neutral status from actual
  execution of all mandatory scenarios; design a final gate that verifies completeness.
- Protect branches and gate definitions from agent bypass. Require independent review for
  changes to acceptance tests, selection, CI policy, deployment identity and infrastructure
  permissions. Prefer centrally controlled or protected policy where the project supports it;
  merely naming a required job does not prevent a PR from weakening its implementation.
- Separate build, acceptance deployment and production identities. PR code and acceptance
  runtimes must not receive production credentials or permission to approve/forge their own
  clearance. A privileged deploy step must not execute arbitrary PR scripts with its identity.
  State how trusted orchestration separates those steps and limits acceptance-project access.
- Isolate acceptance data and concurrent runs, bound resource lifetime/cost, and clean up on
  success, failure and cancellation. Check cleanup without letting it overwrite the original
  acceptance result. Shared mutable staging needs explicit serialization and reset semantics.
- Retain native evidence outside Forge: candidate/base identity, artifact digests, deployment
  revision/target, configuration identity, selected/executed tests, assertions, logs and outcome.
  Verify identity continuity rather than trusting a green badge or generated summary.

## Google Cloud application

When Google Cloud is the project's target, a suitable starting design is Cloud Build for CI,
Artifact Registry for immutable artifacts, the project's actual Google Cloud services for
acceptance, and Cloud Deploy for supported production targets. Existing GitHub Actions or other
CI can enforce the same contract; provider choice alone does not supply the gates.

Use a separate acceptance project where appropriate and represent the actual dependencies
(for example Cloud SQL, Pub/Sub, storage, secrets and worker services). For Cloud Run, isolated
services or tagged revisions can expose a candidate URL; a tag alone does not isolate databases,
queues, IAM or side effects. Keep production traffic separate until rollout policy permits it.
Verify current provider documentation and repository settings before selecting concrete trigger,
merge-queue, rollout or identity mechanisms. Do not assume PR triggers also handle merge groups.

## Model and review handoff

Record the delivery contract as requirements with observable criteria, C1/C2 trust boundaries
and deployment topology, flows with failure/retry paths, decisions and verification design.
Use supported records and scoped knowledge prose for details the schema cannot express.
Planned test implementations stay explicitly proposed until real native source exists.

Include negative acceptance scenarios proving the gates reject failed deployment, wrong revision,
missing dependencies, skipped mandatory tests, stale candidate evidence and unauthorized promotion.
Trace criteria to actual test source and canonical commands as implementation becomes available.
Review existing configurations against the contract rather than treating declarations as proof.
Report design completeness, static model validity and observed native execution separately.
Forge remains the architecture layer: external CI/provider tools enforce gates, run scripts,
retain results and roll out releases. Do not add an execution runtime or results store to Forge.
