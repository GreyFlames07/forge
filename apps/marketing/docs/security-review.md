# Commercial accounts and billing security review

> **Current scope:** The account API uses individual account ownership and account-bound
> CLI leases. Migrations 009 and 010 retire workspace requirements and runtime table
> access. Earlier dated sections are historical and do not describe the current API.

## Current account-only posture — 1 November 2026

This section supersedes the organization/repository findings below, which remain historical evidence. The five relevant attack vectors are cross-account authorization, session/key misuse, database exposure, payment replay/tampering and resource exhaustion. The account API derives identity from Supabase `getUser`, exposes no caller-selected billing owner, and mounts no organization/repository/invitation/GitHub routes. Runtime grants and policies on historical tables are revoked; old GitHub tokens are cleared. Forced RLS and browser denial remain enforced, and startup now rejects retired-table access.

Migration 005 preserves customer/subscription/checkout identifiers and aborts ambiguous ownership. New provider metadata is account-scoped; exact legacy metadata matching exists only to reconcile already-paid subscriptions under the migrated customer. Current provider state, signed inbox events, durable request recovery and customer/account locks protect payment integrity. Tests cover these boundaries using the restricted server role and disposable Postgres.

The shared server database role mediates account access through API checks; it is not per-user RLS. CLI authorization, signing, renewal and revocation are implemented and covered by local integration tests. Production provider acceptance and distributed abuse controls remain outstanding. Historical table removal and retention policy are separate from removing runtime access.

References checked for this change: [OWASP object authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/), [signed payment webhooks](https://docs.stripe.com/webhooks).

## Historical reviews

Date: 2026-10-29. Scope: the marketing account API, private Postgres schema, Supabase identity boundary, Stripe integration and browser bootstrap. Uses the requested `forge-security` skill; implementation fixes remain confined to this commercial boundary.

## Five selected attack vectors

1. Broken object/function authorization across organizations and owner/admin/member roles.
2. Identity, session and privileged-key misuse.
3. Database privilege/RLS bypass and sensitive record exposure.
4. Payment replay, duplicate checkout and asynchronous event tampering.
5. Resource exhaustion through public/provider-backed endpoints and account mutations.

Additional targeted checks: parameterized SQL, untrusted object properties, framing/XSS protections, CSRF origin checks and secret-free logging.

## Findings and fixes

| Severity | Evidence and impact | Principle / owner | Resolution |
|---|---|---|---|
| High | The original server accepted the migration owner's database connection. PostgreSQL owners/superusers can bypass ordinary RLS, and tests used the superuser for application calls. | Least privilege / forge-build | Migration 002 defines a dedicated non-login privilege role, explicit backend policies and forced RLS; the runtime must use a separate non-owner login. Startup rejects superuser, BYPASSRLS, privileged membership, schema ownership/creation and audit read/modification rights. API integration tests now use the restricted login. |
| Medium | Inline theme bootstrap prevented a strict self-only script policy; production responses lacked framing/CSP controls. | Defense in depth / forge-build | Move unchanged theme initialization to a same-origin file; add CSP, framing denial, capabilities policy and HTTPS HSTS. Diagram styles still require inline CSS, but scripts do not allow inline execution/eval. |
| Medium | Browser configuration could accidentally contain a Supabase service-role/secret key. | Secrets discipline / forge-build | Vite configuration and server configuration reject secret or legacy service-role keys; only publishable/anon key types are accepted. Remote backend/database TLS assumptions are checked. |
| Medium | A removed member could retain a previously reissued pending invitation. | Complete mediation / forge-build | Member removal atomically deletes pending invitations for that membership email. Tests reject subsequent acceptance. |
| Medium | Public price requests each called Stripe, and mutation throttling depended only on IP. | Availability / forge-build | Coalesce/cache price requests, add verified-user mutation limits and bound project/invitation creation. Local IP limits remain; ingress/distributed limits are still required for scaled deployment. |
| Low | Invitation audit targets stored email addresses, and denied access lacked a consistent sanitized signal. | Data minimization / forge-build | Audit targets now use invitation IDs. Rejection logs contain random request ID, method and status, not email/body/token/raw URL. |

## Controls and conclusions

- **Object authorization: hardened within tested API scope.** Server validates Supabase identity, then checks membership and role for every organization/project/team/billing route. IDs are validated; SQL values are bound parameters. Forged ownership/role fields are not assigned. Organization mutation locks serialize removal with admin writes.
- **Identity/key handling: partially hardened.** Verified email is required, no password or card storage exists, errors fail closed, and private keys are rejected from public configuration. Real Supabase OTP delivery, token refresh/revocation settings, recovery behavior and production SMTP still need configured-provider acceptance. Supabase session material remains in its standard browser client storage; CSP is defense in depth, not protection against a compromised browser.
- **Database privilege: hardened for the selected API-only architecture.** Browser `anon`/`authenticated` roles have no schema/table privileges or permissive policies. Tests prove RLS still denies every table if access grants are accidentally introduced. The server role cannot alter schema or read/update/delete/truncate audit records. It has explicit backend row policies and narrowly granted table operations. **Tenant isolation is enforced by the API, not by per-user database RLS. A compromised backend credential can access rows across tenants.** This is the explicit retained trust boundary, not an assertion that service-role RLS bypass is safe.
- **Payments: hardened within local contract tests.** Raw-body signatures use the real Stripe SDK. Event uniqueness, current-state reconciliation, durable retry, customer locks, stable checkout request IDs, crash recovery and active-subscription checks prevent tested replay/order defects. Return URLs do not activate subscriptions. Real Stripe sandbox/card/portal lifecycle acceptance remains outstanding.
- **Resource abuse: partially hardened.** Body limits, verified-user/IP rate limits, bounded entity creation, short price cache and bounded provider lists exist. Multi-instance distributed limits, webhook ingress controls, queue-age alerts, database pool/statement monitoring and operational load testing are deployment obligations.

## Validation

`npm run test:integration`: **95 tests passed**, including a disposable PostgreSQL 17 instance and restricted-runtime connections. New tests cover accidental browser grants, audit tampering/DDL denial, unsafe startup roles, role/object forgery, revoked invitations, malformed bodies, CSP/framing headers, private-key misuse, creation bounds and per-user throttling. Existing checkout/webhook/organization isolation tests also pass under the restricted role.

`npm run build`: passed, including TypeScript validation. No live credentials were used and no remote database migration was applied.

The globally installed `forge crawl --format json` could not resolve this repository's modern `.forge/` layout. The canonical command `packages/model/.venv/bin/forge-model .` succeeded with no error findings (145 informational coverage findings and one existing warning). Its root model intentionally scopes the Model/CLI/local-dashboard products; commercial code remains outside that crawl and is documented in `architecture.md`. This is not a full merged-model certification for the commercial service.

## Deployment obligations

Apply migrations using `MIGRATION_DATABASE_URL`; provision a restricted login granted `commercial_runtime` and use only that credential as runtime `DATABASE_URL`. Do not deploy the migration-owner credential. Configure provider keys/SMTP, verify real test-mode journeys, backups/restores, retention/account deletion, JWT/session settings, HTTPS/proxy trust and operational alerts before launch. The Supabase project has not yet been migrated or audited remotely, so hosted RLS status is unverified.

## References

- [PostgreSQL row security and bypass semantics](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [OWASP API object-level authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/)

## Hosted setup verification — 2026-10-30

Applied migrations 001 and 002 to the configured Supabase project using verified TLS and the supplied Supabase root CA. All six commercial tables have ENABLE and FORCE RLS, with backend-only policies (audit INSERT only). Catalog checks confirm anon, authenticated and service_role have neither commercial schema usage nor organizations SELECT access. Created a dedicated non-owner forge_commercial login, granted commercial_runtime, and verified it passes the runtime privilege guard and can read organizations. Its generated credential is stored only in ignored local .env; migration credentials are kept separately and must not be deployed with the runtime. This supersedes the earlier not-yet-migrated status; provider auth/payment lifecycle acceptance remains outstanding.

Added regression tests for CA handling, URL SSL overrides and insecure remote settings. Frontend tests now explicitly clear public Supabase configuration to prevent local credentials from causing live authentication calls.

Verification after certificate setup: `npm run test:integration` passed all 100 tests across seven files; `npm run build` passed (Vite reported a vendor chunk size warning). Supabase Auth settings report email enabled and signups enabled. No real email signup or payment lifecycle was exercised.

Billing-first onboarding: pending records retain the same forced RLS and runtime-role boundary. Preparation is serialized by verified user ID; completion requires organization ownership and an active subscription confirmed by Stripe. Concurrent retries reuse the initial records. Integration coverage verifies foreign/member denial, unpaid denial and paid completion; UI coverage verifies that a checkout-return query cannot unlock setup.

Repository registration review (30 October 2026): forced backend-only RLS covers all four new tables. GitHub secrets remain server-only; access tokens are authenticated-encrypted and short-lived, not returned to the browser. OAuth state is account-bound, expiring and one-use. Registration checks both Forge ownership and fresh GitHub administrator authority and reconciles Stripe. Customer/project locks and a provider/host/ID unique index prevent binding races. Repository invitation acceptance matches the verified email and inserts no organisation membership. Revocation removes access immediately at the account API boundary. No source content is requested. Signing and local licence enforcement are explicitly deferred to the product plan; external GitHub acceptance remains blocked on app creation/configuration.

## Account migration verification — 2026-11-01

Applied migration 005 to the configured Supabase database after a read-only ambiguity check found one owner, one billing record and one subscription. Post-migration checks confirmed the customer, subscription, status and checkout IDs were preserved; all commercial tables have forced RLS, the restricted runtime passes its privilege guard, and retired GitHub token/state counts are zero. The account page refreshed through the new API and displayed the existing active subscription.

`npm run test:integration`: 120 tests passed across nine files, including migration and account-authorization regressions. `npm run build`: passed, with the existing vendor-size warning. Root `forge-model .` compilation passed; the commercial authority remains outside the customer-workbench crawl by design. No payment or subscription cancellation was performed during this migration.

## In-site billing verification — 2026-11-01

Applied migration 006 for recoverable payment setup sessions. Billing reads and renewal changes use the authenticated account's customer and subscription. Payment-method completion verifies the persisted setup session, account metadata, customer, successful setup intent and attached payment method before updating defaults. The hosted portal endpoint has been removed.

`npm run test:integration`: 127 tests passed across ten files, including cross-account denial, setup recovery/completion, and cancellation confirmation. `npm run build` and root model compilation passed. Browser verification confirmed the existing subscription, card summary and invoices render inside Forge, and the embedded card setup form loads on the same account page. No card was saved and no renewal was changed during browser verification; those mutations were covered by automated tests with provider mocks.

## Organisation and CLI authority — 3 November 2026

This supersedes the account-only scope above. Five reviewed attack classes are object/function authorization, session replay/theft, billing replay/quantity manipulation, privileged database exposure, and resource abuse.

- API checks verified identity and organisation/project membership on each request. Billing selection is owner-only; IDs and committed settings are not capabilities. Guests receive only explicit project access. Accepted invitations require matching verified email, current issuer authority, expiry/revocation checks and available paid capacity. Removal invalidates related invitation paths.
- Device approval requires the website's Supabase session, not another CLI session. Codes are random, expiring, single-use and rate-limited. Access/refresh/installation credentials are stored as hashes server-side. Refresh rotates, previous-token replay revokes its session, and the CLI serializes refresh across processes. Logout revokes remotely; website sessions can revoke CLI sessions. Browser tokens must never enter command arguments or logs.
- Seat increases require owner confirmation, a durable request and Stripe `error_if_incomplete` with immediate proration invoicing. Ambiguous responses retain a pending request and reconcile before retry; membership cannot exceed confirmed capacity. Reductions cannot fall below membership count. Billing events continue to use verified signatures and current provider state.
- New tables enforce RLS and deny browser-role access. Runtime remains a restricted trusted backend role; this is API-mediated isolation, not per-user SQL RLS. Existing billing identities are preserved. Retired tables are not re-enabled. Entitlement signing is server-only Ed25519; public discovery contains no signing or provider secrets.
- Limits bound project counts, pending invitations, request bodies and API/device rates. The worker deletes expired device rows after one day and expired session rows after thirty days. Ingress-wide rate limits and production observability remain deployment obligations. Expired/revoked rows are never accepted even before cleanup.

Validation uses restricted-role disposable Postgres, controlled Supabase/Stripe identities, browser component tests and a real Python-to-Node/Postgres smoke journey. It does not establish live provider configuration, real OS-keychain interaction or deployed multi-host abuse protection. On hosted Supabase, foreign keys to auth.users cascade deletion into CLI sessions and installations, immediately invalidating their online credentials. Offline installation revocation is bounded by signed lease expiry.
