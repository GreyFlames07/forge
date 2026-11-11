# Organisation, project and shared-login delivery

Implemented on 3 November 2026. The marketing website/API is the account authority.
Supabase remains the human identity provider. The backend owns organisation and project
UUIDs; committed `.forge/settings.json` records a project binding without credentials.

## Delivered

- Personal and team workspaces, organisation/project roles, invitation acceptance and revocation.
- One existing price per purchased seat, explicit owner-approved quantity changes and recoverable Stripe requests.
- Database-generated project UUIDs, API idempotency and durable CLI registration retries.
- Shared website approval for CLI login, renewable/revocable sessions and OS-keychain storage.
- Server-signed installation entitlements with membership and subscription checks.
- Additive migrations preserving existing billing identities, restricted runtime grants and browser-denying RLS.
- Central model entities, decisions, login flow, code annotations and acceptance specifications.

## Validation

- Marketing: 158 tests across 13 files, including disposable PostgreSQL migrations,
  restricted-role APIs, controlled Stripe/Supabase cases, UI components and a real
  Python-client HTTP smoke journey. Production providers are not called.
- Model: `make model-check` passed 217 tests, lint, types, crawls and clean-wheel verification.
- Marketing production build passed. Latest self-model crawl reports no error findings.
- CLI: `make cli-check` passed 275 tests, lint, types, distribution builds,
  clean-wheel onboarding/script smoke checks and final self-model validation.

## Rollout boundary

The website and API remain on localhost. Migrations through 008 were applied to the
existing Supabase account backend on 3 November 2026. The restricted runtime role,
schema and configured Stripe test prices pass the read-only readiness check. A local
Ed25519 signing identity is stored in the ignored, permission-restricted `.env`.

Real browser approval completed native CLI login using the OS keychain, and activation
returned a valid signed entitlement. The CLI is installed as `forge`. The local Stripe listener is connected and its secret matches the API.

No public hosting/domain was provisioned and no live charge was made. Public production
acceptance remains future work. Invitation email delivery and CI service-account issuance
are not implemented; invitations appear after matching-email website sign-in. See
`deploy/marketing/README.md` for startup, checks and future hosting requirements.

Membership no longer purchases or consumes paid seats. One workspace subscription covers its projects and collaborators. Historical multi-quantity subscriptions are retained for explicit billing review.

See `apps/marketing/docs/architecture.md` for contracts and operational behavior.
