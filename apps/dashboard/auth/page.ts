import { template } from './page.json';
const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
/** Render a standalone auth page; actions and scripts are internal trusted markup only. */
export function authPage(title: string, description: string, actions = '', script = ''): string {
  const values: Record<string, string> = { TITLE: escape(title), DESCRIPTION: escape(description), STEP: 'Dashboard Access', NOTE: 'GitHub access is separate from your Forge account and subscription.', ACTIONS: actions, SCRIPT: script };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? '');
}
export function authError(title: string, description: string, status = 400, extra: Record<string, string> = {}): Response {
  return new Response(authPage(title, description), { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'", ...extra } });
}

// @forge:code
// id: render_github_auth_page
// name: Render Github Auth Page
// description: Escape dynamic text in the auth template and return non-cacheable error pages with
//   restrictive content policy.
// component: component:github_viewer_authorization
// @forge:end
