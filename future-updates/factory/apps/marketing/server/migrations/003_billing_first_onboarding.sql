-- Existing organizations retain their completed setup. New onboarding records
-- explicitly opt into pending setup until Stripe confirms the subscription.
ALTER TABLE commercial.organizations ADD COLUMN IF NOT EXISTS onboarding_complete boolean NOT NULL DEFAULT true;

-- @forge:code
-- id: commercial_migration_003_billing_first_onboarding
-- name: Commercial Migration 003 Billing First Onboarding
-- description: Apply the billing first onboarding schema migration under the migration runner transaction.
--   Historical tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
