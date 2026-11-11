-- Organisation ownership is separate from the retired repository billing model.
-- accounts.user_id is retained as the opaque billing identity for Stripe compatibility.
ALTER TABLE commercial.accounts ADD COLUMN IF NOT EXISTS seat_quantity integer NOT NULL DEFAULT 1 CHECK(seat_quantity BETWEEN 1 AND 1000);
CREATE TABLE IF NOT EXISTS commercial.workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 billing_account_id uuid NOT NULL UNIQUE,
 personal_user_id uuid UNIQUE,
 created_by uuid NOT NULL,
 request_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(created_by,request_id)
);
CREATE TABLE IF NOT EXISTS commercial.workspace_members (
 workspace_id uuid NOT NULL REFERENCES commercial.workspaces(id),
 user_id uuid NOT NULL,
 role text NOT NULL CHECK(role IN ('owner','admin','member','guest')),
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS commercial.workspace_projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES commercial.workspaces(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 created_by uuid NOT NULL,
 request_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,request_id), UNIQUE(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS commercial.project_access (
 workspace_id uuid NOT NULL,
 project_id uuid NOT NULL,
 user_id uuid NOT NULL,
 role text NOT NULL CHECK(role IN ('admin','contributor','viewer')),
 PRIMARY KEY(project_id,user_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES commercial.workspace_projects(workspace_id,id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES commercial.workspace_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS commercial.workspace_invitations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES commercial.workspaces(id),
 project_id uuid, email text NOT NULL, role text NOT NULL,
 created_by uuid NOT NULL, request_id uuid NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 accepted_by uuid, revoked_at timestamptz,
 UNIQUE(workspace_id,request_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES commercial.workspace_projects(workspace_id,id),
 CHECK((project_id IS NULL AND role IN ('admin','member')) OR (project_id IS NOT NULL AND role IN ('admin','contributor','viewer')))
);
-- Preserve existing customer/subscription identifiers; never create a provider charge here.
INSERT INTO commercial.workspaces(name,billing_account_id,personal_user_id,created_by,request_id)
 SELECT 'Personal workspace',user_id,user_id,user_id,user_id FROM commercial.accounts
 WHERE NOT EXISTS(SELECT 1 FROM commercial.workspaces w WHERE w.billing_account_id=accounts.user_id)
 ON CONFLICT DO NOTHING;
INSERT INTO commercial.workspace_members(workspace_id,user_id,role)
 SELECT id,personal_user_id,'owner' FROM commercial.workspaces WHERE personal_user_id IS NOT NULL ON CONFLICT DO NOTHING;
DO $$ DECLARE item text; BEGIN
 FOREACH item IN ARRAY ARRAY['workspaces','workspace_members','workspace_projects','project_access','workspace_invitations'] LOOP
  EXECUTE format('ALTER TABLE commercial.%I ENABLE ROW LEVEL SECURITY',item);
  EXECUTE format('ALTER TABLE commercial.%I FORCE ROW LEVEL SECURITY',item);
  EXECUTE format('REVOKE ALL ON commercial.%I FROM PUBLIC,anon,authenticated',item);
  IF EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN
   EXECUTE format('REVOKE ALL ON commercial.%I FROM service_role',item);
  END IF;
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON commercial.%I TO commercial_runtime',item);
  EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I',item);
  EXECUTE format('CREATE POLICY backend_access ON commercial.%I TO commercial_runtime USING(true) WITH CHECK(true)',item);
 END LOOP;
END $$;
GRANT DELETE ON commercial.workspace_members,commercial.project_access TO commercial_runtime;
CREATE INDEX IF NOT EXISTS workspace_members_by_user ON commercial.workspace_members(user_id);
CREATE INDEX IF NOT EXISTS workspace_invitations_by_email ON commercial.workspace_invitations(lower(email));
CREATE TABLE IF NOT EXISTS commercial.seat_requests (
 workspace_id uuid NOT NULL REFERENCES commercial.workspaces(id),request_id uuid NOT NULL,quantity integer NOT NULL,completed_at timestamptz,
 PRIMARY KEY(workspace_id,request_id)
);
ALTER TABLE commercial.seat_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE commercial.seat_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON commercial.seat_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON commercial.seat_requests TO commercial_runtime;
DROP POLICY IF EXISTS backend_access ON commercial.seat_requests;
CREATE POLICY backend_access ON commercial.seat_requests TO commercial_runtime USING(true) WITH CHECK(true);

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_seat_request ON commercial.seat_requests(workspace_id) WHERE completed_at IS NULL;

-- @forge:code
-- id: commercial_migration_007_workspaces
-- name: Commercial Migration 007 Workspaces
-- description: Apply the workspaces schema migration under the migration runner transaction. Historical
--   tables are retained where later migrations preserve billing identity.
-- component: component:commercial_database
-- @forge:end
