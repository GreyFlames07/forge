CREATE TABLE IF NOT EXISTS commercial.cli_devices (
 device_hash text PRIMARY KEY,user_code text UNIQUE NOT NULL,client_id text NOT NULL,
 expires_at timestamptz NOT NULL,polled_at timestamptz,interval_seconds integer NOT NULL DEFAULT 5,
 user_id uuid,email text,decision text CHECK(decision IN ('approved','denied')),consumed boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS commercial.cli_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,email text NOT NULL,
 access_hash text UNIQUE NOT NULL,refresh_hash text UNIQUE NOT NULL,previous_refresh_hash text,
 access_expires_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS commercial.installations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,workspace_id uuid NOT NULL REFERENCES commercial.workspaces(id),
 token_hash text NOT NULL UNIQUE,revoked_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 request_id uuid NOT NULL UNIQUE
);
DO $$ DECLARE item text; BEGIN
 FOREACH item IN ARRAY ARRAY['cli_devices','cli_sessions','installations'] LOOP
  EXECUTE format('ALTER TABLE commercial.%I ENABLE ROW LEVEL SECURITY',item);
  EXECUTE format('ALTER TABLE commercial.%I FORCE ROW LEVEL SECURITY',item);
  EXECUTE format('REVOKE ALL ON commercial.%I FROM PUBLIC,anon,authenticated',item);
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN EXECUTE format('REVOKE ALL ON commercial.%I FROM service_role',item); END IF;
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON commercial.%I TO commercial_runtime',item);
  EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I',item);
  EXECUTE format('CREATE POLICY backend_access ON commercial.%I TO commercial_runtime USING(true) WITH CHECK(true)',item);
 END LOOP;
END $$;
-- Supabase deletes must immediately invalidate native CLI credentials too.
-- Disposable provider-independent tests have no auth schema; hosted Supabase does.
DO $$ DECLARE item text; BEGIN
 IF to_regclass('auth.users') IS NOT NULL THEN
  FOREACH item IN ARRAY ARRAY['cli_sessions','installations'] LOOP
   IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname=item||'_supabase_user' AND conrelid=format('commercial.%I',item)::regclass) THEN
    EXECUTE format('ALTER TABLE commercial.%I ADD CONSTRAINT %I FOREIGN KEY(user_id) REFERENCES auth.users(id) ON DELETE CASCADE',item,item||'_supabase_user');
   END IF;
  END LOOP;
 END IF;
END $$;
GRANT DELETE ON commercial.cli_devices,commercial.cli_sessions TO commercial_runtime;

-- @forge:code
-- id: commercial_migration_008_cli_identity
-- name: Commercial Migration 008 Cli Identity
-- description: Apply the cli identity schema migration under the migration runner transaction. Historical
--   tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
