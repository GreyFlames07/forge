-- Workspace administration is retired. Keep historical records inaccessible to
-- the application role, including when earlier migrations are replayed.
DO $$ DECLARE item text; BEGIN
 FOREACH item IN ARRAY ARRAY['workspaces','workspace_members','workspace_projects','project_access','workspace_invitations','seat_requests'] LOOP
  EXECUTE format('REVOKE ALL ON commercial.%I FROM commercial_runtime, PUBLIC, anon, authenticated', item);
  EXECUTE format('DROP POLICY IF EXISTS backend_access ON commercial.%I', item);
 END LOOP;
END $$;
-- @forge:code
-- id: commercial_migration_010_retire_workspace_access
-- name: Retire workspace database access
-- description: Revoke application access to inactive workspace and project tables.
-- component: component:commercial_database
-- @forge:end
