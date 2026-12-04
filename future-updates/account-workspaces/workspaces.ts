import { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import { HttpError, transaction } from "./billing";

// @forge:component
// id: commercial_workspaces
// name: Organisation and Project Authority
// container: container:commercial_api
// description: Own memberships, invitations and retry-safe server-issued project identities.
// responsibilities:
// - Enforce authenticated ownership and preserve durable retry identity.
// @forge:end

type DB = Pool | PoolClient;
export function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new HttpError(400, "Expected a UUID.");
  return value.toLowerCase();
}
function name(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 120)
    throw new HttpError(400, "Enter a name of 1–120 characters.");
  return value.trim();
}
export async function personalWorkspace(pool: Pool, userId: string) {
  return transaction(pool, async (db) => {
    await db.query(
      "INSERT INTO commercial.workspaces(name,billing_account_id,personal_user_id,created_by,request_id) VALUES($1,$2,$2,$2,$2) ON CONFLICT DO NOTHING",
      ["Personal workspace", userId],
    );
    const row = (
      await db.query(
        "SELECT * FROM commercial.workspaces WHERE personal_user_id=$1",
        [userId],
      )
    ).rows[0];
    await db.query(
      "INSERT INTO commercial.workspace_members VALUES($1,$2,'owner') ON CONFLICT DO NOTHING",
      [row.id, userId],
    );
    return row;
  });
}
export async function workspaceAccess(
  db: DB,
  workspaceId: string,
  userId: string,
  roles?: string[],
) {
  const row = (
    await db.query(
      `SELECT w.*,m.role FROM commercial.workspaces w JOIN commercial.workspace_members m ON m.workspace_id=w.id WHERE w.id=$1 AND m.user_id=$2`,
      [uuid(workspaceId), userId],
    )
  ).rows[0];
  if (!row || (roles && !roles.includes(row.role)))
    throw new HttpError(403, "Organisation access denied.");
  return row;
}
export async function projectAccess(
  db: DB,
  projectId: string,
  userId: string,
  roles?: string[],
) {
  const row = (
    await db.query(
      `SELECT p.*,CASE WHEN m.role IN ('owner','admin') THEN 'admin' ELSE a.role END AS role
    FROM commercial.workspace_projects p JOIN commercial.workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=$2
    LEFT JOIN commercial.project_access a ON a.project_id=p.id AND a.user_id=m.user_id WHERE p.id=$1`,
      [uuid(projectId), userId],
    )
  ).rows[0];
  if (!row?.role || (roles && !roles.includes(row.role)))
    throw new HttpError(403, "Project access denied.");
  return row;
}
async function audit(db: DB, actor: string, action: string, target: string) {
  await db.query(
    "INSERT INTO commercial.audit(actor_id,action,target_id) VALUES($1,$2,$3)",
    [actor, action, target],
  );
}
/** All routes use the marketing service's verified user; IDs never grant access. */
export function workspaceRoutes(pool: Pool) {
  const router = Router();
  router.get("/workspaces", async (_req, res) => {
    await personalWorkspace(pool, res.locals.user.id);
    const rows = (
      await pool.query(
        `SELECT w.id,w.name,w.personal_user_id,m.role FROM commercial.workspaces w JOIN commercial.workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.created_at,w.id`,
        [res.locals.user.id],
      )
    ).rows;
    res.json({ workspaces: rows });
  });
  router.post("/workspaces", async (req, res) => {
    const title = name(req.body.name),
      requestId = uuid(req.body.requestId),
      actor = res.locals.user.id;
    const row = await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "workspace:" + actor,
      ]);
      const existing = (
        await db.query(
          "SELECT * FROM commercial.workspaces WHERE created_by=$1 AND request_id=$2",
          [actor, requestId],
        )
      ).rows[0];
      if (existing) {
        if (existing.name !== title)
          throw new HttpError(409, "Request ID was used with different input.");
        return existing;
      }
      if (
        Number(
          (
            await db.query(
              "SELECT count(*) FROM commercial.workspaces WHERE created_by=$1",
              [actor],
            )
          ).rows[0].count,
        ) >= 100
      )
        throw new HttpError(409, "Workspace limit reached.");
      const row = (
        await db.query(
          "INSERT INTO commercial.workspaces(name,billing_account_id,created_by,request_id) VALUES($1,$2,$3,$4) RETURNING id,name",
          [title, randomUUID(), actor, requestId],
        )
      ).rows[0];
      await db.query(
        "INSERT INTO commercial.workspace_members VALUES($1,$2,'owner')",
        [row.id, actor],
      );
      await audit(db, actor, "workspace.created", row.id);
      return row;
    });
    res.json({ id: row.id, name: row.name });
  });
  router.get("/workspaces/:id/projects", async (req, res) => {
    const actor = res.locals.user.id,
      w = await workspaceAccess(pool, req.params.id, actor);
    res.json({
      projects: (
        await pool.query(
          `SELECT p.id,p.name FROM commercial.workspace_projects p WHERE p.workspace_id=$1 AND ($2 OR EXISTS(SELECT 1 FROM commercial.project_access a WHERE a.project_id=p.id AND a.user_id=$3)) ORDER BY p.created_at LIMIT 1000`,
          [w.id, ["owner", "admin"].includes(w.role), actor],
        )
      ).rows,
    });
  });
  router.post("/workspaces/:id/projects", async (req, res) => {
    const title = name(req.body.name),
      requestId = uuid(req.body.requestId),
      actor = res.locals.user.id;
    const row = await transaction(pool, async (db) => {
      const w = await workspaceAccess(db, req.params.id, actor, [
        "owner",
        "admin",
        "member",
      ]);
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [w.id],
      );
      // Recheck after the workspace lock: removals use the same lock.
      await workspaceAccess(db, w.id, actor, ["owner", "admin", "member"]);
      const existing = (
        await db.query(
          "SELECT * FROM commercial.workspace_projects WHERE workspace_id=$1 AND request_id=$2",
          [w.id, requestId],
        )
      ).rows[0];
      if (existing) {
        await projectAccess(db, existing.id, actor);
        if (existing.name !== title)
          throw new HttpError(409, "Request ID was used with different input.");
        return existing;
      }
      if (
        Number(
          (
            await db.query(
              "SELECT count(*) FROM commercial.workspace_projects WHERE workspace_id=$1",
              [w.id],
            )
          ).rows[0].count,
        ) >= 10000
      )
        throw new HttpError(
          409,
          "Project safety limit reached. Contact support.",
        );
      const p = (
        await db.query(
          "INSERT INTO commercial.workspace_projects(workspace_id,name,created_by,request_id) VALUES($1,$2,$3,$4) RETURNING id,name",
          [w.id, title, actor, requestId],
        )
      ).rows[0];
      await db.query(
        "INSERT INTO commercial.project_access VALUES($1,$2,$3,'admin')",
        [w.id, p.id, actor],
      );
      await audit(db, actor, "project.created", p.id);
      return p;
    });
    res.json({ id: row.id, name: row.name });
  });
  router.get("/projects/:id", async (req, res) => {
    const p = await projectAccess(pool, req.params.id, res.locals.user.id);
    res.json({
      id: p.id,
      name: p.name,
      organizationId: p.workspace_id,
      role: p.role,
    });
  });
  router.get("/workspaces/:id/members", async (req, res) => {
    await workspaceAccess(pool, req.params.id, res.locals.user.id, [
      "owner",
      "admin",
    ]);
    res.json({
      members: (
        await pool.query(
          "SELECT user_id,role FROM commercial.workspace_members WHERE workspace_id=$1 ORDER BY user_id LIMIT 1000",
          [req.params.id],
        )
      ).rows,
    });
  });
  router.get("/workspaces/:id/invitations", async (req, res) => {
    await workspaceAccess(pool, req.params.id, res.locals.user.id, [
      "owner",
      "admin",
    ]);
    res.json({
      invitations: (
        await pool.query(
          "SELECT id,email,role,project_id,expires_at,accepted_by,revoked_at FROM commercial.workspace_invitations WHERE workspace_id=$1 ORDER BY expires_at DESC LIMIT 100",
          [req.params.id],
        )
      ).rows,
    });
  });
  router.post("/workspaces/:id/invitations", async (req, res) => {
    const actor = res.locals.user.id,
      requestId = uuid(req.body.requestId),
      projectId = req.body.projectId ? uuid(req.body.projectId) : null;
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new HttpError(400, "Enter a valid email.");
    const role = req.body.role;
    if (
      !(
        projectId ? ["admin", "contributor", "viewer"] : ["admin", "member"]
      ).includes(role)
    )
      throw new HttpError(400, "Invalid invitation role.");
    const invite = await transaction(pool, async (db) => {
      const w = await workspaceAccess(db, req.params.id, actor);
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [w.id],
      );
      await workspaceAccess(db, w.id, actor);
      if (projectId) {
        const p = await projectAccess(db, projectId, actor, ["admin"]);
        if (p.workspace_id !== w.id)
          throw new HttpError(403, "Project belongs to another organisation.");
      } else if (!["owner", "admin"].includes(w.role))
        throw new HttpError(403, "Organisation administration required.");
      if (role === "admin" && !projectId && w.role !== "owner")
        throw new HttpError(403, "Only owners can invite organisation admins.");
      const existing = (
        await db.query(
          "SELECT * FROM commercial.workspace_invitations WHERE workspace_id=$1 AND request_id=$2",
          [w.id, requestId],
        )
      ).rows[0];
      if (existing) {
        if (
          existing.email !== email ||
          existing.role !== role ||
          existing.project_id !== projectId
        )
          throw new HttpError(409, "Request ID was used with different input.");
        return existing;
      }
      if (
        Number(
          (
            await db.query(
              "SELECT count(*) FROM commercial.workspace_invitations WHERE workspace_id=$1 AND accepted_by IS NULL AND revoked_at IS NULL AND expires_at>now()",
              [w.id],
            )
          ).rows[0].count,
        ) >= 1000
      )
        throw new HttpError(409, "Too many pending invitations.");
      const row = (
        await db.query(
          "INSERT INTO commercial.workspace_invitations(workspace_id,project_id,email,role,created_by,request_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,expires_at",
          [w.id, projectId, email, role, actor, requestId],
        )
      ).rows[0];
      await audit(db, actor, "invitation.created", row.id);
      return row;
    });
    res.json({ id: invite.id, expiresAt: invite.expires_at, emailSent: false });
  });
  // Email-addressed invitations require a current Supabase identity, not the
  // email snapshot captured when a CLI installation was approved.
  router.use("/invitations", (_req, res, next) => {
    if (res.locals.cliSession)
      return next(new HttpError(403, "Use your website session to manage invitations."));
    next();
  });
  router.get("/invitations", async (_req, res) =>
    res.json({
      invitations: (
        await pool.query(
          `SELECT i.id,i.role,i.project_id,i.expires_at,w.name AS organization_name,p.name AS project_name FROM commercial.workspace_invitations i JOIN commercial.workspaces w ON w.id=i.workspace_id LEFT JOIN commercial.workspace_projects p ON p.id=i.project_id WHERE i.email=lower($1) AND i.revoked_at IS NULL AND i.accepted_by IS NULL AND i.expires_at>now() ORDER BY i.expires_at LIMIT 100`,
          [res.locals.user.email],
        )
      ).rows,
    }),
  );
  router.post("/invitations/:id/accept", async (req, res) => {
    const actor = res.locals.user.id;
    await transaction(pool, async (db) => {
      const ref = (
        await db.query(
          "SELECT workspace_id FROM commercial.workspace_invitations WHERE id=$1",
          [uuid(req.params.id)],
        )
      ).rows[0];
      if (!ref) throw new HttpError(404, "Invitation unavailable.");
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [ref.workspace_id],
      );
      const i = (
        await db.query(
          "SELECT * FROM commercial.workspace_invitations WHERE id=$1 FOR UPDATE",
          [req.params.id],
        )
      ).rows[0];
      if (
        i.email !== res.locals.user.email.toLowerCase() ||
        i.revoked_at ||
        (i.accepted_by && i.accepted_by !== actor)
      )
        throw new HttpError(403, "Invitation unavailable.");
      if (i.accepted_by === actor) return;
      if (new Date(i.expires_at).getTime() <= Date.now())
        throw new HttpError(410, "Invitation expired.");
      // The issuer must still have the authority they used to invite.
      if (i.project_id)
        await projectAccess(db, i.project_id, i.created_by, ["admin"]);
      else
        await workspaceAccess(
          db,
          i.workspace_id,
          i.created_by,
          i.role === "admin" ? ["owner"] : ["owner", "admin"],
        );
      const existing = (
        await db.query(
          "SELECT role FROM commercial.workspace_members WHERE workspace_id=$1 AND user_id=$2",
          [i.workspace_id, actor],
        )
      ).rows[0];
      if (!existing) {
        await db.query(
          "INSERT INTO commercial.workspace_members VALUES($1,$2,$3)",
          [i.workspace_id, actor, i.project_id ? "guest" : i.role],
        );
      }
      if (i.project_id)
        await db.query(
          "INSERT INTO commercial.project_access VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",
          [i.workspace_id, i.project_id, actor, i.role],
        );
      else if (existing?.role === "guest")
        await db.query(
          "UPDATE commercial.workspace_members SET role=$3 WHERE workspace_id=$1 AND user_id=$2",
          [i.workspace_id, actor, i.role],
        );
      await db.query(
        "UPDATE commercial.workspace_invitations SET accepted_by=$2 WHERE id=$1",
        [i.id, actor],
      );
      await audit(db, actor, "invitation.accepted", i.id);
    });
    res.json({ ok: true });
  });
  router.delete("/workspaces/:id/invitations/:invitation", async (req, res) => {
    await transaction(pool, async (db) => {
      await workspaceAccess(db, req.params.id, res.locals.user.id, [
        "owner",
        "admin",
      ]);
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [req.params.id],
      );
      await workspaceAccess(db, req.params.id, res.locals.user.id, [
        "owner",
        "admin",
      ]);
      await db.query(
        "UPDATE commercial.workspace_invitations SET revoked_at=now() WHERE id=$1 AND workspace_id=$2",
        [uuid(req.params.invitation), req.params.id],
      );
      await audit(
        db,
        res.locals.user.id,
        "invitation.revoked",
        req.params.invitation,
      );
    });
    res.json({ ok: true });
  });
  router.delete("/workspaces/:id/members/:user", async (req, res) => {
    await transaction(pool, async (db) => {
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [uuid(req.params.id)],
      );
      const w = await workspaceAccess(db, req.params.id, res.locals.user.id, [
        "owner",
        "admin",
      ]);
      const target = (
        await db.query(
          "SELECT role FROM commercial.workspace_members WHERE workspace_id=$1 AND user_id=$2",
          [w.id, uuid(req.params.user)],
        )
      ).rows[0];
      if (
        target?.role === "owner" ||
        (target?.role === "admin" && w.role !== "owner")
      )
        throw new HttpError(403, "Cannot remove this organisation role.");
      await db.query(
        `UPDATE commercial.workspace_invitations SET revoked_at=now() WHERE workspace_id=$1
         AND (accepted_by=$2 OR email IN (SELECT email FROM commercial.workspace_invitations WHERE workspace_id=$1 AND accepted_by=$2))`,
        [w.id, req.params.user],
      );
      await db.query(
        "DELETE FROM commercial.workspace_members WHERE workspace_id=$1 AND user_id=$2",
        [w.id, req.params.user],
      );
      await audit(db, res.locals.user.id, "member.removed", req.params.user);
    });
    res.json({ ok: true });
  });
  router.delete("/projects/:id/members/:user", async (req, res) => {
    await transaction(pool, async (db) => {
      const p = await projectAccess(db, req.params.id, res.locals.user.id, [
        "admin",
      ]);
      await db.query(
        "SELECT id FROM commercial.workspaces WHERE id=$1 FOR UPDATE",
        [p.workspace_id],
      );
      await projectAccess(db, p.id, res.locals.user.id, ["admin"]);
      await db.query(
        `UPDATE commercial.workspace_invitations SET revoked_at=now() WHERE project_id=$1
         AND (accepted_by=$2 OR email IN (SELECT email FROM commercial.workspace_invitations WHERE accepted_by=$2))`,
        [p.id, uuid(req.params.user)],
      );
      await db.query(
        "DELETE FROM commercial.project_access WHERE project_id=$1 AND user_id=$2",
        [p.id, uuid(req.params.user)],
      );
      await audit(
        db,
        res.locals.user.id,
        "project.member_removed",
        req.params.user,
      );
    });
    res.json({ ok: true });
  });
  return router;
}

// @forge:entity_shape
// entity: entity:forge_organisation
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: name
//     type: string
//     required: true
//   - name: billing_account_id
//     type: string
//     required: true
//     references: entity:forge_subscription
//   - name: personal_user_id
//     type: string
//     required: false
// @forge:end

// @forge:storage
// id: forge_organisation_store
// name: Forge Organisation Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_organisation
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.workspaces
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_membership
// definition:
//   fields:
//   - name: workspace_id
//     type: string
//     required: true
//     references: entity:forge_organisation
//   - name: user_id
//     type: string
//     required: true
//   - name: role
//     type:
//       enum:
//       - owner
//       - admin
//       - member
//       - guest
//     required: true
// @forge:end

// @forge:storage
// id: forge_membership_store
// name: Organisation Membership Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_membership
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.workspace_members
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_project
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: workspace_id
//     type: string
//     required: true
//     references: entity:forge_organisation
//   - name: name
//     type: string
//     required: true
//   - name: created_by
//     type: string
//     required: true
//   - name: request_id
//     type: string
//     required: true
// @forge:end

// @forge:storage
// id: forge_project_store
// name: Registered Project Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_project
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.workspace_projects
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_project_access
// definition:
//   fields:
//   - name: project_id
//     type: string
//     required: true
//     references: entity:forge_project
//   - name: workspace_id
//     type: string
//     required: true
//     references: entity:forge_organisation
//   - name: user_id
//     type: string
//     required: true
//   - name: role
//     type:
//       enum:
//       - admin
//       - contributor
//       - viewer
//     required: true
// @forge:end

// @forge:storage
// id: forge_project_access_store
// name: Project Access Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_project_access
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.project_access
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_invitation
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: workspace_id
//     type: string
//     required: true
//     references: entity:forge_organisation
//   - name: project_id
//     type: string
//     required: false
//     references: entity:forge_project
//   - name: email
//     type: string
//     required: true
//   - name: role
//     type: string
//     required: true
//   - name: expires_at
//     type: datetime
//     required: true
//   - name: accepted_by
//     type: string
//     required: false
//   - name: revoked_at
//     type: datetime
//     required: false
// @forge:end

// @forge:storage
// id: forge_invitation_store
// name: Membership Invitation Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_invitation
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.workspace_invitations
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_subscription
// definition:
//   fields:
//   - name: user_id
//     type: string
//     required: true
//   - name: stripe_customer_id
//     type: string
//     required: false
//   - name: subscription_id
//     type: string
//     required: false
//   - name: seat_quantity
//     type: integer
//     required: true
//   - name: subscription_status
//     type: string
//     required: true
//   - name: current_period_end
//     type: datetime
//     required: false
// @forge:end

// @forge:storage
// id: forge_subscription_store
// name: Seat Subscription Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_subscription
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.accounts
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_cli_session
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: user_id
//     type: string
//     required: true
//   - name: access_hash
//     type: string
//     required: true
//   - name: refresh_hash
//     type: string
//     required: true
//   - name: expires_at
//     type: datetime
//     required: true
//   - name: revoked_at
//     type: datetime
//     required: false
// @forge:end

// @forge:storage
// id: forge_cli_session_store
// name: CLI Session Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_cli_session
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.cli_sessions
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:entity_shape
// entity: entity:forge_installation
// definition:
//   fields:
//   - name: id
//     type: string
//     required: true
//   - name: user_id
//     type: string
//     required: true
//   - name: workspace_id
//     type: string
//     required: true
//     references: entity:forge_organisation
//   - name: token_hash
//     type: string
//     required: true
//   - name: request_id
//     type: string
//     required: true
//   - name: revoked_at
//     type: datetime
//     required: false
// @forge:end

// @forge:storage
// id: forge_installation_store
// name: Licensed Installation Store
// description: Forced RLS denies direct browser access; the restricted backend mediates
//   verified identities and scoped permissions.
// entity: entity:forge_installation
// owner: component:commercial_workspaces
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.installations
// access_patterns:
// - Read by verified actor and owning organisation; parameterized transactional mutations.
// migrations_path: apps/marketing/server/migrations
// @forge:end

// @forge:code
// id: manage_workspaces
// name: Manage Organisations and Projects
// description: Authenticate via the marketing API; enforce roles and invitation authority,
//   issue server UUIDs, deduplicate creation requests and mediate expiring invitations.
// component: component:commercial_workspaces
// symbol: workspaceRoutes
// @forge:end
