-- Private schema: browser roles cannot access billing or membership tables.
CREATE SCHEMA IF NOT EXISTS commercial;
REVOKE ALL ON SCHEMA commercial FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS commercial.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  stripe_customer_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS commercial.memberships (
  organization_id uuid NOT NULL REFERENCES commercial.organizations(id),
  user_id uuid NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  PRIMARY KEY (organization_id, user_id)
);
CREATE TABLE IF NOT EXISTS commercial.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES commercial.organizations(id),
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','member')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  accepted_at timestamptz,
  UNIQUE (organization_id, email)
);
CREATE TABLE IF NOT EXISTS commercial.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES commercial.organizations(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  checkout_id text,
  checkout_request_id uuid,
  checkout_cycle text,
  subscription_id text UNIQUE,
  subscription_status text NOT NULL DEFAULT 'none',
  price_id text,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_end timestamptz,
  reconciled_at timestamptz,
  UNIQUE (organization_id, name)
);
CREATE TABLE IF NOT EXISTS commercial.stripe_events (
  id text PRIMARY KEY,
  customer_id text NOT NULL,
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pending_stripe_events ON commercial.stripe_events(next_attempt_at) WHERE processed_at IS NULL;
CREATE TABLE IF NOT EXISTS commercial.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  organization_id uuid REFERENCES commercial.organizations(id),
  action text NOT NULL,
  target_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Defense in depth even if a schema grant is accidentally added later.
ALTER TABLE commercial.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.stripe_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.audit ENABLE ROW LEVEL SECURITY;

-- @forge:code
-- id: commercial_migration_001_accounts
-- name: Commercial Migration 001 Accounts
-- description: Apply the accounts schema migration under the migration runner transaction. Historical
--   tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
