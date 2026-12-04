# Account and billing architecture

A verified Supabase user is the Forge account. The marketing API scopes billing and CLI sessions to that user; no organisation membership or registered project is needed. Repositories and their Forge models remain local.

The account owns one Stripe customer and subscription. Checkout, webhook reconciliation and billing management use the account ID on the server, never an ID selected by the browser. The database keeps its existing historical workspace records, but active routes do not expose them.

A user approves a CLI device code in the website. The CLI stores rotating session credentials in the OS credential store. Activation creates an account-owned installation with a separate hashed credential. The API issues short-lived signed leases only for an active, recently reconciled subscription, bounded by the paid period. Refresh and revocation are scoped to the installation and account.

Migration 009 permits account-owned installations without a workspace reference. Earlier historical migrations remain in place; this change does not issue provider charges. Deployments must run migrations using the separate migration credential before starting the new API. Live billing and provider behavior still require deployment-specific verification.
