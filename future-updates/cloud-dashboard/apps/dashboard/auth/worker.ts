import { authPage, authError } from './page';
// @forge:component
// id: github_viewer_authorization
// name: GitHub Viewer Authorization
// description: State-bound PKCE token exchange for browser-only repository read access.
// container: container:dashboard_backend
// responsibilities:
// - Bind authorization to an expiring signed cookie and exact dashboard origin.
// - Exchange authorization codes without storing tokens or proxying repository data.
// interfaces:
// - name: GitHub Authorization
//   kind: HTTP
//   entrypoint: GET /auth/github/start; GET /auth/github/callback
//   description: Perform signed-state PKCE login for the configured viewer origin.
//   inputs: []
//   outputs: []
// @forge:end
/** Authentication only: no repository content, token persistence or request logging. */
export interface AuthEnv {
  GITHUB_CLIENT_ID: string; GITHUB_CLIENT_SECRET: string; STATE_SECRET: string;
  DASHBOARD_ORIGIN: string; AUTH_ORIGIN: string;
}
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const utf8 = (text: string) => new TextEncoder().encode(text);
const decode = (text: string) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
async function key(secret: string) { return crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]); }
function origin(value: string) {
  const url = new URL(value);
  if (url.origin !== value || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) throw new Error("Invalid origin");
  return value;
}
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
function cookie(value: string, env: AuthEnv, expired = false) { return `forge_oauth=${value}; HttpOnly; SameSite=Lax; Path=/auth/github; Max-Age=${expired ? 0 : 300}${env.AUTH_ORIGIN?.startsWith("https:") ? "; Secure" : ""}`; }
export async function handleAuth(request: Request, env: AuthEnv, send: typeof fetch = fetch): Promise<Response> {
  try {
    origin(env.DASHBOARD_ORIGIN); origin(env.AUTH_ORIGIN);
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || env.STATE_SECRET.length < 32) throw new Error("Not configured");
    const url = new URL(request.url);
    if (url.origin !== env.AUTH_ORIGIN || request.method !== "GET") return authError("Page Not Found", "Return to the dashboard to start GitHub sign-in.", 404);
    if (url.pathname === "/auth/github/start") {
      const channel = url.searchParams.get("channel") ?? "";
      if (!/^[a-f0-9]{64}$/.test(channel)) return authError("Sign-In Link Invalid", "Return to the dashboard and select Sign In With GitHub to try again.");
      const state = random(); const verifier = random();
      const body = b64(utf8(JSON.stringify({ state, verifier, channel, expires: Date.now() + 300000 })));
      const signature = b64(new Uint8Array(await crypto.subtle.sign("HMAC", await key(env.STATE_SECRET), utf8(body))));
      const target = new URL("https://github.com/login/oauth/authorize");
      target.search = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: env.AUTH_ORIGIN + "/auth/github/callback", state, code_challenge: b64(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(verifier)))), code_challenge_method: "S256" }).toString();
      return new Response(null, { status: 302, headers: { ...headers, Location: target.href, "Set-Cookie": cookie(body + "." + signature, env) } });
    }
    if (url.pathname !== "/auth/github/callback") return authError("Page Not Found", "Return to the dashboard to start GitHub sign-in.", 404);
    const value = request.headers.get("cookie")?.split("; ").find(c => c.startsWith("forge_oauth="))?.slice(12) ?? "";
    const [body, signature] = value.split(".");
    if (!body || !signature || value.length > 2048 || !(await crypto.subtle.verify("HMAC", await key(env.STATE_SECRET), decode(signature), utf8(body)))) throw new Error("Invalid state");
    const state = JSON.parse(new TextDecoder().decode(decode(body)));
    if (state.expires <= Date.now() || state.state !== url.searchParams.get("state")) throw new Error("Expired state");
    const code = url.searchParams.get("code");
    let token: string | undefined; let expiresIn = 3600;
    if (code && code.length < 1024 && !url.searchParams.has("error")) {
      const response = await send("https://github.com/login/oauth/access_token", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: env.AUTH_ORIGIN + "/auth/github/callback", code_verifier: state.verifier }),
      });
      const result = await response.json() as { access_token?: string; token_type?: string; expires_in?: number };
      if (response.ok && result.token_type?.toLowerCase() === "bearer" && typeof result.access_token === "string") { token = result.access_token; expiresIn = Number.isFinite(result.expires_in) ? Math.max(1, Math.min(result.expires_in!, 28800)) : 3600; }
    }
    const nonce = random();
    const data = JSON.stringify({ type: "forge-github-auth", channel: state.channel, token, expiresIn }).replaceAll("<", "\\u003c");
    const target = JSON.stringify(env.DASHBOARD_ORIGIN).replaceAll("<", "\\u003c");
    const page = authPage(token ? "GitHub Connected" : "Sign-In Unsuccessful", token ? "Your GitHub connection is ready. You can close this window and return to the dashboard." : "GitHub access wasn’t granted. Return to the dashboard to try again.", '', `<script nonce="${nonce}">if(window.opener)window.opener.postMessage(${data},${target});</script>`);
    return new Response(page, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8", "Set-Cookie": cookie("", env, true), "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'` } });
  } catch {
    return authError("Sign-In Unsuccessful", "This sign-in request may have expired. Close this window and start again from the dashboard.", 400, { "Set-Cookie": cookie("", env, true) });
  }
}
export default { fetch(request: Request, env: AuthEnv): Promise<Response> { return handleAuth(request, env); } };

// @forge:code
// id: authorize_github_viewer
// name: Authorize Github Viewer
// description: Validate origin and callback state, exchange PKCE authorization and send the token
//   only to the configured viewer window.
// component: component:github_viewer_authorization
// @forge:end
