---
id: cli_contract
name: Workbench CLI Contract
applies_to:
- container:workbench_cli
- container:commercial_browser
requirements:
- id: customer_installation
  name: Customer installation lifecycle
  applies_to:
  - container:workbench_cli
  - container:commercial_browser
  - flow:install_open_source_forge
  - flow:install_open_source_forge/step:website
  - flow:install_open_source_forge/step:download
  - flow:install_open_source_forge/step:install
  - flow:install_open_source_forge/step:dashboard
  statement: Install Forge from one website command without customer-managed Python or wheel files, and support safe upgrade and uninstall.
  acceptance_criteria:
  - id: customer_install_lifecycle
    description: A native platform bundle includes its interpreter, dependencies, dashboard and skills; a checksum-verified website install creates the user-local forge and forge-model commands with shared active-runtime protection, upgrade verifies a staged runtime before switching, failures retain the working release, and uninstall preserves project files, agent skills, credentials and remote state.
  - id: github_pages_installation
    description: The public website is served entirely as static files under a root or repository
      base path; direct links and refreshes work, pricing and identity pages are absent, and install
      and upgrade use verified public release assets including signed HTTPS redirects.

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
- id: cli_open_source_access
  name: Account-Free Open Source Access
  statement: Installation, local modeling, project operations and updates require no Forge account,
    activation, subscription or commercial service.
  acceptance_criteria:
  - id: account_free_cli
    description: The public CLI exposes no account login or licensing commands and local initialization
      works without account configuration or external account requests.
- id: cli_signed_identity
  name: Historical Signed Installation Identity
  statement: Retained commercial-client tests document historical behavior only; these clients are not
    reachable through the open-source CLI or used as operation gates.
  acceptance_criteria:
  - id: lease_verification
    description: Historical client fixtures retain signature and expiry regression coverage; they are
      not an open-source installation or release requirement.
---
# Workbench CLI

Local Bash execution, model tooling and client integration are covered by CLI tests.
Commercial accounts and subscriptions are retired. Provider permissions and customer-owned cloud
control remain separate from Forge installation; fixtures do not prove hosted deployments exist.
