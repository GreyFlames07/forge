-- Durable recovery for an embedded payment-method update, separate from purchasing.
ALTER TABLE commercial.accounts ADD COLUMN IF NOT EXISTS payment_setup_request_id uuid;
ALTER TABLE commercial.accounts ADD COLUMN IF NOT EXISTS payment_setup_session_id text;

-- @forge:code
-- id: commercial_migration_006_embedded_billing
-- name: Commercial Migration 006 Embedded Billing
-- description: Apply the embedded billing schema migration under the migration runner transaction.
--   Historical tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
