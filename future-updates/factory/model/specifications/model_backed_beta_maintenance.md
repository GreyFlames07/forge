---
id: model_backed_beta_maintenance
name: Model-backed beta maintenance through an external factory
applies_to:
- system:forge_model
requirements:
- id: beta_factory_boundary
  name: Preserve the five-layer ownership boundary
  category: constraint
  statement: Stock OpenInspect owns sessions, automations, execution and sandbox orchestration; Forge supplies the system model, scoped context, guidance and evidence relationships across intake, execution, coding, delivery and observation.
  acceptance_criteria:
  - id: beta_factory_single_authority
    description: One connected maintenance run links an external ticket, factory workflow, agent session, candidate revision, verification results, deployment and incident; no second Forge ticket scheduler or workflow-state authority is required.
  - id: beta_model_runtime_separation
    description: Model export retains architecture, requirements and test relationships without storing workflow stage status or current test pass/fail in authored architecture records; missing and unsupported context is visible.
- id: beta_durable_workflow
  name: Resume a bounded repair workflow safely
  category: functional
  statement: Native OpenInspect sessions and automations recover or reconcile interrupted repair work without bypassing gates or duplicating external effects; this integration does not maintain a second durable workflow runtime.
  acceptance_criteria:
  - id: beta_workflow_restart
    description: Restart the coordinator during an agent stage and during an approval wait; committed results survive, the approval remains pending and a stale completion cannot advance a newer attempt.
  - id: beta_workflow_effect_reconciliation
    description: Interrupt dispatch, pull-request creation and deployment after the provider accepts but before local acknowledgement; recovery finds the original effect or parks the stage as unknown instead of blindly issuing a second mutation.
  - id: beta_workflow_candidate_binding
    description: A changed candidate revision, artifact, workflow version, target or applicable policy invalidates affected downstream evidence and approval; retry preserves the run's frozen definition and records a new attempt.
  - id: beta_workflow_limits
    description: Exhaust the configured attempt, time or spend budget and revoke project access during a run; further dispatch stops, the reason is visible and authorised cancellation prevents new stages while preserving uncertain effects for reconciliation.
- id: beta_loop_authoring
  name: Configure native factory automations
  category: functional
  statement: Users configure and trigger work using native OpenInspect sessions and automations. Forge adds model context without a separate workflow editor or execution format.
  acceptance_criteria:
  - id: beta_loop_create_publish_run
    description: Create and edit a native automation, save and reload its configuration, trigger it through its configured native intake path and inspect the resulting native session with the correct repository and model context; no LOOP canvas or model-to-LOOP controls are present.
  - id: beta_loop_validation_and_policy
    description: Invalid native automation configuration, unauthorised triggers or targets and attempts to weaken subscription billing or release policy fail before execution with actionable errors.
  - id: beta_loop_versions_and_rework
    description: Changes to automation configuration do not silently change the source, account or release authority of active work. Native retries are bounded and invalidate affected downstream evidence and approvals without blindly replaying completed deployments.
- id: beta_unified_ui
  name: Inspect the model while using the stock factory
  category: functional
  statement: Stock OpenInspect supplies the factory interface. Forge supplies CLI model inspection and its existing independent model UI; model-guided coding does not require a fork or an embedded Forge sidebar.
  acceptance_criteria:
  - id: beta_ui_connected_navigation
    description: In a native session, retrieve and inspect the correct repository's model and candidate-linked evidence through Forge's CLI; any viewer links retain explicit source identity, and native project access remains protected. No custom factory UI is required.
  - id: beta_ui_shared_model_components
    description: The existing Forge CLI and model viewer use the canonical model engine and retain repository/revision and freshness information. No separate model implementation is maintained inside OpenInspect, and model viewing exposes neither arbitrary filesystem access nor deployment credentials.
- id: beta_codex_subscription
  name: Use the selected ChatGPT subscription without implicit API billing
  category: constraint
  statement: Codex stages use an explicitly connected ChatGPT subscription account and never automatically fall back to API-key billing or another provider account.
  acceptance_criteria:
  - id: beta_codex_subscription_selection
    description: A real unattended example run records subscription-account authentication for its Codex session; child stages inherit the selected billing mode and no API-key fallback is configured or invoked.
  - id: beta_codex_allowance_pause
    description: Exhausted subscription allowance or expired authentication pauses affected work with a visible resumable reason; retries preserve the chosen account and do not switch to API billing, while infrastructure costs remain separately disclosed.
- id: beta_sentry_intake
  name: Admit real incidents using the free Sentry account
  category: functional
  statement: Each configured application reports attributable incidents to Sentry cloud Free and an account-permitted automatic intake path creates bounded, deduplicated maintenance work.
  acceptance_criteria:
  - id: beta_sentry_free_capability
    description: With the actual free account and no trial-only entitlement, trigger a controlled error and prove the selected webhook or documented scheduled read path receives it unattended; unavailable automatic access is reported as blocked and does not trigger a paid upgrade.
  - id: beta_sentry_release_mapping
    description: A real application error resolves to the configured repository, environment and exact deployed revision using release and deployment records; missing or conflicting identity enters triage without autonomous patch dispatch.
  - id: beta_incident_deduplication
    description: Concurrent duplicate deliveries, repeated events in one incident episode and restart replay produce one active repair workflow; conflicting event identity is rejected and an old release event cannot close a new-release incident.
  - id: beta_sentry_privacy_and_health
    description: Captured telemetry excludes configured sensitive fields; readable source locations resolve for the test release, and quota exhaustion, intake authentication failure or missing telemetry appears as unknown rather than healthy.
- id: beta_forge_stage_contract
  name: Bind model context and stage results to actual source
  category: functional
  statement: Factory stages consume a versioned Forge context/result contract with explicit source identity, model references, obligations, evidence and unresolved blockers.
  acceptance_criteria:
  - id: beta_context_scope_and_freshness
    description: Two different example tasks receive distinct scoped context with required constraints and flows preserved; a changed source or intent forces context refresh and missing model references or unmodelled code remain visible.
  - id: beta_stage_result_validation
    description: Reject malformed, stale, oversized, path-escaping or secret-bearing result artifacts; agent prose and process exit alone cannot complete verification, release or recovery stages.
- id: beta_factory_skills
  name: Rewrite skills for bounded factory stages
  category: functional
  statement: Canonical Forge skills guide agents inside factory-owned stages and preserve model maintenance without owning scheduling, review authority, release authority or incident closure.
  acceptance_criteria:
  - id: beta_skills_installed_journey
    description: Fresh Codex and Claude sessions using the installed skill bundle can consume a stage assignment, retrieve Forge context, produce the declared result and hand control back without creating another scheduler or requiring Forge-owned ticket state.
  - id: beta_skills_permissions_and_preservation
    description: A skill update preserves user modifications and a clean reinstall resolves all bundled references; prompts requesting fabricated evidence, self-approval or an unapproved release do not grant those actions at the coordinator boundary.
- id: beta_native_verification
  name: Verify the repaired user journey on real infrastructure
  category: quality
  statement: Repair acceptance requires regression evidence and connected application E2E on a candidate-specific nonproduction deployment using native tooling.
  acceptance_criteria:
  - id: beta_reproduction_and_regression
    description: The controlled defect fails before the patch and passes afterwards through a native regression case, with actual commands, reports and source identity retained.
  - id: beta_connected_preview_verification
    description: One native E2E case traverses the affected user journey through the real preview, participating services and persistence, verifies the deployed candidate and reads back durable state; mocked or missing dependencies remain explicitly unverified.
- id: beta_release_and_recovery
  name: Separate deployment authority from coding
  category: security
  statement: Native CI and deployment controls enforce candidate-specific release policy; coding sandboxes cannot grant approval or obtain production deployment credentials.
  acceptance_criteria:
  - id: beta_release_approval_enforcement
    description: An unauthorised actor, stale approval, agent-authored policy change and mismatched artifact each fail at the release boundary; the configured approved candidate can be promoted through the application's native mechanism.
  - id: beta_recovery_observation
    description: A failed release health check exercises the configured rollback or escalation procedure, reconciles the actual deployed artifact and preserves data; insufficient traffic or missing signals cannot be reported as recovered.
  - id: beta_incident_input_boundary
    description: Invalid ingress credentials, cross-project references and incident text requesting secret disclosure or arbitrary tool access cannot expand the sandbox's allowed repository, network or release permissions.
- id: beta_rollout_preservation
  name: Introduce the factory without losing existing projects
  category: constraint
  statement: Prove the platform on isolated examples before Ostire acceptance, preserve existing customer records and retire duplicated Forge runtime capabilities only after a verified replacement.
  acceptance_criteria:
  - id: beta_example_then_ostire
    description: Preserve connected example evidence before running the equivalent journey on the selected Ostire nonproduction target; every additional application has its own model, target, telemetry and acceptance evidence.
  - id: beta_migration_and_restore
    description: Rehearse upgrade, interruption and restoration of populated factory records; supported legacy Forge ticket/evidence links remain readable and restoring a backup cannot silently replay completed deployments.
---
# Model-backed beta maintenance

Status: revised requirements, 20 December 2026. The ForgeFactory UI fork is archived.
The active integration targets Forge CLI and skills inside stock OpenInspect; this specification
does not establish completed sandbox integration, cloud execution or beta acceptance.

Forge supplies the architecture model, CLI and guidance. Stock OpenInspect retains ownership of the factory,
native sessions, automation triggers, sandbox execution and delivery. LoopForge integration and
custom workflow authoring/runtime and a maintained factory UI fork are outside the revised scope. Historical requirement and
criterion IDs are retained for reference continuity; their names and acceptance now describe the
native automation boundary.

The implementation sequence, skill changes and verification boundaries are in
[the delivery plan](../knowledge/openinspect-beta-maintenance-plan.md).

The first beta acceptance journey uses native incident intake, a repair session, PR verification
and human release approval. Codex uses an explicitly connected ChatGPT subscription with no silent
API billing fallback; infrastructure costs remain separate. Sentry cloud Free is the baseline,
subject to proving account-permitted automatic intake. Ostire is final customer acceptance after
an isolated connected example succeeds. No second application is assumed.
