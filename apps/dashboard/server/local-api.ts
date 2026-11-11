import { spawn } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Keep development on the packaged Python API, including explicit monitoring scripts. */
export function localApi(python: string, root: string, env: NodeJS.ProcessEnv) {
  const child = spawn(python, ['-m', 'forge_cli.dashboard', root, '0', '--parent-stdin'], {env, stdio:['pipe','pipe','pipe']});
  let port: number | undefined;
  let output = '';
  child.stdout.on('data', chunk => {
    output += chunk.toString();
    const end = output.indexOf('\n');
    if (end >= 0 && port === undefined) {
      try { port = JSON.parse(output.slice(0, end)).port; } catch { child.kill(); }
      output = '';
    }
  });
  child.stderr.resume();
  child.on('error', () => { port = undefined; });
  child.on('exit', () => { port = undefined; });
  return {
    close: () => child.kill(),
    handle: (incoming: IncomingMessage, response: ServerResponse) => {
      const host = incoming.headers.host ?? '';
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) ||
          (incoming.method !== 'GET' && incoming.headers.origin !== `http://${host}`)) {
        response.writeHead(403); response.end(); return;
      }
      if (!port) { response.writeHead(503); response.end(JSON.stringify({error:'Local API is starting.'})); return; }
      const target = `127.0.0.1:${port}`;
      const upstream = httpRequest({hostname:'127.0.0.1', port, path:incoming.url,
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
// description: Delegate development monitoring requests to the packaged loopback API, preserving same-origin checks and closing the child with its parent.
// component: component:cli_dashboard
// @forge:end
