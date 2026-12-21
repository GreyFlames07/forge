import { basename, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Use the same folder-based DNS label as the packaged CLI launcher. */
export function projectHostname(root: string): string {
  const slug = basename(resolve(root)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 63).replace(/-+$/g, '') || 'project';
  return `${slug}.forge.localhost`;
}

/** Keep development on the packaged Python API, without factory services or mutation APIs. */
export function localApi(python: string, root: string, env: NodeJS.ProcessEnv, startupTimeoutMs = 10_000) {
  const child = spawn(python, ['-m', 'forge_cli.dashboard', root, '0', '--parent-stdin'], {env, stdio:['pipe','pipe','pipe']});
  let port: number | undefined;
  let output = '';
  let settleReady: (value: number | undefined) => void = () => {};
  const ready = new Promise<number | undefined>(resolve => { settleReady = resolve; });
  const startupTimer = setTimeout(() => settleReady(undefined), startupTimeoutMs);
  startupTimer.unref();
  const unavailable = () => { port = undefined; clearTimeout(startupTimer); settleReady(undefined); };
  child.stdout.on('data', chunk => {
    output += chunk.toString();
    const end = output.indexOf('\n');
    if (end >= 0 && port === undefined) {
      try {
        const candidate = JSON.parse(output.slice(0, end)).port;
        if (!Number.isInteger(candidate) || candidate < 1 || candidate > 65535) throw new Error('Invalid API port');
        port = candidate; clearTimeout(startupTimer); settleReady(port);
      } catch { unavailable(); child.kill(); }
      output = '';
    }
  });
  child.stderr.resume();
  child.on('error', unavailable);
  child.on('exit', unavailable);
  return {
    close: () => { unavailable(); child.kill(); },
    handle: async (incoming: IncomingMessage, response: ServerResponse) => {
      const host = incoming.headers.host ?? '';
      const hostname = host.replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1', '[::1]', projectHostname(root)].includes(hostname) ||
          (!['GET', 'HEAD'].includes(incoming.method ?? 'GET') && incoming.headers.origin !== `http://${host}`)) {
        response.writeHead(403); response.end(); return;
      }
      if (!['GET', 'HEAD'].includes(incoming.method ?? 'GET')) {
        response.writeHead(405); response.end(JSON.stringify({error:'Read-only model viewer'})); return;
      }
      if (!['/forge-model.json', '/api/health'].includes((incoming.url ?? '').split('?')[0])) {
        response.writeHead(404); response.end(); return;
      }
      if (!port) await ready;
      const livePort = port;
      if (response.destroyed || incoming.aborted) return;
      if (!livePort) { response.writeHead(503); response.end(JSON.stringify({error:'Local API unavailable.'})); return; }
      const target = `127.0.0.1:${livePort}`;
      const upstream = httpRequest({hostname:'127.0.0.1', port:livePort, path:incoming.url,
        method:incoming.method, headers:{...incoming.headers, host:target, ...(incoming.headers.origin ? {origin:`http://${target}`} : {})}}, result => {
        response.writeHead(result.statusCode ?? 502, result.headers); result.pipe(response);
      });
      upstream.on('error', () => { if (!response.headersSent) response.writeHead(503); response.end(); });
      incoming.pipe(upstream);
    },
  };
}
// @forge:code
// id: bridge_local_dashboard_api
// name: Bridge Local Dashboard API
// description: Delegate project-hostname development requests to the packaged loopback API, preserving
//   exact project host and same-origin checks and closing the child with its parent.
// component: component:cli_dashboard
// verification:
//   required: []
// @forge:end
