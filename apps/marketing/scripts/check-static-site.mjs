// Build the same website for a custom-domain root and a GitHub project subpath.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const project=resolve(import.meta.dirname,'..');
for(const [name,base] of [['root','/'],['project','/forge/']]) {
 const env={...process.env,FORGE_SITE_BASE:base,FORGE_RELEASE_DIRECTORY:'',FORGE_RELEASE_SOURCE:''};
 for(const [command,args] of [['npm',['run','build']],['node',['e2e/static-site-driver.mjs','dist',base,resolve(project,'../../.forge/local/pages-static',name)]]]) {
  const result=spawnSync(command,args,{cwd:project,env,stdio:'inherit',timeout:240000});
  if(result.error) throw result.error;
  if(result.status!==0) process.exit(result.status??1);
 }
}
