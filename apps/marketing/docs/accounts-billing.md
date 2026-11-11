# Accounts, organisations and billing

The current ownership, seats, invitations and CLI contract is defined in [architecture](architecture.md). It supersedes the previous account-only and repository-bound models.

## Configuration

1. Copy `.env.example` to ignored `.env`. Browser values are only the Supabase URL and publishable key. Server and browser must use the same Supabase project.
2. Configure exact localhost/production callback URLs in Supabase. Enable the desired sign-in providers there. No separate GitHub App is needed.
3. Set `MIGRATION_DATABASE_URL` for the migration operator and a separate `DATABASE_URL` for the restricted runtime login granted `commercial_runtime`. Never deploy the migration credential with the API. Remote database connections require verified TLS; set `DATABASE_SSL_CA_FILE` to the trusted provider certificate when necessary.
4. Configure recurring monthly and annual subscription prices, the payment provider secret/publishable keys in matching modes, and the webhook signing secret. Billing management is implemented inside Forge; no hosted portal configuration is required.
5. Run `npm run db:migrate`, `npm run build`, `npm run server`. For local frontend development run `npm run dev -- --port 4173 --strictPort`. `APP_ORIGIN` must match the browser's exact origin.
6. Forward test webhooks to `/api/stripe/webhook`. Production needs a deployed HTTPS endpoint and continuously running reconciliation worker. Subscribe to subscription, invoice and checkout session snapshot events matching the SDK API version.

Live keys require `ALLOW_LIVE_BILLING=true`; changing that flag does not itself complete payment-lifecycle or deployment acceptance.

## API and ownership

All account endpoints require a server-verified Supabase identity with confirmed email. `/api/account` returns `{ subscription: null | { subscription_status, checkout_cycle, cancel_at_period_end, current_period_end, reconciled_at } }`. It also returns the selected organisation ID/name, never customer IDs or credentials. A verified owner selects team billing with X-Forge-Organization; omission selects the personal workspace.

- `POST /api/account/checkout`: choose `monthly` or `annual`; returns an embedded checkout client secret and publishable key for that user only.
- `POST /api/account/cancel-checkout`: expires the user's unfinished checkout; never cancels a paid subscription.
- `GET /api/account/billing`: returns the subscription, masked default card and latest 12 invoices for that user.
- `POST /api/account/renewal`: cancels renewal at period end or resumes it; does not immediately terminate access or issue refunds.
- `POST /api/account/payment-method`: opens a recovered or newly created embedded setup session, never a subscription purchase.
- `POST /api/account/payment-method/complete`: verifies the stored session, successful setup intent and payment-method customer before updating the default on both customer and current subscription.
- The old `/api/account/portal` endpoint is removed.
- `POST /api/account/refresh`: reconciles that customer's provider state.

Old repository-bound organization/project/GitHub/onboarding routes remain retired. New /api/workspaces, /api/projects/:id and invitation routes implement the organisation model described in architecture.md. GitHub social login remains handled by Supabase.

## Payment integrity

The browser holds checkout secrets in memory, not URLs or local storage. Responses are no-store and payment fields are provider-hosted iframes. A prior hosted checkout is expired before an embedded replacement. Durable request IDs and serialized customer/account locks prevent duplicate sessions; interrupted creation is recovered by provider metadata. Customer mappings commit before any checkout is issued.

The server selects configured prices. A signed webhook enters a deduplicated durable inbox; reconciliation fetches current provider state rather than trusting event order. Authenticated refresh provides the same check. Duplicate or unmapped current subscriptions fail closed for operator investigation. A successful return URL never grants access.

New subscriptions contain `forge_account` metadata. For migrated purchases only, reconciliation recognizes the exact stored `legacy_project_id` under the same customer; no Git repository is involved.

## Migration and data protection

Migration 005 copies each legacy owner/customer/subscription and checkout state into `commercial.accounts`. It aborts rather than guesses when an organization has no single owner, an owner has multiple organizations, or an organization has multiple billing records. Resolve such cases deliberately before retrying; do not delete billing records to bypass the check.

Existing payment identifiers and audit history are preserved. Old organization/project/membership/invitation tables remain historical and inaccessible to the application. Their runtime grants/policies are revoked. GitHub App tokens and OAuth states are cleared. The migration marker prevents stale history from overwriting current accounts on subsequent runs.

All commercial tables retain ENABLE/FORCE RLS. Browser roles have no schema/table access or permissive policy. The trusted backend has account read/insert/update, event processing, and audit insert only. Account authorization is enforced in the API, not per-user SQL policies for the shared server connection. Startup rejects privileged roles, audit read/modification, and access to retired tables.

## Verification and remaining work

Run `npm run test:integration` for disposable Postgres tests under the restricted runtime role, and `npm run build` for TypeScript and production compilation. Coverage includes ownership isolation, retired endpoints, migration preservation/idempotence/ambiguity, duplicate checkout, recovery, legacy metadata reconciliation, signed webhook retry and RLS.

CLI browser approval, rotating sessions and signed organisation installation entitlements are implemented in the marketing service. Signing requires configured server keys. Subscription status is not a signed licence. Production deployment, backup/restore and live payment lifecycle acceptance remain separate obligations.

Reference: [embedded checkout](https://docs.stripe.com/checkout/embedded/quickstart).

## In-site billing management

Manage billing stays at `/account?billing=1`. It displays subscription status, period end, default card summary and invoice PDF downloads. Cancellation requires a separate confirmation in the UI and is limited to period end; resume renewal removes that cancellation. Invoice downloads open provider PDFs, not a billing portal.

Migration 006 adds durable payment-setup request/session identifiers. Card fields remain in the embedded provider iframe. A complete callback or return query triggers server verification, never accepts an arbitrary payment-method ID. Ownership checks bind session, setup intent and card to the authenticated account's customer. Updates use provider idempotency keys and customer/account locks. A failed completion can be retried. No card number is read or stored by Forge.

The hosted provider portal cannot be embedded: [official limitation](https://docs.stripe.com/customer-management#technical-limitations). This screen implements billing management through the API instead.
