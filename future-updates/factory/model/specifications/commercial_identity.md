---
id: commercial_identity
name: Account and CLI Access
applies_to:
- container:commercial_api
- container:commercial_browser
- container:workbench_cli
requirements:
- id: account_authority
  name: Account Authority
  statement: Use the website-verified account as the authority for billing and CLI access.
  acceptance_criteria:
  - id: project_isolation
    description: Account billing and installations are accessible only to their authenticated owner.
  - id: shared_login
    description: Only an explicit authenticated website approval issues CLI credentials; expiry, denial, replay and revocation fail closed.
- id: installation_entitlements
  name: Installation Entitlements
  statement: Issue bounded signed leases only for an account with an active subscription.
  acceptance_criteria:
  - id: bounded_installation_access
    description: Installation credentials only refresh or deactivate their own installation; no signing key is distributed to clients and offline grace cannot exceed the paid period.
---
# Acceptance boundaries

Disposable database/API and real Python-client smoke tests verify these contracts.
Production Supabase, Stripe, OS keychain and deployment configuration require rollout
acceptance. CI service-account provisioning remains a separate integration.
