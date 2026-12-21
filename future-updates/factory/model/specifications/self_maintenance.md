---
id: self_maintenance_contract
name: Evidence-backed self-maintenance
applies_to:
- system:forge_model
requirements:
- id: maintenance_project_ownership
  name: Project-owned maintenance configuration
  statement: Ship reusable maintenance capabilities and configure Forge itself as one customer of those capabilities.
  acceptance_criteria:
  - id: maintenance_clean_initialization
    description: A fresh installed project receives minimal project-owned configuration and matching skills, without Forge repository paths, checks, environments, or architecture; initialization preserves existing source and configuration.
  - id: maintenance_json_authority
    description: Durable incident, request, session, and evidence metadata uses atomic JSON records with filesystem coordination; interrupted writes and migrations preserve records and request deduplication.
- id: maintenance_source_constraints
  name: Enforce implementation constraints
  statement: Check actual source dependencies, supported native symbols and types, and project-declared behavioral invariants in addition to model integrity.
  acceptance_criteria:
  - id: maintenance_dependency_enforcement
    description: Deliberate forbidden Python and TypeScript imports fail configured checks, including Forge model-to-CLI and current-runtime-to-legacy imports; unsupported or unresolved analysis remains explicit.
  - id: maintenance_native_contracts
    description: A broken native symbol, incompatible boundary contract, or violated configured invariant fails its relevant checker; source annotations alone cannot establish behavioral compliance.
- id: maintenance_complete_impact
  name: Complete change inventory and useful context
  statement: Start impact analysis with all changed project paths and generate context containing the affected maintenance obligations.
  acceptance_criteria:
  - id: maintenance_changed_path_inventory
    description: Added, changed, deleted, renamed, and untracked nonignored files are classified independently of crawler roots; CI, package manifests, skills, scripts, and unknown paths stay visible without requiring a customer Makefile or inventing runtime containers.
  - id: maintenance_context_obligations
    description: Context includes applicable decisions, constraints, contracts, tests, environment and recovery obligations, source identity, and matching skill/schema versions; missing mappings, unsupported analysis, and stale or contradictory guidance are disclosed. Tickets, incidents, and continuous audits consume one versioned context contract with required flows, native test mappings and architecture review obligations. Missing required references block dispatch; missing coverage and unresolved reviews block acceptance, and candidate proposals retain refreshed blockers.
- id: maintenance_execution_integrity
  name: Bind operations to exact candidate bytes
  statement: Execution and verification evidence must identify the actual script, candidate source, and deployed artifact used.
  acceptance_criteria:
  - id: maintenance_script_replacement_rejected
    description: Replacing a queued script before execution prevents the replacement from running under the original invocation identity and retains a diagnostic record.
  - id: maintenance_source_change_invalidates
    description: Changes to candidate source during verification invalidate acceptance; tests and artifacts cannot certify a different or mixed source state, and later changes make earlier evidence stale.
- id: maintenance_persistent_runner
  name: Customer-owned persistent execution
  statement: A configured customer-owned execution host monitors environments and invokes existing coding agents through their native CLIs independently of the dashboard lifetime.
  acceptance_criteria:
  - id: maintenance_runner_lifecycle
    description: Closing the dashboard does not stop an explicitly configured persistent runner; graceful shutdown, restart, heartbeat loss, and conflicting ownership preserve durable work identity without silently replaying uncertain operations.
  - id: maintenance_agent_cli_execution
    description: The selected installed Codex or Claude CLI executes in an isolated candidate checkout using its own authentication and permission controls; a missing CLI or inaccessible credential reference produces an actionable blocked state without plaintext credential fallback.
- id: maintenance_incident_detection
  name: Configured incident detection and deduplication
  statement: Convert configured consecutive failures or established anomaly conditions into one durable investigation per incident.
  acceptance_criteria:
  - id: maintenance_detection_rules
    description: Controlled observation sequences prove configured consecutive-failure, recovery, and anomaly rules; insufficient or stale baseline data cannot be presented as a verified anomaly or healthy processing.
  - id: maintenance_incident_single_dispatch
    description: Repeated observations and concurrent runners update the same incident and do not start duplicate fixes; retries are bounded, and restart after an uncertain external effect requires reconciliation before continuation.
- id: maintenance_verification_environments
  name: User-selected real verification environments
  statement: Automatically verify candidate fixes on user-configured environments with an explicit shared or isolated candidate deployment mode for each target.
  acceptance_criteria:
  - id: maintenance_environment_mode
    description: The maintainer can switch the configured target between shared and isolated deployment modes; jobs retain the selected configuration identity, shared targets serialize conflicting candidate deployments, and unavailable isolation never silently falls back to shared or production deployment.
  - id: maintenance_real_environment_evidence
    description: Verification exercises actual configured application entrypoints, services, persistence, and relevant provider sandboxes, identifies the deployed candidate, and records production-relevant configuration/topology/version/data/load differences; unavailable infrastructure or a material mismatch remains blocked or unverified without mock or localhost substitution.
  - id: maintenance_regression_proof
    description: The incident regression fails against the applicable baseline and passes against the candidate in the selected verification environment where reproducible; absent reproduction or a missing independent behavioral oracle prevents a verified-resolution claim.
  - id: maintenance_connected_journey
    description: Required complete user journeys run through actual entrypoints, participating services/provider sandboxes and durable-state readbacks in one connected execution, mapped to model flows and executed native cases with integrity-checked artifacts; separate mocked browser and API/database tests, missing service identities or skipped/missing journey steps cannot satisfy functionality acceptance.
- id: maintenance_authoritative_acceptance
  name: One authoritative check inventory
  statement: Local execution and trusted CI consume one project-owned inventory of applicable acceptance checks and affected architectural review obligations.
  acceptance_criteria:
  - id: maintenance_acceptance_gate
    description: Missing required checks, skipped-only or failed tests, stale candidate/environment/configuration evidence, unresolved required architectural reviews, and invalid artifact integrity prevent acceptance; process exit, declared done, and agent completion cannot substitute for verified acceptance.
  - id: maintenance_check_inventory_portable
    description: The same inventory drives required local and CI checks for Forge and a fresh generic project; check selection follows project configuration and change impact rather than hard-coded Forge paths or command names.
- id: maintenance_recovery_preservation
  name: Verify upgrades and recovery on actual configured targets
  statement: Project-owned recovery procedures establish preservation of application data, access boundaries, and duplicate-prevention state on the selected verification environment.
  acceptance_criteria:
  - id: maintenance_recovery_rehearsal
    description: A populated prior-version dataset on a configured nonproduction target survives upgrade interruption/resumption or backup restoration with verified relationships, permission denials, and replay/idempotency records; recovery evidence records losses, duration, cleanup, and irreversible limits.
  - id: maintenance_migration_integrity
    description: Applied migration identity and content are recorded and changes to applied migrations are detected; code rollback, schema reversal, data restoration, and external-provider reconciliation remain distinct operations with tested prerequisites.
- id: maintenance_operational_visibility
  name: Structured failures and sustained-failure visibility
  statement: Surface sanitized operational evidence and alert state in the dashboard and local logs, tied to the observed deployment revision.
  acceptance_criteria:
  - id: maintenance_diagnostic_identity
    description: Failure and recovery events include incident/run correlation, environment, affected component, observed revision or explicit unknown, timestamp, and stable diagnostic code without exposing credentials or sensitive payloads.
  - id: maintenance_business_health
    description: Controlled stalled processing and failed reconciliation trigger configured backlog-age, freshness, or sustained-failure signals despite HTTP liveness; unavailable observations and stopped observers remain distinguishable from healthy business processing.
- id: maintenance_review_authority
  name: Maintainer-controlled acceptance and production action
  statement: Autonomous investigation, code preparation, and configured dev verification produce a reviewable proposal; maintainers control merge and production deployment through existing repository and provider controls.
  acceptance_criteria:
  - id: maintenance_review_packet
    description: Each proposed fix presents production symptoms, affected/deployed revision, cause or uncertainty, changed code/model, exact candidate/environment test evidence, remaining limitations, and recovery procedure; failed or partial verification remains visible and does not close the incident.
  - id: maintenance_protected_rules
    description: Changes to tests, acceptance criteria, policies, migrations, and CI require maintainer approval; candidate changes cannot remove their own required checks or approve their own altered oracle, and later candidate edits invalidate prior approval/evidence where applicable.
  - id: maintenance_no_automatic_production_mutation
    description: Monitoring and agent preparation do not merge, deploy, restart, roll back, restore, or modify production automatically; explicit maintainer-approved actions use native provider controls, and production recovery is verified from subsequent observations rather than dev test success.
- id: maintenance_repository_audits
  name: Bounded continuous repository audits
  statement: A repository-owned controller checks real current source and periodically prepares isolated native-tested proposals without altering the operator checkout or merging.
  acceptance_criteria:
  - id: maintenance_audit_controller
    description: An explicitly configured nonproduction controller executes through public Forge maintenance commands, persists genuine run evidence, and reports failure without duplicate target dispatch.
  - id: maintenance_audit_snapshot
    description: Snapshot actual tracked and nonignored source without changing owner history or index; exclude credentials, reject external symlinks and mixed captures, and install the actual baseline and candidate separately.
  - id: maintenance_audit_bounds
    description: Reserve dispatch durably before native CLI execution, enforce configured daily and pending-review limits, and block uncertain interrupted work from automatic replay; no agent merges or deploys.

---

# Self-maintenance delivery contract

Accepted direction from the development audit discussion, 30 November 2026.
These are requirements for implementation, not claims that the autonomous loop
already exists. Existing capabilities and open gaps are identified in the linked
[implementation design](../knowledge/self-maintenance-design.md).

The intended flow is production observation, configured incident detection,
diagnosis, candidate preparation through a native coding-agent CLI, automatic
verification on the user's selected environment, and a maintainer-reviewed
proposal before merge or production deployment. Production incident closure
requires actual post-action evidence.

JSON records are canonical. Monitoring is periodic when a configured execution
host is running. The persistent customer-owned runner will extend the current
dashboard-lifetime scheduler; it is not a hosted remote dashboard feature.

Environment fidelity is evaluated for the failure being investigated. An
environment named dev does not prove production equivalence, and no environment
is assumed to match production one-to-one without evidence. Native unit tests
remain useful, but cannot replace required deployed verification. Fault injection,
restore tests, test data, and cleanup must remain within the configured target's
allowed operations and resource ownership.

This contract applies to reusable Forge product capabilities and to Forge's own
project configuration. Customer initialization remains minimal; customers supply
their own architecture, environments, operations, and CI/repository policies.
