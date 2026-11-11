---
id: commercial_identity
name: Commercial Identity and Project Ownership
applies_to:
- container:commercial_api
- container:commercial_browser
- container:workbench_cli
requirements:
- id: workspace_authority
  name: Workspace Authority
  statement: Use website-verified identity and workspace membership as the authority for projects and billing.
  acceptance_criteria:
  - id: tenant_isolation
    description: Possessing an organisation or project UUID never grants access; guests see only explicitly assigned projects.
  - id: shared_login
    description: Only an explicit authenticated website approval issues CLI credentials; expiry, denial, replay and revocation fail closed.
- id: stable_project_binding
  name: Stable Project Binding
  statement: Persist backend-generated project UUIDs in committed JSON settings without storing credentials.
  acceptance_criteria:
  - id: retry_safe_creation
    description: Concurrent or retried creation with the same request returns one project; changed inputs conflict and CLI retries preserve the request key.
  - id: shared_project_settings
    description: Clones retain the same project UUID and require current access; legacy descriptors migrate without losing authored model data.
- id: organisation_subscription
  name: Organisation Subscription
  statement: One subscription covers the workspace without per-project or per-member charges.
  acceptance_criteria:
  - id: invitation_capacity
    description: Current verified website identities can accept authorised invitations regardless of historical seat quantity; invitations never change billing.
  - id: retired_seat_purchase
    description: Retired seat purchase endpoints return 410 without calling the payment provider.
- id: installation_entitlements
  name: Installation Entitlements
  statement: Issue bounded signed leases only for an authorised member of an active paid workspace.
  acceptance_criteria:
  - id: bounded_installation_access
    description: Installation credentials only refresh or deactivate their own installation; no signing key is distributed to clients and offline grace cannot exceed the paid period.
---
# Acceptance boundaries

Disposable database/API and real Python-client smoke tests verify these contracts.
Production Supabase, Stripe, OS keychain and deployment configuration require rollout
acceptance. Invitations are visible after verified sign-in; outbound email delivery and
CI service-account provisioning are separate integrations.
