---
id: identity_boundary
name: Identity boundary
applies_to:
- system:team_notes
requirements:
- id: verified_membership
  name: Verified membership
  statement: Accept an organization identity only after verifying issuer, audience, signature, nonce and
    current membership.
  category: security
  applies_to:
  - container:application
  acceptance_criteria:
  - id: reject_invalid_identity
    description: Reject expired, wrong-audience, wrong-issuer and invalid-signature identity tokens.
  - id: revoked_membership
    description: A removed membership cannot start or reuse a valid organization session.
- id: sensitive_transport
  name: Sensitive transport
  statement: Keep tokens, note bodies and recipient lists out of diagnostics and use encrypted external
    transport.
  category: security
  applies_to:
  - container:application
  - container:worker
  acceptance_criteria:
  - id: redacted_failures
    description: Failure logs include correlation and job IDs without tokens or note contents.
---
# Identity boundary

This is a target integration contract, not an implemented identity provider.
The local tests supply organization identifiers directly. Production identity
verification is required before treating those identifiers as trusted.
