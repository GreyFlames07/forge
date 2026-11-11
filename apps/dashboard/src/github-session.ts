/** GitHub viewer credentials are memory-only and never shared with the Forge account session. */
let accessToken = "";
let expiry: ReturnType<typeof setTimeout> | undefined;
let revision = 0;
export const sessionRevision = () => revision;
export const githubToken = () => accessToken;
export function notifyConnection() { window.dispatchEvent(new Event("forge-connection")); }
export function setGithubToken(token: string, seconds = 3600) {
  if (expiry) clearTimeout(expiry);
  accessToken = token;
  revision++;
  if (token) expiry = setTimeout(() => setGithubToken(""), Math.min(Math.max(seconds, 1), 28800) * 1000);
  window.dispatchEvent(new Event("forge-session"));
}
export function authOrigin() {
  const configured = import.meta.env.VITE_GITHUB_AUTH_ORIGIN as string | undefined;
  if (!configured) return window.location.origin;
  const url = new URL(configured);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("Invalid authentication origin.");
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Authentication configuration must be an origin.");
  return url.origin;
}
export async function signInGithub(): Promise<void> {
  const origin = authOrigin();
  const channel = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  const popup = window.open(`${origin}/auth/github/start?channel=${channel}`, "forge-github", "width=600,height=740,popup");
  if (!popup) throw new Error("Allow popups to sign in with GitHub.");
  return new Promise((resolve, reject) => {
    const finish = (error?: string) => {
      clearTimeout(timeout); clearInterval(closed); window.removeEventListener("message", receive);
      popup.close();
      if (error) reject(new Error(error)); else resolve();
    };
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== popup || event.data?.channel !== channel || event.data?.type !== "forge-github-auth") return;
      if (typeof event.data.token !== "string" || !event.data.token || !Number.isFinite(event.data.expiresIn)) return finish("GitHub sign-in was denied or failed. Try again.");
      setGithubToken(event.data.token, event.data.expiresIn);
      finish();
    };
    const timeout = setTimeout(() => finish("GitHub sign-in timed out. Try again."), 300000);
    const closed = setInterval(() => { if (popup.closed) finish("GitHub sign-in was cancelled."); }, 500);
    window.addEventListener("message", receive);
  });
}

// @forge:code
// id: manage_github_session
// name: Manage Github Session
// description: Keep expiring tokens in memory and validate popup origin, source and random channel
//   before accepting authorization.
// component: component:github_snapshot_reader
// @forge:end
