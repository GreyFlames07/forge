# Commercial identity and entitlement contract

The marketing website/API is the authority. See [the architecture](../../apps/marketing/docs/architecture.md) for ownership, migration, security and offline rules.

## Human identity

- `GET /api/cli/config`: public origin, issuer, client ID and Ed25519 public keys; the explicitly configured HTTPS origin is the trust anchor.
- Form `POST /oauth/device/code`: `client_id=forge-cli`; returns a random device code, user code, verification URI, expiry and polling interval.
- Website-only `POST /api/cli/approve`: verified Supabase session, `userCode`, `decision=approve|deny`. Approval grants access as this person, not as a caller-selected account.
- Form `POST /oauth/token`: device grant or refresh grant. Tokens rotate and are stored in the OS keychain. Device codes are one-use; pending, slow-down, denied, expired and invalid grants are explicit.
- `GET /api/cli/me`, `GET /api/cli/sessions`, `DELETE /api/cli/sessions/:id`, `POST /api/cli/logout`: authenticated identity and owned session lifecycle.

## Organisations and projects

`GET/POST /api/workspaces` lists memberships or creates an organisation (`name`, `requestId`). `GET/POST /api/workspaces/:id/projects` lists accessible projects or atomically creates one (`name`, `requestId`). `GET /api/projects/:id` verifies project access. All IDs are server-issued UUIDs. Same-request retries return the original identity; changed inputs conflict.

Membership, invitation and paid-capacity endpoints are enforced by the backend. Project roles do not grant cloud access. The website explicitly displays seat changes and requires owner confirmation before changing Stripe quantity. No repository registration is required.

## Installation grants

JSON `POST /api/installations/activate` receives `organization` (workspace UUID), `request_id`, and a random `installation_token` prefixed `forge_install_` followed by 43 base64url characters. The CLI persists that registration in the keychain before submission. The server stores only its hash; repeating the exact request returns the same installation ID. Different actors, organisations or secrets cannot claim the request.

`refresh` and `deactivate` receive `installation_id` and `organization`. Installation credentials are restricted to those two endpoints and their own installation. Human CLI tokens can activate and manage their own installations.

Activation/refresh returns `installation_id` and an EdDSA JWT `lease`; activation echoes the registration's installation token over TLS. Required claims: `iss`, `aud=forge-entitlement`, `sub` (Supabase user), `iat`, `nbf`, `exp`, `valid_until`, `installation_id`, `organization`. Client verifies pinned issuer/key ID/algorithm/audience/time and installation identity. Refresh cannot replace the cached installation. Deactivation revokes remote credentials and removes the local lease.

Valid leases last at most one hour, with up to 24 hours grace capped by paid period end. Issuance checks current membership, active subscription, paid capacity and observation freshness. Online APIs always use current membership; offline revocation takes effect by expiry. Read/export/recovery remain available; optional operation entitlement policy is unchanged.

Human login, installation credentials, signed leases and provider credentials are separate. No project source, scripts, results, secrets or full model snapshots are uploaded for licensing. CI identity provisioning and production deployment approval issuance are not supplied by the account pairing flow.
