-- One billing account per verified Supabase subject. No repository entitlement.
CREATE TABLE IF NOT EXISTS commercial.accounts (
  user_id uuid PRIMARY KEY,
  stripe_customer_id text UNIQUE,
  legacy_project_id uuid UNIQUE,
  checkout_id text,
  checkout_request_id uuid,
  checkout_cycle text CHECK(checkout_cycle IN ('monthly','annual')),
  subscription_id text UNIQUE,
  subscription_status text NOT NULL DEFAULT 'none',
  price_id text,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  reconciled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE commercial.audit ADD COLUMN IF NOT EXISTS account_id uuid;
CREATE TABLE IF NOT EXISTS commercial.account_migration (
  version integer PRIMARY KEY, completed_at timestamptz NOT NULL DEFAULT now()
);
-- Abort ambiguous ownership rather than transfer paid access or discard a customer.
-- The transaction in migrate.ts rolls the entire migration back on any ambiguity.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM commercial.account_migration WHERE version=1) THEN
  IF EXISTS(SELECT o.id FROM commercial.organizations o LEFT JOIN commercial.memberships m ON m.organization_id=o.id AND m.role='owner' GROUP BY o.id HAVING count(m.user_id)<>1) THEN
   RAISE EXCEPTION 'Account migration requires exactly one owner per legacy organization';
  END IF;
  IF EXISTS(SELECT user_id FROM commercial.memberships WHERE role='owner' GROUP BY user_id HAVING count(*)>1) THEN
   RAISE EXCEPTION 'Account migration requires operator resolution of multiple organizations per owner';
  END IF;
  IF EXISTS(SELECT organization_id FROM commercial.projects GROUP BY organization_id HAVING count(*)>1) THEN
   RAISE EXCEPTION 'Account migration requires operator resolution of multiple billing records';
  END IF;
  INSERT INTO commercial.accounts(user_id,stripe_customer_id,legacy_project_id,checkout_id,checkout_request_id,checkout_cycle,subscription_id,subscription_status,price_id,cancel_at_period_end,current_period_end,reconciled_at,created_at)
  SELECT m.user_id,o.stripe_customer_id,p.id,p.checkout_id,p.checkout_request_id,p.checkout_cycle,p.subscription_id,coalesce(p.subscription_status,'none'),p.price_id,coalesce(p.cancel_at_period_end,false),p.current_period_end,p.reconciled_at,o.created_at
  FROM commercial.organizations o JOIN commercial.memberships m ON m.organization_id=o.id AND m.role='owner'
  LEFT JOIN commercial.projects p ON p.organization_id=o.id;
  INSERT INTO commercial.account_migration(version) VALUES(1);
 END IF;
END $$;
-- Retained historical records are inaccessible to runtime, including encrypted GitHub tokens.
-- Preserve billing/audit history for recovery; no live API reads the retired tables.
DO $$ DECLARE item text; BEGIN
 FOREACH item IN ARRAY ARRAY['organizations','memberships','invitations','projects','github_states','github_connections','repository_memberships','repository_invitations','account_migration'] LOOP
  EXECUTE format('REVOKE ALL ON commercial.%I FROM commercial_runtime, PUBLIC, anon, authenticated',item);
  EXECUTE format('ALTER TABLE commercial.%I ENABLE ROW LEVEL SECURITY',item);
  EXECUTE format('ALTER TABLE commercial.%I FORCE ROW LEVEL SECURITY',item);
  EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I',item);
 END LOOP;
END $$;
-- Remove obsolete short-lived OAuth credentials; they are not billing history.
DELETE FROM commercial.github_states;
DELETE FROM commercial.github_connections;
ALTER TABLE commercial.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON commercial.accounts, commercial.account_migration FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN
  REVOKE ALL ON commercial.accounts,commercial.account_migration FROM service_role;
 END IF;
END $$;
GRANT SELECT,INSERT,UPDATE ON commercial.accounts TO commercial_runtime;
DROP POLICY IF EXISTS backend_access ON commercial.accounts;
CREATE POLICY backend_access ON commercial.accounts TO commercial_runtime USING(true) WITH CHECK(true);

-- @forge:code
-- id: commercial_migration_005_account_subscriptions
-- name: Commercial Migration 005 Account Subscriptions
-- description: Apply the account subscriptions schema migration under the migration runner transaction.
--   Historical tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
