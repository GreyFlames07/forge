import { Router, urlencoded } from "express";
import rateLimit from "express-rate-limit";
import type { Pool } from "pg";
import {
  createHash,
  randomBytes,
  createPrivateKey,
  createPublicKey,
  sign,
} from "node:crypto";
import type { Config } from "./config";
import { HttpError, transaction } from "./billing";
import { workspaceAccess, uuid } from "./workspaces";

// @forge:component
// id: commercial_cli_identity
// name: CLI Identity Authority
// container: container:commercial_api
// description: Exchange explicit website approval for revocable CLI sessions and organisation installation leases.
// responsibilities:
// - Enforce authenticated ownership and preserve durable retry identity.
// @forge:end
export const tokenHash = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const deviceGrant = "urn:ietf:params:oauth:grant-type:device_code";
function tokens() {
  return {
    access_token: "forge_access_" + secret(),
    refresh_token: "forge_refresh_" + secret(),
    token_type: "Bearer",
    expires_in: 900,
  };
}
export function publicIdentityConfig(config: Config) {
  const keys: Record<string, string> = {};
  if (config.entitlementPrivateKey && config.entitlementKeyId)
    keys[config.entitlementKeyId] = createPublicKey(
      createPrivateKey(config.entitlementPrivateKey),
    )
      .export({ type: "spki", format: "pem" })
      .toString();
  return {
    url: config.origin,
    issuer: config.origin,
    client_id: "forge-cli",
    public_keys: keys,
  };
}
export function deviceRoutes(pool: Pool, config: Config) {
  const router = Router();
  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: 60,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  router.use(urlencoded({ extended: false, limit: "4kb" }));
  router.use((req, _res, next) => {
    req.body ??= {};
    next();
  });
  router.post("/device/code", async (req, res) => {
    if (req.body.client_id !== "forge-cli")
      throw new HttpError(400, "Unknown client.");
    const device = secret(),
      code = randomBytes(6).toString("hex").toUpperCase();
    await pool.query(
      "INSERT INTO commercial.cli_devices(device_hash,user_code,client_id,expires_at) VALUES($1,$2,$3,now()+interval '10 minutes')",
      [tokenHash(device), code, "forge-cli"],
    );
    res.json({
      device_code: device,
      user_code: code,
      verification_uri: config.origin + "/cli/authorize",
      expires_in: 600,
      interval: 5,
    });
  });
  router.post("/token", async (req, res) => {
    if (req.body.client_id !== "forge-cli")
      throw new HttpError(400, "Unknown client.");
    const result = await transaction(pool, async (db) => {
      if (req.body.grant_type === deviceGrant) {
        if (typeof req.body.device_code !== "string")
          return { error: "invalid_grant" };
        const row = (
          await db.query(
            "SELECT * FROM commercial.cli_devices WHERE device_hash=$1 FOR UPDATE",
            [tokenHash(req.body.device_code)],
          )
        ).rows[0];
        if (
          !row ||
          row.consumed ||
          new Date(row.expires_at).getTime() <= Date.now()
        )
          return { error: "expired_token" };
        if (
          row.polled_at &&
          Date.now() - new Date(row.polled_at).getTime() <
            row.interval_seconds * 1000
        ) {
          await db.query(
            "UPDATE commercial.cli_devices SET polled_at=now(),interval_seconds=interval_seconds+5 WHERE device_hash=$1",
            [row.device_hash],
          );
          return { error: "slow_down" };
        }
        await db.query(
          "UPDATE commercial.cli_devices SET polled_at=now() WHERE device_hash=$1",
          [row.device_hash],
        );
        if (row.decision === "denied") return { error: "access_denied" };
        if (row.decision !== "approved")
          return { error: "authorization_pending" };
        const t = tokens();
        await db.query(
          "INSERT INTO commercial.cli_sessions(user_id,email,access_hash,refresh_hash,access_expires_at,expires_at) VALUES($1,$2,$3,$4,now()+interval '15 minutes',now()+interval '30 days')",
          [
            row.user_id,
            row.email,
            tokenHash(t.access_token),
            tokenHash(t.refresh_token),
          ],
        );
        await db.query(
          "UPDATE commercial.cli_devices SET consumed=true WHERE device_hash=$1",
          [row.device_hash],
        );
        return t;
      }
      if (
        req.body.grant_type === "refresh_token" &&
        typeof req.body.refresh_token === "string"
      ) {
        const hash = tokenHash(req.body.refresh_token);
        const row = (
          await db.query(
            "SELECT * FROM commercial.cli_sessions WHERE refresh_hash=$1 OR previous_refresh_hash=$1 FOR UPDATE",
            [hash],
          )
        ).rows[0];
        if (
          !row ||
          row.revoked_at ||
          new Date(row.expires_at).getTime() <= Date.now()
        )
          return { error: "invalid_grant" };
        if (row.refresh_hash !== hash) {
          await db.query(
            "UPDATE commercial.cli_sessions SET revoked_at=now() WHERE id=$1",
            [row.id],
          );
          return { error: "invalid_grant" };
        }
        const t = tokens();
        await db.query(
          "UPDATE commercial.cli_sessions SET previous_refresh_hash=refresh_hash,refresh_hash=$2,access_hash=$3,access_expires_at=now()+interval '15 minutes' WHERE id=$1",
          [row.id, tokenHash(t.refresh_token), tokenHash(t.access_token)],
        );
        return t;
      }
      return { error: "unsupported_grant_type" };
    });
    res.status("error" in result ? 400 : 200).json(result);
  });
  return router;
}
export async function cliUser(pool: Pool, token: string) {
  const row = (
    await pool.query(
      "SELECT id,user_id,email FROM commercial.cli_sessions WHERE access_hash=$1 AND revoked_at IS NULL AND access_expires_at>now() AND expires_at>now()",
      [tokenHash(token)],
    )
  ).rows[0];
  return row
    ? {
        id: row.user_id,
        email: row.email,
        email_confirmed_at: "verified",
        sessionId: row.id,
      }
    : null;
}
export function identityRoutes(pool: Pool, config: Config) {
  const router = Router();
  router.post("/cli/approve", async (req, res) => {
    if (res.locals.cliSession)
      throw new HttpError(403, "Approve using your website session.");
    if (
      typeof req.body.userCode !== "string" ||
      !/^[A-F0-9]{12}$/.test(req.body.userCode) ||
      !["approve", "deny"].includes(req.body.decision)
    )
      throw new HttpError(
        400,
        "Enter the code shown in your terminal and choose approve or deny.",
      );
    const r = await pool.query(
      `UPDATE commercial.cli_devices SET user_id=$2,email=$3,decision=$4 WHERE user_code=$1 AND expires_at>now() AND decision IS NULL AND consumed=false RETURNING user_code`,
      [
        req.body.userCode,
        res.locals.user.id,
        res.locals.user.email,
        req.body.decision === "approve" ? "approved" : "denied",
      ],
    );
    if (!r.rowCount) throw new HttpError(409, "Code expired or already used.");
    res.json({ ok: true });
  });
  router.get("/cli/me", async (_req, res) =>
    res.json({ id: res.locals.user.id, email: res.locals.user.email }),
  );
  router.get("/cli/sessions", async (_req, res) =>
    res.json({
      sessions: (
        await pool.query(
          "SELECT id,created_at,expires_at,revoked_at FROM commercial.cli_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
          [res.locals.user.id],
        )
      ).rows,
    }),
  );
  router.post("/cli/logout", async (_req, res) => {
    if (res.locals.cliSession)
      await pool.query(
        "UPDATE commercial.cli_sessions SET revoked_at=now() WHERE id=$1",
        [res.locals.cliSession],
      );
    res.json({ ok: true });
  });
  router.delete("/cli/sessions/:id", async (req, res) => {
    await pool.query(
      "UPDATE commercial.cli_sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2",
      [uuid(req.params.id), res.locals.user.id],
    );
    res.json({ ok: true });
  });
  router.post("/installations/:action", async (req, res) => {
    if (!["activate", "refresh", "deactivate"].includes(req.params.action))
      throw new HttpError(404, "Unknown installation action.");
    const actor = res.locals.user.id;
    if (req.params.action === "deactivate") {
      await pool.query(
        "UPDATE commercial.installations SET revoked_at=now() WHERE id=$1 AND user_id=$2",
        [uuid(req.body.installation_id), actor],
      );
      res.json({ ok: true });
      return;
    }
    if (!config.entitlementPrivateKey || !config.entitlementKeyId)
      throw new HttpError(503, "Entitlement signing is not configured.");
    const key = createPrivateKey(config.entitlementPrivateKey);
    if (key.asymmetricKeyType !== "ed25519")
      throw new HttpError(503, "Entitlement signing key must use Ed25519.");
    const result = await transaction(pool, async (db) => {
      const w = await workspaceAccess(db, uuid(req.body.organization), actor);
      const a = (
        await db.query("SELECT * FROM commercial.accounts WHERE user_id=$1", [
          w.billing_account_id,
        ])
      ).rows[0];
      if (
        !a ||
        a.subscription_status !== "active" ||
        !a.reconciled_at ||
        Date.now() - new Date(a.reconciled_at).getTime() > 24 * 3600_000 ||
        !a.current_period_end ||
        new Date(a.current_period_end).getTime() <= Date.now()
      )
        throw new HttpError(
          403,
          "An active, recently verified organisation subscription is required.",
        );
      let row;
      if (req.params.action === "refresh") {
        row = (
          await db.query(
            "SELECT * FROM commercial.installations WHERE id=$1 AND user_id=$2 AND workspace_id=$3 AND revoked_at IS NULL FOR UPDATE",
            [uuid(req.body.installation_id), actor, w.id],
          )
        ).rows[0];
        if (!row) throw new HttpError(403, "Installation unavailable.");
      } else {
        const requestId = uuid(req.body.request_id),
          token = req.body.installation_token;
        if (
          typeof token !== "string" ||
          !/^forge_install_[A-Za-z0-9_-]{43}$/.test(token)
        )
          throw new HttpError(400, "Invalid installation registration secret.");
        await db.query(
          "INSERT INTO commercial.installations(user_id,workspace_id,token_hash,request_id) VALUES($1,$2,$3,$4) ON CONFLICT(request_id) DO NOTHING",
          [actor, w.id, tokenHash(token), requestId],
        );
        row = (
          await db.query(
            "SELECT * FROM commercial.installations WHERE request_id=$1 FOR UPDATE",
            [requestId],
          )
        ).rows[0];
        if (
          !row ||
          row.user_id !== actor ||
          row.workspace_id !== w.id ||
          row.token_hash !== tokenHash(token) ||
          row.revoked_at
        )
          throw new HttpError(
            409,
            "Installation request conflicts with an existing registration.",
          );
        row.token = token;
      }
      const now = Math.floor(Date.now() / 1000),
        until = Math.min(
          now + 3600,
          Math.floor(new Date(a.current_period_end).getTime() / 1000),
        );
      const header = Buffer.from(
        JSON.stringify({
          alg: "EdDSA",
          typ: "JWT",
          kid: config.entitlementKeyId,
        }),
      ).toString("base64url");
      const claims = Buffer.from(
        JSON.stringify({
          iss: config.origin,
          aud: "forge-entitlement",
          sub: actor,
          iat: now,
          nbf: now,
          exp: Math.min(
            until + 86400,
            Math.floor(new Date(a.current_period_end).getTime() / 1000),
          ),
          valid_until: until,
          installation_id: row.id,
          organization: w.id,
        }),
      ).toString("base64url");
      const data = header + "." + claims;
      return {
        installation_id: row.id,
        lease:
          data + "." + sign(null, Buffer.from(data), key).toString("base64url"),
        ...(row.token ? { installation_token: row.token } : {}),
      };
    });
    res.json(result);
  });
  return router;
}

// @forge:code
// id: issue_cli_identity
// name: Issue CLI Identity
// description: Only explicit website approval can issue CLI access and refresh tokens.
//   Hash secrets, rotate refresh credentials, enforce expiry and revoke sessions server-side.
// component: component:commercial_cli_identity
// symbol: deviceRoutes
// @forge:end

// @forge:entity_shape
// entity: entity:cli_pairing_request
// definition:
//   fields:
//   - name: device_hash
//     type: string
//     required: true
//   - name: user_code
//     type: string
//     required: true
//   - name: client_id
//     type: string
//     required: true
//   - name: expires_at
//     type: datetime
//     required: true
//   - name: polled_at
//     type: datetime
//     required: false
//   - name: interval_seconds
//     type: integer
//     required: true
//   - name: user_id
//     type: string
//     required: false
//   - name: email
//     type: string
//     required: false
//   - name: decision
//     type:
//       enum:
//       - approved
//       - denied
//     required: false
//   - name: consumed
//     type: boolean
//     required: true
// @forge:end

// @forge:storage
// id: cli_device_store
// name: Cli Device Store
// description: Observed persistence used by cli pairing request.
// entity: entity:cli_pairing_request
// owner: component:commercial_cli_identity
// store: external_system:supabase
// kind: postgresql
// location:
//   table: commercial.cli_devices
// access_patterns:
// - Look up hashed device code and explicit user-code approval.
// - Consume once; deny expired or denied requests; scheduled cleanup removes old devices.
// @forge:end

// @forge:code
// id: manage_cli_sessions_installations
// name: Manage Cli Sessions Installations
// description: Approve or deny pairing, revoke current sessions and activate, refresh or deactivate
//   organization-bound signed installation leases.
// component: component:commercial_cli_identity
// symbol: identityRoutes
// @forge:end
