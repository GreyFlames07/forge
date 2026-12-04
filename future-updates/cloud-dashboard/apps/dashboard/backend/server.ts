import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleAuth, type AuthEnv } from '../auth/worker';

// @forge:code
// id: serve_cloud_dashboard
// name: Serve Cloud Dashboard
// description: Serve dashboard assets, GitHub authorization and bounded model compilation from one backend.
// component: component:cloud_model_reader
// @forge:end
const directory = fileURLToPath(new URL('.', import.meta.url));
const assets = resolve(process.env.FORGE_DASHBOARD_ASSETS || `${directory}/../dist-hosted`);
let active = 0;
function reply(response: ServerResponse, status: number, body: string, type = 'application/json') {
  response.writeHead(status, {'Content-Type': type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'});
  response.end(body);
}
export async function handle(request: IncomingMessage, response: ServerResponse) {
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Content-Security-Policy', "frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  const url = new URL(request.url || '/', 'http://localhost');
  if (url.pathname === '/api/work' && request.method === 'POST') {
    const authorization = request.headers.authorization || '';
    if (!/^Bearer [^\s]{1,4096}$/.test(authorization)) return reply(response, 401, '{"error":"Sign in to GitHub"}');
    if (request.headers['content-type'] !== 'application/json') return reply(response,415,'{}');
    // Browser requests must be same-origin; outbound CLI connectors carry a bearer token.
    if (request.headers.origin && request.headers.origin !== process.env.AUTH_ORIGIN) return reply(response,403,'{}');
    if (active >= 2) return reply(response,503,'{"error":"Service busy; retry shortly"}');
    let body = '';
    for await (const chunk of request) {
      body += chunk.toString();
      if (Buffer.byteLength(body) > 65536) return reply(response,413,'{}');
    }
    let value;
    try { value = JSON.parse(body); if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(); } catch { return reply(response,400,'{}'); }
    active++;
    const child = spawn(process.env.FORGE_MODEL_PYTHON || 'python3', [resolve(directory, '../backend/work.py')], {stdio:['pipe','pipe','pipe']});
    const timer = setTimeout(() => child.kill('SIGKILL'),60000);
    let output = ''; let overflow = false;
    child.stdout.on('data', chunk => { output += chunk.toString(); if (Buffer.byteLength(output)>4*1024*1024) { overflow=true; child.kill('SIGKILL'); } });
    child.stderr.resume(); child.stdin.on('error',()=>{});
    child.stdin.end(JSON.stringify({...value,token:authorization.slice(7)}));
    child.on('error',()=> { if (!response.headersSent) reply(response,503,'{"error":"Work service unavailable"}'); });
    child.once('close',code=> { clearTimeout(timer); active--; if (!response.headersSent && !response.destroyed) reply(response,code===0 && !overflow?200:400, !overflow && output ? output : '{"error":"Work service unavailable"}'); });
    return;
  }
  if (request.method !== 'GET') return reply(response, 405, '{"error":"GET only"}');
  if (url.pathname === '/api/health') return reply(response, 200, '{"service":"forge-cloud","status":"ok"}');
  if (url.pathname.startsWith('/auth/github/')) {
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) if (typeof value === 'string') headers.set(name, value);
    const result = await handleAuth(new Request(new URL(request.url!, process.env.AUTH_ORIGIN), {headers}), process.env as unknown as AuthEnv);
    response.writeHead(result.status, Object.fromEntries(result.headers)); response.end(await result.text()); return;
  }
  if (url.pathname === '/api/model' || url.pathname === '/api/model-head') {
    if (active >= 2) return reply(response, 503, '{"error":"Model service busy; retry shortly."}');
    const repository = url.searchParams.get('repository') || '';
    const branch = url.searchParams.get('ref') || 'main';
    const authorization = request.headers.authorization || '';
    if (authorization && !/^Bearer [^\s]{1,4096}$/.test(authorization)) return reply(response, 400, '{"error":"Invalid authorization"}');
    if (repository.length > 200 || branch.length > 255) return reply(response, 400, '{"error":"Invalid repository or branch"}');
    active++;
    let workspace: string;
    try { workspace = await mkdtemp(resolve(tmpdir(), 'forge-cloud-')); } catch { active--; return reply(response,503,'{"error":"Temporary storage unavailable"}'); }
    const child = spawn(process.env.FORGE_MODEL_PYTHON || 'python3', [resolve(directory, '../backend/model.py')], {stdio:['pipe','pipe','pipe'], env:{...process.env,TMPDIR:workspace,TEMP:workspace,TMP:workspace}});
    const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
    let output = ''; let overflow = false;
    child.stdout.on('data', chunk => { output += chunk.toString(); if (Buffer.byteLength(output) > 32 * 1024 * 1024) { overflow = true; output = ''; child.kill('SIGKILL'); } });
    child.stderr.resume();
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({repository, branch, token:authorization.slice(7), head_only:url.pathname === '/api/model-head'}));
    response.once('close', () => { if (!response.writableEnded) child.kill('SIGKILL'); });
    child.once('error', () => { if (!response.headersSent) reply(response, 503, '{"error":"Model engine unavailable"}'); });
    child.once('close', code => {
      clearTimeout(timer); active--; void rm(workspace,{recursive:true,force:true});
      if (!response.headersSent && !response.destroyed) reply(response, code === 0 && !overflow ? 200 : 502, code === 0 && !overflow ? output : '{"error":"Could not read this branch. Check GitHub access, branch name and model files."}');
    });
    return;
  }
  if (url.pathname.startsWith('/api/')) return reply(response, 404, '{"error":"Unknown endpoint"}');
  let decoded: string;
  try { decoded = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); }
  catch { return reply(response, 400, '{"error":"Invalid path"}'); }
  if (decoded.split('/').some(part => part.startsWith('.')) || decoded.includes('\\')) return reply(response, 404, '{}');
  const path = resolve(assets, '.' + decoded);
  if (!path.startsWith(assets + '/')) return reply(response, 404, '{}');
  try {
    const [root, resolved] = await Promise.all([realpath(assets), realpath(path)]);
    if (!resolved.startsWith(root + '/')) return reply(response, 404, '{}');
    const content = await readFile(resolved);
    const types: Record<string,string> = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2', '.ico':'image/x-icon'};
    response.writeHead(200, {'Content-Type':types[extname(path)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff'}); response.end(content);
  } catch { reply(response, 404, '{}'); }
}
if (process.env.NODE_ENV !== 'test') createServer((req, res) => { void handle(req,res).catch(() => { if (!res.headersSent) reply(res,503,'{"error":"Service unavailable"}'); }); }).listen(Number(process.env.PORT || 4180), process.env.HOST || '127.0.0.1');
