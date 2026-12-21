import { createServer, request as httpRequest } from 'node:http';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { localApi, projectHostname } from '../server/local-api';
vi.mock('node:child_process',()=>({spawn:vi.fn()}));
const servers:ReturnType<typeof createServer>[]=[];
afterEach(async()=>{for(const server of servers.splice(0)){server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}});
async function listen(server:ReturnType<typeof createServer>) {
  servers.push(server);await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  return (server.address() as {port:number}).port;
}
it('keeps origin checks at the dev boundary and delegates valid requests to the shared API',async()=>{
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:vi.fn()});
  vi.mocked(spawn).mockReturnValue(child as never);
  const api=localApi('python','/project',{});
  const target=await listen(createServer((request,response)=>{response.setHeader('Content-Type','application/json');response.end(JSON.stringify({origin:request.headers.origin,host:request.headers.host,path:request.url}));}));
  child.stdout.write(JSON.stringify({port:target})+'\n');
  const port=await listen(createServer(api.handle));const origin=`http://127.0.0.1:${port}`;
  expect((await fetch(origin+'/api/forge/observe',{method:'POST',headers:{Origin:'https://other.test'}})).status).toBe(403);
  expect((await fetch(origin+'/api/forge/monitoring',{method:'POST',headers:{Origin:origin}})).status).toBe(405);
  const response=await fetch(origin+'/forge-model.json',{headers:{Origin:origin}});
  expect(await response.json()).toEqual({origin:`http://127.0.0.1:${target}`,host:`127.0.0.1:${target}`,path:'/forge-model.json'});
  const withHost = (path:string, host:string, requestOrigin?:string) => new Promise<{status:number; json:()=>Promise<unknown>}>((resolve,reject) => {
    const req=httpRequest(origin+path,{method:requestOrigin?'POST':'GET',headers:{Host:host,...(requestOrigin?{Origin:requestOrigin}:{})}}, response=>{
      let body='';response.on('data',chunk=>{body+=chunk;});
      response.on('end',()=>resolve({status:response.statusCode!,json:async()=>JSON.parse(body)}));
    });
    req.on('error',reject);req.end();
  });
  const branded=await withHost('/forge-model.json',`project.forge.localhost:${port}`);
  expect(branded.status).toBe(200);
  expect(await branded.json()).toEqual({host:`127.0.0.1:${target}`,path:'/forge-model.json'});
  for (const host of ['other.forge.localhost','project.forge.localhost.evil.test','evil.test']) {
    expect((await withHost('/forge-model.json',`${host}:${port}`)).status).toBe(403);
  }
  expect((await withHost('/api/forge/monitoring',`project.forge.localhost:${port}`,origin)).status).toBe(403);
  api.close();expect(child.kill).toHaveBeenCalled();
  expect(spawn).toHaveBeenCalledWith('python',['-m','forge_cli.dashboard','/project','0','--parent-stdin'],expect.objectContaining({stdio:['pipe','pipe','pipe']}));
});
it('reports unavailable backend instead of silently dropping a check',async()=>{
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:vi.fn()});
  vi.mocked(spawn).mockReturnValue(child as never);
  const api=localApi('python','/project',{},20);const port=await listen(createServer(api.handle));
  expect((await fetch(`http://127.0.0.1:${port}/forge-model.json`)).status).toBe(503);
});
// @forge:test_case
// component: component:cli_dashboard
// description: Reject cross-origin development requests, proxy valid requests to the shared API
//   and report unavailable backends.
// id: local_dashboard_api_bridge
// name: Local dashboard API bridge
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:bridge_local_dashboard_api
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end

it.each([
  ['Forge Workspace', 'forge-workspace'], ['Café_App', 'caf-app'], ['---', 'project'],
  ['A'.repeat(80), 'a'.repeat(63)], ['a'.repeat(62)+' !!', 'a'.repeat(62)],
])('creates a DNS-safe project hostname for %s', (name, slug) => {
  expect(projectHostname(`/projects/${name}`)).toBe(`${slug}.forge.localhost`);
});


it('holds the first model request until the actual backend announces readiness', async () => {
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:vi.fn()});
  vi.mocked(spawn).mockReturnValue(child as never);
  const api=localApi('python','/project',{});
  const target=await listen(createServer((_request,response)=>response.end('ready')));
  let entered: () => void = () => {};
  const received=new Promise<void>(resolve=>{entered=resolve;});
  const port=await listen(createServer((request,response)=>{entered();void api.handle(request,response);}));
  const pending=fetch(`http://127.0.0.1:${port}/forge-model.json`);
  await received;
  child.stdout.write(JSON.stringify({port:target})+'\n');
  const response=await pending;
  expect(response.status).toBe(200);
  expect(await response.text()).toBe('ready');
  api.close();
});

it('fails pending startup requests immediately when the backend exits', async () => {
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:vi.fn()});
  vi.mocked(spawn).mockReturnValue(child as never);
  const api=localApi('python','/project',{});
  let entered: () => void = () => {};
  const received=new Promise<void>(resolve=>{entered=resolve;});
  const port=await listen(createServer((request,response)=>{entered();void api.handle(request,response);}));
  const pending=fetch(`http://127.0.0.1:${port}/forge-model.json`);
  await received;child.emit('exit',1);
  expect((await pending).status).toBe(503);
  api.close();
});


it('does not reuse an announced port after its backend has exited', async () => {
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill:vi.fn()});
  vi.mocked(spawn).mockReturnValue(child as never);
  const api=localApi('python','/project',{});
  const reached=vi.fn();
  const target=await listen(createServer((_request,response)=>{reached();response.end('ready');}));
  child.stdout.write(JSON.stringify({port:target})+'\n');
  const port=await listen(createServer(api.handle));
  const url=`http://127.0.0.1:${port}/forge-model.json`;
  expect((await fetch(url)).status).toBe(200);
  child.emit('exit',1);
  expect((await fetch(url)).status).toBe(503);
  expect(reached).toHaveBeenCalledTimes(1);
  api.close();
});
