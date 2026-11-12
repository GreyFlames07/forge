import type { Plugin } from 'vite';
import { authError } from '../auth/page';
import { handleAuth, type AuthEnv } from '../auth/worker';

/** Local-only adapter for the same authentication handler deployed as a Worker. */
export function authPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'forge-github-auth',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/auth/github/')) return next();
        if (!env.AUTH_ORIGIN || !env.GITHUB_CLIENT_ID) { const response = authError('Connection Not Configured', 'Register the Forge GitHub App, then restart the dashboard to enable sign-in.', 503); res.statusCode = response.status; response.headers.forEach((value, name) => res.setHeader(name, value)); res.end(await response.text()); return; }
        const headers = new Headers();
        for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(name, value);
        const response = await handleAuth(new Request(new URL(req.url, env.AUTH_ORIGIN), { method: req.method, headers }), env as unknown as AuthEnv);
        res.statusCode = response.status;
        response.headers.forEach((value, name) => res.setHeader(name, value));
        res.end(await response.text());
      });
    },
  };
}

// @forge:code
// id: adapt_local_github_auth
// name: Adapt Local Github Auth
// description: Adapt local Vite auth requests to the shared Worker handler; return configuration
//   errors when credentials are absent.
// component: component:cli_dashboard
// @forge:end
