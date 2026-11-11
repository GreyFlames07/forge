import { Router } from "express";
import type { Pool } from "pg";
import { workspaceAccess } from "./workspaces";
import { HttpError } from "./billing";

/** Membership does not change the subscription price. */
export function subscriptionRoutes(pool: Pool) {
  const router = Router();
  router.get("/workspaces/:id/subscription", async (req, res) => {
    const w = await workspaceAccess(pool, req.params.id, res.locals.user.id, ["owner", "admin"]);
    const row = (await pool.query(
      `SELECT a.subscription_status,(SELECT count(*)::int FROM commercial.workspace_members m WHERE m.workspace_id=$1) AS used FROM commercial.accounts a WHERE a.user_id=$2`,
      [w.id, w.billing_account_id],
    )).rows[0];
    res.json(row ?? { subscription_status: "none", used: 1 });
  });
  // Old clients must not initiate charges through the retired purchase endpoint.
  router.all("/workspaces/:id/seats", (_req, _res, next) => {
    next(new HttpError(410, "Seat purchases are no longer supported."));
  });
  return router;
}

// @forge:code
// id: workspace_subscription_summary
// name: Workspace Subscription Summary
// description: Return subscription status to authorised administrators and reject retired seat purchases without contacting billing.
// component: component:commercial_workspaces
// symbol: subscriptionRoutes
// @forge:end
