import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm, readdir, mkdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => { for (const action of cleanup.splice(0).reverse()) await action(); vi.unstubAllEnvs(); vi.resetModules(); });
async function server() {
  const folder = await mkdtemp(join(tmpdir(),'forge-backend-test-'));
  cleanup.push(() => rm(folder,{recursive:true,force:true}));
  await writeFile(join(folder,'index.html'),'<title>Forge</title>');
  vi.stubEnv('FORGE_DASHBOARD_ASSETS',folder);
  vi.stubEnv('FORGE_MODEL_PYTHON',resolve('../../packages/model/.venv/bin/python'));
  const {handle} = await import('./server');
  const service = createServer((req,res)=>{void handle(req,res).catch(()=>{res.writeHead(503);res.end();});});
  await new Promise<void>(resolve=>service.listen(0,'127.0.0.1',resolve));
  cleanup.push(()=>new Promise<void>(resolve=>{service.closeAllConnections();service.close(()=>resolve());}));
  return `http://127.0.0.1:${(service.address() as {port:number}).port}`;
}
// @forge:test_case
// id: cloud_backend_boundary
// name: Cloud Backend Boundary
// description: Exercise real HTTP routes and a real Python child, rejecting local operation access and cleaning temporary source on failure.
// symbol: serves UI and read-only cloud endpoints without exposing local operations
// verifies: []
// @forge:end
it('serves UI and read-only cloud endpoints without exposing local operations', async()=>{
  const origin = await server();
  expect(await (await fetch(origin)).text()).toContain('<title>Forge</title>');
  expect(await (await fetch(origin+'/api/health')).json()).toEqual({service:'forge-cloud',status:'ok'});
  expect((await fetch(origin+'/api/forge/test')).status).toBe(404);
  expect((await fetch(origin+'/api/model',{method:'POST'})).status).toBe(405);
  expect((await fetch(origin+'/api/model',{headers:{Authorization:'Basic secret'}})).status).toBe(400);
  const before = (await readdir(tmpdir())).filter(name=>name.startsWith('forge-cloud-')).sort();
  const response = await fetch(origin+'/api/model?repository=../invalid&ref=main');
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain('Traceback');
  await vi.waitFor(async()=>expect((await readdir(tmpdir())).filter(name=>name.startsWith('forge-cloud-')).sort()).toEqual(before));
});

it('blocks private assets and symlink escapes and prevents framing', async () => {
  const origin = await server();
  const folder = process.env.FORGE_DASHBOARD_ASSETS!;
  await mkdir(join(folder, '.git'));
  await writeFile(join(folder, '.git', 'config'), 'private repository config');
  const outside = folder + '-private.txt';
  await writeFile(outside, 'private material');
  cleanup.push(() => rm(outside, {force:true}));
  await symlink(outside, join(folder, 'linked.txt'));
  expect((await fetch(origin + '/.git/config')).status).toBe(404);
  expect((await fetch(origin + '/linked.txt')).status).toBe(404);
  expect((await fetch(origin + '/%ZZ')).status).toBe(400);
  const response = await fetch(origin);
  expect(response.status).toBe(200);
  expect(response.headers.get('x-frame-options')).toBe('DENY');
  expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
});
