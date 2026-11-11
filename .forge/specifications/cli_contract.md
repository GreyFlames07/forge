---
id: cli_contract
name: Workbench CLI Contract
applies_to:
- container:workbench_cli
requirements:
- id: named_script_execution
  name: Named Script Execution
  statement: Resolve explicit user selectors to project-owned scripts without shell interpolation or implicit
    production selection.
  acceptance_criteria:
  - id: named_script_selection
    description: Custom operation/dev.sh, test/dev.sh and deploy/staging.sh resolve through named flags;
      unknown, multiple, reserved and escaping selectors fail before execution.
  - id: execution_truth
    description: Zero exit records process success without inventing verification. Supplied evidence must match
      source identity; passing test evidence requires real cases and artifacts.
- id: durable_cli_runs
  name: Durable CLI Runs
  statement: Keep local request identity, process status and optional evidence in customer-local storage.
  acceptance_criteria:
  - id: duplicate_run_prevention
    description: Identical request IDs return the original run; changed inputs conflict. Independent scripts may
      run concurrently without Forge environment locks.
  - id: cancellation_and_uncertainty
    description: Local timeout and cancellation terminate owned process groups; Forge does not control remote
      provider jobs or promise rollback.
- id: cli_project_preservation
  name: Project Preservation
  statement: Initialize and update only managed files while preserving authored project data and skill
    edits.
  acceptance_criteria:
  - id: init_preservation
    description: Repeated initialization preserves repository identity and authored records, and modified
      skills produce conflicts.
- id: malformed_cli_boundaries
  name: Malformed CLI Boundaries
  statement: Reject malformed commands and external evidence without dispatching unintended work or losing
    durable failure state.
  acceptance_criteria:
  - id: malformed_command_rejection
    description: Invalid commands, flags, selectors and option values return usage failure without executing
      scripts or exposing tracebacks.
  - id: malformed_report_failure
    description: Malformed supplied native reports finish the run as failed; retired remote executor options
      are rejected before any script runs.
  - id: real_script_smoke
    description: Installed CLI executes single and grouped scripts, native tests and disposable local
      deployments with identity-bound artifacts and inspectable history.
- id: cli_signed_identity
  name: Signed Installation Identity
  statement: Authenticate commercial account access through configured authorities; local scripts do not
    require Forge production approvals or per-operation entitlement.
  acceptance_criteria:
  - id: lease_verification
    description: Invalid signatures, wrong audience and expired leases fail while signed bounded grace
      remains visible.
---
# Workbench CLI

Local Bash execution, model tooling and client integration are covered by CLI tests.
Hosted commercial services, production provider recipes and shared worker control are
separate acceptance work; contract fixtures do not prove those deployments exist.
