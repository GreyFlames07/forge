import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const authClient =
  url && key
    ? createClient(url, key, {
        auth: { flowType: "pkce", detectSessionInUrl: false },
      })
    : null;
export function configuredAuth() {
  if (!authClient)
    throw new Error(
      "Account services are not configured yet. Please try again later.",
    );
  return authClient;
}
export async function accountApi<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const { data, error } = await configuredAuth().auth.getSession();
  if (error || !data.session) throw new Error("Sign in to continue.");
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(path.startsWith("/account") &&
      sessionStorage.getItem("forge.workspace." + data.session.user.id)
        ? {
            "X-Forge-Organization": sessionStorage.getItem(
              "forge.workspace." + data.session.user.id,
            )!,
          }
        : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response
    .json()
    .catch(() => ({ error: "Account services are unavailable." }));
  if (!response.ok)
    throw new Error(result.error || "The request failed. Please try again.");
  return result as T;
}
export type BillingCycle = "monthly" | "annual";
export type Plan = {
  cycle: BillingCycle;
  amount: number;
  currency: string;
};
export async function loadPlans(): Promise<Plan[]> {
  const response = await fetch("/api/plans");
  if (!response.ok) throw new Error("Pricing is currently unavailable.");
  const result = await response.json();
  const plans: unknown = result?.plans;
  if (
    !Array.isArray(plans) ||
    plans.some(
      (plan) =>
        !plan ||
        !["monthly", "annual"].includes(plan.cycle) ||
        !Number.isSafeInteger(plan.amount) ||
        plan.amount < 0 ||
        typeof plan.currency !== "string" ||
        !/^[a-z]{3}$/i.test(plan.currency),
    ) ||
    new Set(plans.map((plan) => plan.cycle)).size !== plans.length
  )
    throw new Error("Pricing is currently unavailable.");
  return plans;
}
export const formatPrice = (plan: Plan) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: plan.currency,
  }).format(plan.amount / 100);
export const socialProviders = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
  { id: "azure", label: "Microsoft" },
] as const;
export type SocialProvider = (typeof socialProviders)[number]["id"];

/** Only offer providers enabled by the project's authentication service. */
export async function loadSocialProviders(): Promise<SocialProvider[]> {
  if (!url || !key) return [];
  const response = await fetch(`${url}/auth/v1/settings`, {
    headers: { apikey: key },
  });
  if (!response.ok) throw new Error("Sign-in options are unavailable.");
  const settings = await response.json();
  return socialProviders
    .filter((p) => settings.external?.[p.id] === true)
    .map((p) => p.id);
}

export async function startSocialSignIn(
  provider: SocialProvider,
  cycle: string,
) {
  if (!socialProviders.some((p) => p.id === provider))
    throw new Error("Unsupported sign-in provider.");
  sessionStorage.setItem(
    "forge.auth.cycle",
    cycle === "annual" ? "annual" : "monthly",
  );
  const { error } = await configuredAuth().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      ...(provider === "azure" ? { scopes: "email" } : {}),
    },
  });
  if (error) throw error;
}

// React StrictMode may mount the callback twice; exchange each one-use code once.
let callbackExchange: { code: string; promise: Promise<void> } | undefined;
export function completeSocialSignIn(code: string): Promise<void> {
  if (callbackExchange?.code === code) return callbackExchange.promise;
  const promise = (async () => {
    const { data, error } =
      await configuredAuth().auth.exchangeCodeForSession(code);
    if (error || !data.session)
      throw new Error("Sign-in could not be completed. Please try again.");
  })();
  callbackExchange = { code, promise };
  return promise;
}

// @forge:code
// id: call_account_service
// name: Call Account Service
// description: Attach the current bearer token and selected organization to account API requests;
//   query enabled social providers and deduplicate callback exchange.
// component: component:commercial_auth_ui
// @forge:end
