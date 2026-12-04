-- The pre-launch workspace model is retired. Keep the old tables as inactive
-- history while allowing installations to belong directly to their user account.
ALTER TABLE commercial.installations ALTER COLUMN workspace_id DROP NOT NULL;
-- @forge:code
-- id: commercial_migration_009_account_only
-- name: Account-only installations
-- description: Permit account-owned installations without workspace membership.
-- component: component:commercial_database
-- @forge:end
