-- Stable repository identity is permanently reserved by one billing slot.
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_id text;
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_host text;
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_provider text;
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_name text;
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_url text;
ALTER TABLE commercial.projects ADD COLUMN IF NOT EXISTS repository_verified_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS unique_repository_binding ON commercial.projects(repository_provider,repository_host,repository_id) WHERE repository_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS commercial.github_states (
  state_hash text PRIMARY KEY, user_id uuid NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS commercial.github_connections (
  user_id uuid PRIMARY KEY, token_ciphertext text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS commercial.repository_memberships (
  project_id uuid NOT NULL REFERENCES commercial.projects(id), user_id uuid NOT NULL, email text NOT NULL,
  PRIMARY KEY(project_id,user_id)
);
CREATE TABLE IF NOT EXISTS commercial.repository_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES commercial.projects(id),
  email text NOT NULL, expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days', accepted_at timestamptz,
  UNIQUE(project_id,email)
);
DO $$ DECLARE item text; BEGIN
  FOREACH item IN ARRAY ARRAY['github_states','github_connections','repository_memberships','repository_invitations'] LOOP
    EXECUTE format('REVOKE ALL ON commercial.%I FROM PUBLIC, anon, authenticated',item);
    IF EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN
      EXECUTE format('REVOKE ALL ON commercial.%I FROM service_role',item);
    END IF;
    EXECUTE format('ALTER TABLE commercial.%I ENABLE ROW LEVEL SECURITY',item);
    EXECUTE format('ALTER TABLE commercial.%I FORCE ROW LEVEL SECURITY',item);
    EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON commercial.%I TO commercial_runtime',item);
    EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I',item);
    EXECUTE format('CREATE POLICY backend_access ON commercial.%I TO commercial_runtime USING(true) WITH CHECK(true)',item);
  END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS repository_memberships_user ON commercial.repository_memberships(user_id);
CREATE INDEX IF NOT EXISTS repository_invitations_email ON commercial.repository_invitations(lower(email));

-- @forge:code
-- id: commercial_migration_004_repository_subscriptions
-- name: Commercial Migration 004 Repository Subscriptions
-- description: Apply the repository subscriptions schema migration under the migration runner transaction.
--   Historical tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
