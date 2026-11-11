import { webcrypto } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { handleAuth, type AuthEnv } from '../auth/worker';
import { githubLocator, loadSnapshot } from './snapshot-provider';
const env: AuthEnv = { GITHUB_CLIENT_ID: 'client', GITHUB_CLIENT_SECRET: 'secret', STATE_SECRET: 's'.repeat(32), DASHBOARD_ORIGIN: 'http://localhost:4185', AUTH_ORIGIN: 'http://localhost:4175' };
beforeEach(() => { vi.stubGlobal('crypto', webcrypto); window.history.replaceState({}, '', '?provider=github&repository=example/demo'); });
afterEach(() => vi.unstubAllGlobals());
// @forge:test_case
// id: flow_github_viewer_login_23
// name: Binds sign-in to its cookie, state and pkce verifier
// description: The real OAuth worker constructs the GitHub consent redirect, binds signed
//   state and PKCE, and exchanges a code through a substituted GitHub transport; live consent
//   is not exercised.
// verifies:
// - criterion: criterion:flow_github_viewer_login_23_behavior
//   description: The real OAuth worker constructs the GitHub consent redirect, binds signed
//     state and PKCE, and exchanges a code through a substituted GitHub transport; live consent
//     is not exercised.
// - criterion: criterion:private_viewer_session
//   description: Verify signed cookie state and independently calculated PKCE challenge with
//     substituted GitHub exchange.
// symbol: binds sign-in to its cookie, state and PKCE verifier
// @forge:end
it('binds sign-in to its cookie, state and PKCE verifier', async () => {
  const start = await handleAuth(new Request(env.AUTH_ORIGIN + '/auth/github/start?channel=' + 'a'.repeat(64)), env);
  expect(start.status).toBe(302);
  const target = new URL(start.headers.get('location')!);
  expect(target.origin).toBe('https://github.com');
  expect(target.searchParams.get('code_challenge_method')).toBe('S256');
  const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ token_type: 'bearer', access_token: 'user-token', expires_in: 3600 }));
  const callback = await handleAuth(new Request(env.AUTH_ORIGIN + '/auth/github/callback?code=one-use&state=' + target.searchParams.get('state'), { headers: { cookie: start.headers.get('set-cookie')!.split(';')[0] } }), env, send);
  expect(callback.status).toBe(200);
  expect(callback.headers.get('cache-control')).toBe('no-store');
  expect(callback.headers.get('set-cookie')).toContain('Max-Age=0');
  const page = await callback.text();
  expect(page).toContain('user-token'); expect(page).toContain(env.DASHBOARD_ORIGIN); expect(page).not.toContain(env.GITHUB_CLIENT_SECRET);
  const body = send.mock.calls[0][1]!.body as URLSearchParams;
  const challenge = Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(body.get('code_verifier')!))).toString('base64url');
  expect(challenge).toBe(target.searchParams.get('code_challenge'));
});
it.each(['', 'forge_oauth=forged.signature'])('rejects missing/tampered state without exchanging a token [%#]', async cookie => {
  const send = vi.fn();
  expect((await handleAuth(new Request(env.AUTH_ORIGIN + '/auth/github/callback?code=x&state=x', { headers: { cookie } }), env, send)).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
});
it('rejects invalid repository locators and arbitrary manifest paths', () => {
  for (const query of ['?provider=other', '?provider=github&repository=../bad', '?provider=github&repository=a/b&ref=../secret', '?provider=github&repository=a/b&manifest=secret']) expect(() => githubLocator(query)).toThrow();
});

it('loads the selected source branch through the same-origin backend', async () => {
  const revision = 'a'.repeat(40);
  const value = {schema_version:'1.1.0',model:{system:{id:'demo'}},findings:[],links:[],locations:{},source:{revision,repository:'example/demo',branch:'main'}};
  const send = vi.fn().mockResolvedValue(Response.json(value)); vi.stubGlobal('fetch',send);
  expect((await loadSnapshot()).source.revision).toBe(revision);
  expect(send.mock.calls[0][0]).toBe('/api/model?repository=example%2Fdemo&ref=main');
  expect(send).toHaveBeenCalledTimes(1);
});
it('reports branch read failures', async () => {
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('',{status:502})));
  await expect(loadSnapshot()).rejects.toThrow('source branch');
});

// @forge:test_case
// id: flow_github_viewer_login_24
// name: Reject mismatched and expired OAuth state
// description: Use real signed state cookies and reject a mismatched callback, exact expiry and later expiry before any substituted GitHub token exchange.
// symbol: rejects mismatched and expired OAuth state before calling GitHub
// verifies:
// - criterion: criterion:flow_github_viewer_login_24_behavior
//   description: Signed state mismatch and expiration, including the exact boundary, cause a 400 with no provider call.
// @forge:end
it('rejects mismatched and expired OAuth state before calling GitHub', async () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, 'now');
  try {
    for (const elapsed of [0, 300000, 300001]) {
      clock.mockReturnValue(now);
      const start = await handleAuth(new Request(env.AUTH_ORIGIN + '/auth/github/start?channel=' + 'a'.repeat(64)), env);
      const state = new URL(start.headers.get('location')!).searchParams.get('state');
      clock.mockReturnValue(now + elapsed);
      const send = vi.fn();
      const response = await handleAuth(new Request(env.AUTH_ORIGIN + '/auth/github/callback?code=unused&state=' + (elapsed ? state : 'mismatch'), {headers: {cookie: start.headers.get('set-cookie')!.split(';')[0]}}), env, send);
      expect(response.status).toBe(400);
      expect(send).not.toHaveBeenCalled();
      expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
    }
  } finally { clock.mockRestore(); }
});
