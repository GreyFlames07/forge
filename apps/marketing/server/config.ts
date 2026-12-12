import { createPrivateKey } from "node:crypto";
export function assertPublishableKey(supabaseKey: string): void {
  let publicKey = supabaseKey.startsWith("sb_publishable_");
  if (supabaseKey.startsWith("eyJ")) {
    try {
      publicKey =
        JSON.parse(
          Buffer.from(supabaseKey.split(".")[1], "base64url").toString(),
        ).role === "anon";
    } catch {
      publicKey = false;
    }
  }
  if (!publicKey)
    throw new Error(
      "Use a Supabase publishable or legacy anon key, never a secret/service-role key.",
    );
}
export function configFromEnv(env: NodeJS.ProcessEnv) {
  function required(key: string) {
    const value = env[key]?.trim();
    if (!value) throw new Error(`Missing server configuration: ${key}`);
    return value;
  }
  const origin = new URL(required("APP_ORIGIN"));
  if (
    origin.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(origin.hostname)
  )
    throw new Error("APP_ORIGIN must use HTTPS.");
  if (
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    origin.username ||
    origin.password
  )
    throw new Error("APP_ORIGIN must be an origin only.");
  const stripeKey = required("STRIPE_SECRET_KEY");
  if (!stripeKey.startsWith("sk_test_") && env.ALLOW_LIVE_BILLING !== "true")
    throw new Error("Live billing requires ALLOW_LIVE_BILLING=true.");
  const supabaseUrl = new URL(required("SUPABASE_URL"));
  if (
    supabaseUrl.protocol !== "https:" ||
    supabaseUrl.username ||
    supabaseUrl.password ||
    supabaseUrl.pathname !== "/" ||
    supabaseUrl.search ||
    supabaseUrl.hash
  )
    throw new Error("SUPABASE_URL must be an HTTPS origin.");
  const supabaseKey = required("SUPABASE_PUBLISHABLE_KEY");
  assertPublishableKey(supabaseKey);
  if (!/^sk_(test|live)_/.test(stripeKey))
    throw new Error("Invalid Stripe secret-key type.");
  const databaseUrl = required("DATABASE_URL");
  const database = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(database.protocol))
    throw new Error("DATABASE_URL must use PostgreSQL.");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) &&
    (env.DATABASE_SSL === "false" ||
      [
        "disable",
        "allow",
        "prefer",
        "require",
        "verify-ca",
        "no-verify",
      ].includes(database.searchParams.get("sslmode") || ""))
  )
    throw new Error("Remote database connections require verified TLS.");
  if (env.ENTITLEMENT_PRIVATE_KEY || env.ENTITLEMENT_KEY_ID) {
    if (!env.ENTITLEMENT_PRIVATE_KEY || !env.ENTITLEMENT_KEY_ID)
      throw new Error("Both entitlement signing key and key ID are required.");
    try {
      if (
        createPrivateKey(env.ENTITLEMENT_PRIVATE_KEY).asymmetricKeyType !==
        "ed25519"
      )
        throw new Error("Wrong key type");
    } catch {
      throw new Error(
        "Entitlement signing requires a valid Ed25519 private key.",
      );
    }
  }
  return {
    releaseDirectory: env.FORGE_RELEASE_DIRECTORY?.trim() || undefined,
    entitlementPrivateKey: env.ENTITLEMENT_PRIVATE_KEY,
    entitlementKeyId: env.ENTITLEMENT_KEY_ID,
    origin: origin.origin,
    databaseUrl,
    supabaseUrl: supabaseUrl.origin,
    supabaseKey,
    stripeKey,
    stripePublishableKey: env.STRIPE_PUBLISHABLE_KEY?.trim() || "",
    webhookSecret: env.STRIPE_WEBHOOK_SECRET?.trim() || "",
    prices: {
      monthly: required("STRIPE_MONTHLY_PRICE_ID"),
      annual: required("STRIPE_ANNUAL_PRICE_ID"),
    },
    live: stripeKey.startsWith("sk_live_"),
  };
}
export type Config = Omit<
  ReturnType<typeof configFromEnv>,
  "entitlementPrivateKey" | "entitlementKeyId" | "releaseDirectory"
> & { entitlementPrivateKey?: string; entitlementKeyId?: string; releaseDirectory?: string };

// @forge:code
// id: validate_commercial_configuration
// name: Validate Commercial Configuration
// description: Validate configured origins, provider keys, database transport and billing prices
//   before serving requests.
// component: component:commercial_http_api
// @forge:end
