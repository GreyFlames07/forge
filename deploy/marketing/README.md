# Marketing website and account API

The current environment runs on localhost and uses the existing Supabase account backend
and Stripe test account. No domain, public hosting or live billing was provisioned.

## Local startup

From `apps/marketing`, with the ignored `.env` already configured:

```sh
npm ci
npm run local:prepare
npm run check:ready
npm run dev:local
```

`local:prepare` creates the server-only Ed25519 signing identity once, preserves existing
keys and restricts `.env` permissions. Never commit or share this file. `check:ready`
checks database privileges/schema, signing, matching frontend/backend identity settings,
Supabase connectivity and Stripe seat prices without creating charges or users.

`dev:local` runs Vite at `http://localhost:4173` and the API/billing worker at
`http://127.0.0.1:4175`. It stops both child processes together and fails if a required
port is already in use. Stop separately running development servers before using it.
Vite proxies `/api`, `/oauth`, `/healthz` and `/readyz` to the API.

In a second terminal, from the same directory:

```sh
npm run dev:webhooks
```

This requires the official Stripe CLI. It checks that the listener signing secret
matches `.env`, forwards only relevant test events to the local API, and redacts signing
secrets from output. It cannot run with a live Stripe key. Keep it running during checkout
and billing tests. Listener startup is not proof of a completed payment journey.

The signed-in browser account is shared with native CLI login:

```sh
forge login --server http://localhost:4173
forge activate
forge license status
```

The CLI wheel is installed as `forge` on this machine. The marketing version number and CLI package version are
independent of the Forge V4 architecture version. macOS may request keychain permission
when this newly installed Python executable first reads saved credentials; approve that
prompt directly in macOS. Never work around it by copying tokens into project files.

## Database changes

Run `npm run db:migrate` explicitly when applying reviewed migrations. It uses the
separate migration credential and applies the SQL in a transaction under a migration
lock. Do not automatically migrate on every API startup. Migrations through 008 were
applied to the existing Supabase backend on 3 November 2026; existing billing identities
were preserved and personal workspace ownership was backfilled.

`/healthz` reports process liveness. `/readyz` verifies signing configuration and the
required account/CLI schema, returning a generic 503 if unavailable. Startup also checks
that the runtime database role is restricted and the schema exists.

## Local verification

```sh
npm run test:integration
npm run build
npm run check:ready
```

The integration suite uses disposable PostgreSQL and controlled provider fixtures.
Separately, the configured local website successfully approved a native CLI login using
the real Supabase session and OS keychain; activation returned a valid signed lease.
No live purchase was made. Invitations remain visible after matching-email sign-in;
email delivery is not configured.

## Future public deployment

Build with `npm run build`; run `npm run server` from `apps/marketing` in a continuously
running Node service behind HTTPS. The API serves the built SPA, `/api` and `/oauth` on
one origin. Select the hosting account and domain before configuring public deployment.
Keep migration credentials out of the deployed runtime and provision a separate signing
identity in the host's secret manager. Do not reuse this machine's local key in production.

Before public release: configure the exact Supabase site/callback URLs and SMTP sender,
Stripe public webhook endpoint and matching secret, intended billing mode/prices, trusted
proxy handling, backups, monitoring and graceful service lifecycle. Local tests do not
establish these public deployment properties. Refer to the
[Supabase production checklist](https://supabase.com/docs/guides/security/production-checklist),
[redirect URL guidance](https://supabase.com/docs/guides/auth/redirect-urls) and
[Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/).

The repository observer also checks `/readyz/supabase` and `/readyz/stripe`.
These perform credentialed, read-only provider checks on the server and return
only a generic ready/not_ready response. They share results for 15 seconds and
bound outbound requests to 1.2 seconds with no retries. The Stripe probe checks
configured recurring prices; it does not create payments or prove webhook delivery.
Keep `/healthz` independent of provider outages. Run
`forge run observe --local --input target=model` from the repository root to record
all six configured checks, including the three commercial API dependencies.

## Correctness and commercial publication

Run `npm run test:integration` for disposable PostgreSQL and substituted provider
verification, `npm run build`, and `npm run test:browser` for phone/tablet/desktop
pricing, legal navigation and support states. Install Chromium once with
`npx playwright install chromium`. Marketing CI runs these checks without live
provider credentials. A browser pricing fixture is not a verified Stripe purchase.

Terms and privacy are expanded drafts in `src/lib/legal.ts`. The product owner
requested the assumed name Forge Software Services Pty Ltd; incorporation has not
been established. Before commercial publication confirm the entity/registration,
contact and jurisdiction, applicable consumer/privacy obligations, refund policy,
retention/deletion and request handling, provider regions and notice/version
acceptance across email and social signup. Do not remove the draft status simply
to obtain a clean-looking release. Support currently collects no messages because
no delivery channel is configured.

Backup readiness remains unverified: establish recovery/data-loss targets,
provider backup retention and operator access, restore a populated commercial
database into an isolated target, verify memberships, billing identities, inbox
idempotency and RLS/runtime grants, then exercise application access and reconciliation
without live charges. Record recovery duration, data loss and cleanup. Production
DNS, credentials, provider settings and recovery require deployment-specific evidence.
