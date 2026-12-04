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
  const response=await fetch(origin+'/api/forge/monitoring',{method:'POST',headers:{Origin:origin}});
  expect(await response.json()).toEqual({origin:`http://127.0.0.1:${target}`,host:`127.0.0.1:${target}`,path:'/api/forge/monitoring'});
  const brandedOrigin=`http://project.forge.localhost:${port}`;
  const withHost = (path:string, host:string, requestOrigin?:string) => new Promise<{status:number; json:()=>Promise<unknown>}>((resolve,reject) => {
    const req=httpRequest(origin+path,{method:requestOrigin?'POST':'GET',headers:{Host:host,...(requestOrigin?{Origin:requestOrigin}:{})}}, response=>{
      let body='';response.on('data',chunk=>{body+=chunk;});
      response.on('end',()=>resolve({status:response.statusCode!,json:async()=>JSON.parse(body)}));
    });
    req.on('error',reject);req.end();
  });
  const branded=await withHost('/api/forge/monitoring',`project.forge.localhost:${port}`,brandedOrigin);
  expect(branded.status).toBe(200);
  expect(await branded.json()).toEqual({origin:`http://127.0.0.1:${target}`,host:`127.0.0.1:${target}`,path:'/api/forge/monitoring'});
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
  const api=localApi('python','/project',{});const port=await listen(createServer(api.handle));
  expect((await fetch(`http://127.0.0.1:${port}/api/forge/monitoring`)).status).toBe(503);
});
// @forge:test_case
// id: local_dashboard_api_bridge
// name: Local dashboard API bridge
// description: Reject cross-origin development requests, proxy valid requests to the shared API and report unavailable backends.
// component: component:cli_dashboard
// verifies: []
// @forge:end

it.each([
  ['Forge Workspace', 'forge-workspace'], ['Café_App', 'caf-app'], ['---', 'project'],
  ['A'.repeat(80), 'a'.repeat(63)], ['a'.repeat(62)+' !!', 'a'.repeat(62)],
])('creates a DNS-safe project hostname for %s', (name, slug) => {
  expect(projectHostname(`/projects/${name}`)).toBe(`${slug}.forge.localhost`);
});
