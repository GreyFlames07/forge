# Retired repository subscription implementation

The per-repository commercial design was retired on 1 November 2026. Do not create or configure a GitHub App for website billing. Supabase GitHub sign-in is independent and remains supported.

The backend now uses one account-owned subscription for unlimited local projects. Repository registration, invitations, organization management and expansion routes have been removed. Migration 005 preserves payment identities in `commercial.accounts`; historical tables have no runtime privileges or policies and are not queried by the application. Stored GitHub App tokens and OAuth states are cleared.

See [account billing](accounts-billing.md), [architecture](architecture.md) and [the CLI follow-up plan](../../../docs/v4-product-plan.md#account-subscription-direction-2026-11-01).
