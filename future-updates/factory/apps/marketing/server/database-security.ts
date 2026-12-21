import type { Pool } from "pg";

/** The API must never run as the migration owner, a superuser or a BYPASSRLS role. */
export async function assertRuntimeDatabaseRole(pool: Pool): Promise<void> {
  const { rows } = await pool.query(`SELECT
    pg_has_role(current_user,'commercial_runtime','MEMBER') AS runtime,
    EXISTS (SELECT 1 FROM pg_roles r WHERE
      (r.rolname=current_user OR pg_has_role(current_user,r.oid,'MEMBER'))
      AND (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication)) AS privileged,
    EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='commercial' AND c.relkind='r'
      AND (pg_has_role(current_user,c.relowner,'MEMBER') OR NOT c.relrowsecurity OR NOT c.relforcerowsecurity)) AS unsafe_owner,
    has_schema_privilege(current_user,'commercial','CREATE') AS can_create,
    has_table_privilege(current_user,'commercial.audit','UPDATE,DELETE,TRUNCATE,SELECT') AS audit_access,
    EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='commercial' AND c.relname IN
      ('organizations','projects','memberships','invitations','repository_memberships','repository_invitations','github_states','github_connections','account_migration',
       'workspaces','workspace_members','workspace_projects','project_access','workspace_invitations','seat_requests')
      AND has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) AS retired_access`);
  const result = rows[0];
  if (
    !result?.runtime ||
    result.privileged ||
    result.unsafe_owner ||
    result.can_create ||
    result.audit_access ||
    result.retired_access
  ) {
    throw new Error(
      "Unsafe database role. Use a dedicated non-owner login with commercial_runtime membership, no elevated roles and no audit read/update/delete permissions.",
    );
  }
}

// @forge:code
// id: enforce_database_runtime_role
// name: Enforce Database Runtime Role
// description: Reject migration-owner, superuser and BYPASSRLS connections before the API starts.
// component: component:commercial_database
// @forge:end
