---
id: flow_verification
name: Flow verification contracts
applies_to:
- system:forge_model
requirements:
- id: flow_compile_documentation_01
  name: Compile documentation reports invalid source and recovers
  statement: The real model CLI rejects an invalid symbol, then emits and persists a clean snapshot after
    repair.
  applies_to:
  - flow:compile_documentation
  - flow:compile_documentation/step:compile
  acceptance_criteria:
  - id: flow_compile_documentation_01_behavior
    description: The real model CLI rejects an invalid symbol, then emits and persists a clean snapshot
      after repair.
- id: flow_compile_model_pipeline_02
  name: Compile pipeline preserves source without executing it
  statement: Crawling emits deterministic source evidence without executing source and rejects a broken
    symbol anchor.
  applies_to:
  - flow:compile_model_pipeline
  - flow:compile_model_pipeline/step:read
  - flow:compile_model_pipeline/step:extract
  - flow:compile_model_pipeline/step:validate
  - flow:compile_model_pipeline/step:emit
  acceptance_criteria:
  - id: flow_compile_model_pipeline_02_behavior
    description: Crawling emits deterministic source evidence without executing source and rejects a broken
      symbol anchor.
- id: flow_inspect_system_context_03
  name: Local preview exports the forge self-model instead of the bundled example
  statement: Chromium requests the real local exporter, checks Forge identity and source content, and
    renders the system.
  applies_to:
  - flow:inspect_system_context
  - flow:inspect_system_context/step:request
  - flow:inspect_system_context/step:export
  - flow:inspect_system_context/step:inspect
  acceptance_criteria:
  - id: flow_inspect_system_context_03_behavior
    description: Chromium requests the real local exporter, checks Forge identity and source content,
      and renders the system.
- id: flow_inspect_system_context_04
  name: Real model inspection retains context through a failed refresh and recovers
  statement: A failed HTTP refresh retains the rendered model and a later successful refresh clears the
    error.
  applies_to:
  - flow:inspect_system_context
  - flow:inspect_system_context/step:request
  - flow:inspect_system_context/step:inspect
  acceptance_criteria:
  - id: flow_inspect_system_context_04_behavior
    description: A failed HTTP refresh retains the rendered model and a later successful refresh clears
      the error.
- id: flow_authorize_cli_05
  name: Device pairing and slow down
  statement: The CLI polls substituted device responses, honors slow-down and pending responses, and stores
    issued credentials.
  applies_to:
  - flow:authorize_cli
  - flow:authorize_cli/step:request
  - flow:authorize_cli/step:issue
  acceptance_criteria:
  - id: flow_authorize_cli_05_behavior
    description: The CLI polls substituted device responses, honors slow-down and pending responses, and
      stores issued credentials.
- id: flow_authorize_cli_06
  name: Requires explicit approval with the code from the terminal
  statement: The browser requires explicit approval of a terminal code before sending the device approval
    request; API is substituted.
  applies_to:
  - flow:authorize_cli
  - flow:authorize_cli/step:approve
  acceptance_criteria:
  - id: flow_authorize_cli_06_behavior
    description: The browser requires explicit approval of a terminal code before sending the device approval
      request; API is substituted.
- id: flow_authorize_cli_07
  name: Pairs the website identity, rotates refresh credentials, blocks replay and revokes sessions
  statement: The real API and Postgres issue and rotate credentials, reject replay and enforce revocation
    with a substituted identity provider.
  applies_to:
  - flow:authorize_cli
  - flow:authorize_cli/step:issue
  acceptance_criteria:
  - id: flow_authorize_cli_07_behavior
    description: The real API and Postgres issue and rotate credentials, reject replay and enforce revocation
      with a substituted identity provider.
- id: flow_authorize_cli_08
  name: Device denial never stores credentials
  statement: Device denial never stores credentials.
  applies_to:
  - flow:authorize_cli
  - flow:authorize_cli/step:issue
  acceptance_criteria:
  - id: flow_authorize_cli_08_behavior
    description: Device denial never stores credentials.
- id: flow_checkout_subscription_11
  name: Serializes repeated checkout, has account metadata and never trusts a return url
  statement: Real API and Postgres serialize checkout and send account-owned metadata to the substituted
    Stripe provider.
  applies_to:
  - flow:checkout_subscription
  - flow:checkout_subscription/step:prepare
  - flow:checkout_subscription/step:create
  acceptance_criteria:
  - id: flow_checkout_subscription_11_behavior
    description: Real API and Postgres serialize checkout and send account-owned metadata to the substituted
      Stripe provider.
- id: flow_checkout_subscription_12
  name: Hands the checkout secret to the provider and requires its completion callback
  statement: The real checkout wrapper passes its secret only to the substituted Stripe SDK and reports
    completion only from the provider callback.
  applies_to:
  - flow:checkout_subscription
  - flow:checkout_subscription/step:collect
  acceptance_criteria:
  - id: flow_checkout_subscription_12_behavior
    description: The real checkout wrapper passes its secret only to the substituted Stripe SDK and reports
      completion only from the provider callback.
- id: flow_checkout_subscription_13
  name: Shows a recoverable provider failure without reporting payment completion
  statement: A substituted Stripe render failure shows recovery guidance without reporting a completed
    payment.
  applies_to:
  - flow:checkout_subscription
  - flow:checkout_subscription/step:collect
  acceptance_criteria:
  - id: flow_checkout_subscription_13_behavior
    description: A substituted Stripe render failure shows recovery guidance without reporting a completed
      payment.
- id: flow_checkout_subscription_14
  name: Blocks a second subscription before webhook delivery
  statement: Reconciliation discovers an existing subscription through substituted Stripe before allowing
    a duplicate purchase.
  applies_to:
  - flow:checkout_subscription
  - flow:checkout_subscription/step:refresh
  acceptance_criteria:
  - id: flow_checkout_subscription_14_behavior
    description: Reconciliation discovers an existing subscription through substituted Stripe before allowing
      a duplicate purchase.
- id: flow_reconcile_billing_events_15
  name: Deduplicates signed webhook events and retries current-state reconciliation
  statement: Signed fixture events reach the real API and Postgres; duplicate delivery is idempotent,
    substituted provider outage records a retry, and recovery persists current billing state.
  applies_to:
  - flow:reconcile_billing_events
  - flow:reconcile_billing_events/step:deliver
  - flow:reconcile_billing_events/step:receive
  - flow:reconcile_billing_events/step:drain
  - flow:reconcile_billing_events/step:lookup
  - flow:reconcile_billing_events/step:record
  acceptance_criteria:
  - id: flow_reconcile_billing_events_15_behavior
    description: Signed fixture events reach the real API and Postgres; duplicate delivery is idempotent,
      substituted provider outage records a retry, and recovery persists current billing state.
- id: flow_refresh_installation_access_28
  name: Headless activation refresh deactivation
  statement: The CLI uses real loopback HTTP and verifies signed fixture leases through activation, refresh
    and deactivation.
  applies_to:
  - flow:refresh_installation_access
  - flow:refresh_installation_access/step:request
  - flow:refresh_installation_access/step:verify
  acceptance_criteria:
  - id: flow_refresh_installation_access_28_behavior
    description: The CLI uses real loopback HTTP and verifies signed fixture leases through activation,
      refresh and deactivation.
- id: flow_refresh_installation_access_29
  name: Issues account leases, isolates installations and rechecks subscription state
  statement: Real API and Postgres sign leases, isolate installation credentials and reject refreshed
    access after subscription cancellation.
  applies_to:
  - flow:refresh_installation_access
  - flow:refresh_installation_access/step:authorize
  acceptance_criteria:
  - id: flow_refresh_installation_access_29_behavior
    description: Real API and Postgres sign leases, isolate installation credentials and reject refreshed
      access after subscription cancellation.
- id: flow_execute_project_operation_30
  name: Named custom and single script
  statement: Actual CLI script execution resolves named scripts and persists successful execution results.
  applies_to:
  - flow:execute_project_operation
  - flow:execute_project_operation/step:resolve
  - flow:execute_project_operation/step:reserve
  - flow:execute_project_operation/step:dispatch
  - flow:execute_project_operation/step:collect
  - flow:execute_project_operation/step:persist
  acceptance_criteria:
  - id: flow_execute_project_operation_30_behavior
    description: Actual CLI script execution resolves named scripts and persists successful execution
      results.
- id: flow_execute_project_operation_31
  name: Missing and mismatched evidence
  statement: The runner rejects missing and mismatched evidence instead of trusting a successful process
    exit.
  applies_to:
  - flow:execute_project_operation
  - flow:execute_project_operation/step:collect
  acceptance_criteria:
  - id: flow_execute_project_operation_31_behavior
    description: The runner rejects missing and mismatched evidence instead of trusting a successful process
      exit.
- id: flow_checkout_selection
  name: Choose subscription checkout
  statement: Selecting monthly checkout sends the embedded checkout request and displays the checkout
    screen using a substituted account API and checkout provider.
  applies_to:
  - flow:checkout_subscription
  - flow:checkout_subscription/step:choose
  acceptance_criteria:
  - id: flow_checkout_selection
    description: Selecting monthly checkout sends the embedded checkout request and displays the checkout
      screen using a substituted account API and checkout provider.
---
# Flow verification charter

Cover every declared container and component flow with individually identified native tests.
Use the existing flow contracts as the oracle. Check invalid anchors, denied authorization,
replayed requests, corrupt snapshots, revoked membership and malformed local evidence.

Real local boundaries include the model CLI, filesystem, Git, Chromium, API and disposable
Postgres. GitHub, Stripe and hosted identity responses are substituted where stated.
These mappings describe test obligations; they are not execution results or evidence of
live hosted-provider acceptance. Provider consent, payment collection and delivery are
contract-tested only. Native reports remain the authority for pass, fail and skip results.
