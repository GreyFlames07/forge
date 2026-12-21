-- Backend-only database access. No browser role receives a permissive policy.
DO $$ BEGIN
  CREATE ROLE commercial_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
REVOKE ALL ON SCHEMA commercial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA commercial FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA commercial FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN
    REVOKE ALL ON SCHEMA commercial FROM service_role;
    REVOKE ALL ON ALL TABLES IN SCHEMA commercial FROM service_role;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA commercial FROM service_role;
  END IF;
END $$;
GRANT USAGE ON SCHEMA commercial TO commercial_runtime;
GRANT SELECT, INSERT, UPDATE ON commercial.organizations, commercial.projects, commercial.stripe_events TO commercial_runtime;
GRANT SELECT, INSERT, DELETE ON commercial.memberships TO commercial_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON commercial.invitations TO commercial_runtime;
GRANT INSERT ON commercial.audit TO commercial_runtime;
GRANT USAGE ON SEQUENCE commercial.audit_id_seq TO commercial_runtime;

-- RLS separates the trusted backend from browser database identities. Tenant/role
-- authorization is mediated by the API, not by end-user SQL connections.
DO $$ DECLARE item text; BEGIN
  FOREACH item IN ARRAY ARRAY['organizations','memberships','invitations','projects','stripe_events','audit'] LOOP
    EXECUTE format('ALTER TABLE commercial.%I ENABLE ROW LEVEL SECURITY',item);
    EXECUTE format('ALTER TABLE commercial.%I FORCE ROW LEVEL SECURITY',item);
    EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I',item);
    IF item = 'audit' THEN
      EXECUTE format('CREATE POLICY backend_access ON commercial.%I FOR INSERT TO commercial_runtime WITH CHECK (true)',item);
    ELSE
      EXECUTE format('CREATE POLICY backend_access ON commercial.%I TO commercial_runtime USING (true) WITH CHECK (true)',item);
    END IF;
  END LOOP;
END $$;
CREATE INDEX IF NOT EXISTS memberships_by_user ON commercial.memberships(user_id,organization_id);
CREATE INDEX IF NOT EXISTS projects_by_organization ON commercial.projects(organization_id);
CREATE INDEX IF NOT EXISTS invitations_by_email ON commercial.invitations(lower(email)) WHERE accepted_at IS NULL;

-- @forge:code
-- id: commercial_migration_002_runtime_security
-- name: Commercial Migration 002 Runtime Security
-- description: Apply the runtime security schema migration under the migration runner transaction.
--   Historical tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
