import { test, expect } from '@playwright/test';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

test.skip(process.env.FORGE_CLOUD_E2E !== '1', 'Run forge test --cloud for the isolated real Docker/SSH journey.');

// @forge:test_case
// id: portable_cloud_worker_infrastructure_journey
// symbol: portable worker provisions, reconnects, restarts and retains real Work state
// name: Portable Cloud Worker Infrastructure Journey
// description: Use actual Docker deployment authority, OpenSSH, committed Git onboarding, worker
//   services and browser persistence; reconnect and restart without losing tickets or replacing identity.
// verifies:
// - criterion: criterion:cloud_worker_persistent_journey
//   description: The public CLI provisions an owned container, exposes Work over real SSH, retains tickets and independently running maintenance, and cleans up owned resources.
// - criterion: criterion:cloud_worker_private_access
//   description: Wrong-key SSH access fails, only SSH is published, and browser requests traverse the loopback tunnel.
// - criterion: criterion:cloud_worker_portable_image
//   description: The public CLI builds the installed portable runtime for the actual Docker target architecture without including an ignored customer credential file.
// - criterion: criterion:cloud_checkout_safe_sync
//   description: A real Git daemon serves pushes; polling updates source independently of private ticket edits and preserves unrelated dirty source.
// - criterion: criterion:cloud_checkout_visibility
//   description: Work displays the actual branch and updated commit, pending reasons and explicit checks over SSH.
// - criterion: criterion:cloud_task_isolation
//   description: Native Codex starts under the dedicated task UID with escalation disabled, while coordinator data and API paths deny access without extra container capabilities.
// @forge:end
test('portable worker provisions, reconnects, restarts and retains real Work state', async ({page,request}, info)=>{
  test.setTimeout(1_200_000);
  const workspace=realpathSync(mkdtempSync(join(tmpdir(),'forge-cloud-acceptance-')));
  const root=join(workspace,'project');mkdirSync(root);
  const client=join(workspace,'client state');
  const forge=resolve('../../packages/cli/.venv/bin/forge');
  const worker='test-'+crypto.randomUUID().replaceAll('-','').slice(0,16);
  const container='forge-'+worker;
  const gitContainer=container+'-git';
  const scope=execFileSync('docker',['context','show'],{encoding:'utf8'}).trim();
  const architecture=execFileSync('docker',['info','--format','{{.Architecture}}'],{encoding:'utf8'}).trim();
  const platform=['arm64','aarch64'].includes(architecture)?'linux/arm64':'linux/amd64';
  const env={...process.env,FORGE_HOME:client};
  for(const key of ['FORGE_INPUT','FORGE_OUTPUT_DIR','FORGE_RESULT','FORGE_RUN_ID','FORGE_ENVIRONMENT'])delete env[key];
  const pids=new Set<number>();let resource='';
  const docker=(...args:string[])=>execFileSync('docker',['--context',scope,...args],{encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
  const launch=()=>new Promise<any>((done,reject)=>{
    const child=spawn(forge,['--project',root,'launch','cloud','--no-browser','--json'],{env});
    let stdout='',stderr='';child.stdout.on('data',s=>stdout+=s);child.stderr.on('data',s=>stderr+=s);
    child.once('error',reject);child.once('exit',code=>{
      if(code!==0){reject(new Error('Cloud launch failed: '+stdout+' '+stderr));return;}
      try{const value=JSON.parse(stdout);if(value.tunnel_pid)pids.add(value.tunnel_pid);resource=value.resource_id;done(value)}catch(e){reject(e)}
    });
  });
  try{
    execFileSync(forge,['--project',root,'init','--offline'],{env,stdio:'pipe'});
    writeFileSync(join(root,'.gitignore'),'.forge/local/\n.env\n');
    writeFileSync(join(root,'.env'),'NEVER_COPY_THIS_CLIENT_CREDENTIAL=private-test-value\n');
    writeFileSync(join(root,'README.md'),'Committed project baseline\n');
    const authority=join(root,'.forge/scripts/cloud');mkdirSync(authority,{recursive:true});
    writeFileSync(join(authority,'worker.sh'),readFileSync(resolve('../../recipes/cloud/docker-worker.sh')));
    writeFileSync(join(root,'.forge/cloud.yaml'),JSON.stringify({version:1,worker,scope,platform,authority:'.forge/scripts/cloud/worker.sh'}));
    for(const args of [['init','-b','main'],['config','user.name','Forge acceptance'],['config','user.email','forge@example.invalid'],['add','.'],['commit','-m','test: isolated cloud worker baseline']])execFileSync('git',['-C',root,...args],{stdio:'pipe'});
    const revision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
    // Repackaging identical cached runtime bytes must retain the immutable image ID,
    // including before any container pins that ID against Docker's image cleanup.
    const packaged=JSON.parse(execFileSync(forge,['--project',root,'launch','cloud','--build-only','--platform',platform,'--json'],{env,encoding:'utf8',timeout:300000}));
    // Two public invocations race against one private allocation lock and native container identity.
    const [first,concurrent]=await Promise.all([launch(),launch()]);
    expect(first.state).toBe('ready');expect(concurrent.resource_id).toBe(first.resource_id);
    expect(first.image.id).toBe(packaged.image.id);
    expect(concurrent.url).toBe(first.url);expect(concurrent.tunnel_pid).toBe(first.tunnel_pid);
    const inspect=JSON.parse(docker('inspect',resource))[0];
    expect(Object.keys(inspect.NetworkSettings.Ports)).toEqual(['2222/tcp']);
    expect(inspect.Mounts.some((m:any)=>m.Type==='volume'&&m.Destination==='/var/lib/forge')).toBe(true);
    expect(inspect.Config.Labels['com.forge.worker']).toBe(worker);
    expect(docker('exec','--user','forge',resource,'codex','--version')).toContain('0.174.0');
    expect(docker('exec','--user','forge',resource,'claude','--version')).toContain('2.1.337');
    expect(inspect.HostConfig.Privileged).toBe(false);
    expect(inspect.HostConfig.CapAdd ?? []).toEqual([]);
    const boundary = docker('exec',resource,'python','-I','-c',`
import os,subprocess
from forge_cli.cloud_executor import JAIL,command
p=JAIL/'work/boundary-acceptance';p.mkdir();os.chown(p,1001,1001)
h=JAIL/'home/agent';h.mkdir(exist_ok=True,mode=0o700);os.chown(h,1001,1001)
probe='''import os,pathlib
assert os.getuid()==1001 and os.getgroups()==[]
assert "NoNewPrivs:\\t1" in pathlib.Path("/proc/self/status").read_text()
assert os.readlink("/proc/self/exe")
for path in ("/var/lib/forge/home","/var/lib/forge/work"):
 try: os.listdir(path)
 except PermissionError: pass
 else: raise AssertionError("Task accessed private coordinator directory")
assert not pathlib.Path("/var/run/docker.sock").exists()
print("Task boundary passed")'''
subprocess.run(command(p,['python','-c',probe]),check=True)
subprocess.run(command(p,['codex','--version']),check=True)
`);
    expect(boundary).toContain('Task boundary passed');
    expect(boundary).toContain('codex-cli 0.174.0');
    // A browser can orphan helper processes. PID 1 must reap them so repeated tasks
    // do not exhaust the worker's bounded PID allowance.
    const orphan = docker('exec',resource,'python','-I','-c',
      "import os,time;p=os.fork();exec('time.sleep(0.2);os._exit(0)' if p==0 else 'print(p,flush=True)')");
    await expect.poll(()=>docker('exec',resource,'python','-I','-c',
      `from pathlib import Path;print(Path('/proc/${orphan}').exists())`)).toBe('False');
    expect(JSON.parse(await (await request.get(new URL('/api/health',first.url).href)).text()).worker_id).toBe(worker);
    const snapshot=await (await request.get(new URL('/forge-model.json',first.url).href)).json();
    expect(snapshot.source.revision).toBe(revision);
    docker('exec',resource,'test','!','-f','/var/lib/forge/work/project/.env');
    await page.goto(first.url);
    await expect(page.getByRole('heading',{name:'Work',exact:true})).toBeVisible();
    // An actual isolated Git service serves the same bare remote that receives local pushes.
    const remoteDir=join(workspace,'git-remote');mkdirSync(remoteDir);
    const remotePath=join(remoteDir,'project.git');
    execFileSync('git',['init','--bare',remotePath],{stdio:'pipe'});
    execFileSync('git',['-C',root,'remote','add','origin',remotePath],{stdio:'pipe'});
    execFileSync('git',['-C',root,'push','origin','main'],{stdio:'pipe'});
    docker('run','--detach','--name',gitContainer,'--label',`com.forge.test=${worker}`,
      '--mount',`type=bind,src=${remoteDir},dst=/srv,readonly`,'--entrypoint','git',
      inspect.Config.Image,'-c','safe.directory=*','daemon','--export-all','--base-path=/srv','--listen=0.0.0.0','/srv');
    const remoteIP=JSON.parse(docker('inspect',gitContainer))[0].NetworkSettings.Networks.bridge.IPAddress;
    docker('exec','--user','forge',resource,'git','-C','/var/lib/forge/work/project','remote','add','origin',`git://${remoteIP}/project.git`);
    writeFileSync(join(root,'README.md'),'Published from local\n');
    execFileSync('git',['-C',root,'add','README.md'],{stdio:'pipe'});
    execFileSync('git',['-C',root,'commit','-m','test: publish clean cloud update'],{stdio:'pipe'});
    execFileSync('git',['-C',root,'push','origin','main'],{stdio:'pipe'});
    const published=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
    // The shared connection popover exposes sync from any dashboard page.
    await page.getByRole('button',{name:'GitHub connection',exact:true}).click();
    // No manual check: prove the supervised worker polls without a client push callback.
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText(published.slice(0,8),{timeout:90000});
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText('Up to date');
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText('Branch main');
    await page.keyboard.press('Escape');
    expect(docker('exec','--user','forge',resource,'git','-C','/var/lib/forge/work/project','rev-parse','HEAD')).toBe(published);
    expect((await (await request.get(new URL('/forge-model.json',first.url).href)).json()).source.revision).toBe(published);
    await page.getByRole('button',{name:'New ticket',exact:true}).click();
    await page.getByLabel('Title',{exact:true}).fill('Cloud worker persists this ticket');
    await page.getByRole('button',{name:'Add criterion',exact:true}).click();
    await page.getByLabel('AC1',{exact:true}).fill('Survives worker restart');
    await page.getByRole('button',{name:'Create ticket',exact:true}).click();
    await expect(page.getByRole('button',{name:'Save ticket',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await expect(page.getByRole('region',{name:'Work queue'})).toContainText('Cloud worker persists this ticket');
    // Cloud tickets are private durable state: a subsequent source push must still synchronize.
    writeFileSync(join(root,'README.md'),'Second published update must wait\n');
    execFileSync('git',['-C',root,'add','README.md'],{stdio:'pipe'});
    execFileSync('git',['-C',root,'commit','-m','test: preserve dirty worker'],{stdio:'pipe'});
    execFileSync('git',['-C',root,'push','origin','main'],{stdio:'pipe'});
    await page.getByRole('button',{name:'GitHub connection',exact:true}).click();
    await page.getByRole('button',{name:'Check for updates',exact:true}).click();
    const secondPublished=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText(secondPublished.slice(0,8));
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText('Up to date');
    await page.keyboard.press('Escape');
    expect(docker('exec','--user','forge',resource,'git','-C','/var/lib/forge/work/project','rev-parse','HEAD')).toBe(secondPublished);
    expect(docker('exec','--user','forge',resource,'git','-C','/var/lib/forge/work/project','status','--porcelain')).toBe('');
    await page.screenshot({path:info.outputPath('cloud-work.png'),fullPage:true});
    writeFileSync(join(root,'README.md'),'Local edit must not replace remote work\n');
    const reused=await launch();expect(reused.resource_id).toBe(resource);expect(reused.url).toBe(first.url);
    docker('stop',resource);
    const restarted=await launch();expect(restarted.resource_id).toBe(resource);
    await page.goto(restarted.url);
    await expect(page.getByRole('region',{name:'Work queue'})).toContainText('Cloud worker persists this ticket');
    const remoteTicket=JSON.parse(docker('exec',resource,'python','-c',"import json,pathlib;print(next(p.read_text() for p in pathlib.Path('/var/lib/forge/work/project/.forge/local/work/tickets').glob('*.json')))"));
    expect(remoteTicket.acceptance).toEqual([{id:'AC1',description:'Survives worker restart'}]);
    expect(docker('exec',resource,'cat','/var/lib/forge/work/project/README.md')).toBe('Second published update must wait');
    // Verify wrong client credentials cannot use the same SSH endpoint and trusted host pin.
    const privateDir=join(client,'cloud',readdirSync(join(client,'cloud'))[0]);
    const hostPin=readFileSync(join(privateDir,'known_hosts'),'utf8').split(' ')[0];
    const current=JSON.parse(docker('inspect',resource))[0];
    const sshPort=current.NetworkSettings.Ports['2222/tcp'][0].HostPort;
    const wrong=join(workspace,'wrong-key');execFileSync('ssh-keygen',['-q','-t','ed25519','-N','','-f',wrong]);
    const denied=spawnSync('ssh',['-T','-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-o',`HostKeyAlias=${hostPin}`,'-o',`UserKnownHostsFile="${join(privateDir,'known_hosts')}"`,'-i',wrong,'-p',sshPort,'forge@127.0.0.1','true'],{encoding:'utf8'});
    expect(denied.status).not.toBe(0);expect(denied.stderr).toContain('Permission denied');
    for(const pid of pids){try{process.kill(pid,'SIGTERM')}catch{}}pids.clear();
    await expect.poll(()=>{
      const value=docker('exec',resource,'python','-c',"import http.client,json,socket;c=http.client.HTTPConnection('127.0.0.1',4174);c.sock=socket.socket(socket.AF_UNIX);c.sock.connect('/var/lib/forge/home/dashboard.sock');c.request('GET','/api/forge/maintenance');print(json.load(c.getresponse())['runner']['state'])");return value;
    },{timeout:15000}).toBe('running');
    expect(JSON.parse(docker('inspect',resource))[0].State.Running).toBe(true);
    await info.attach('cloud-worker-identity.json',{body:JSON.stringify({resource_id:resource,worker_id:worker,revision,platform,target:'isolated local Docker authority',substitutions:['Docker Desktop replaces a client cloud deployment authority; SSH, runtime, browser and persistence are real.']},null,2),contentType:'application/json'});
  }finally{
    try{docker('rm','--force',gitContainer)}catch{}
    await page.close();
    for(const pid of pids){try{process.kill(pid,'SIGTERM')}catch{}}
    try{
      const owned=JSON.parse(docker('inspect',container))[0];
      if(owned.Config.Labels?.['com.forge.worker']===worker){
        const logs=spawnSync('docker',['--context',scope,'logs',container],{encoding:'utf8'});
        await info.attach('worker.log',{body:logs.stdout+logs.stderr,contentType:'text/plain'});
        docker('rm','--force',owned.Id);
      }
    }catch{/* A failed creation may not have reserved a container. */}
    try{
      const volume=JSON.parse(docker('volume','inspect',container+'-data'))[0];
      if(volume.Labels?.['com.forge.worker']===worker)docker('volume','rm',container+'-data');
    }catch{/* No owned volume remains, or the native failure already has evidence. */}
    for(const log of ['authority.log','ssh.log']){
      try{const base=join(client,'cloud',readdirSync(join(client,'cloud'))[0]);await info.attach(log,{body:readFileSync(join(base,log)),contentType:'text/plain'})}catch{}
    }
    if(info.status!==info.expectedStatus){try{await info.attach('image-build.log',{body:readFileSync(join(root,'.forge/local/cloud/image-build.log')),contentType:'text/plain'})}catch{}}
    rmSync(workspace,{recursive:true,force:true});
  }
});

// @forge:test_case
// id: cloud_github_native_device_request
// symbol: GitHub device login is shared between cloud launch and Work without credential forwarding
// name: Cloud GitHub Native Device Request
// description: Provision a real isolated worker for the configured GitHub origin, request
//   a native device code through launch or explicit reconnect for public repositories, and inspect
//   the same attempt in cloud Work over SSH.
//   GitHub is real; unattended runs stop before human permission consent and never invent a token.
// verifies:
// - criterion: criterion:cloud_github_device_login
//   description: Native GitHub CLI requests the actual code; launch or explicit browser reconnect exposes public progress only.
// - criterion: criterion:cloud_github_reconnect
//   description: Work displays the same code and fixed URL, concurrent requests reuse it, and foreign-origin requests fail.
// @forge:end
test('GitHub device login is shared between cloud launch and Work without credential forwarding',async({page,request},info)=>{
  test.setTimeout(1_200_000);
  const workspace=realpathSync(mkdtempSync(join(tmpdir(),'forge-github-device-')));
  const root=join(workspace,'project');mkdirSync(root);
  const client=join(workspace,'client state');
  const forge=resolve('../../packages/cli/.venv/bin/forge');
  const origin=process.env.FORGE_GITHUB_E2E_ORIGIN??execFileSync('git',['-C',resolve('../..'),'remote','get-url','origin'],{encoding:'utf8'}).trim();
  expect(origin).toMatch(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);
  const worker='github-'+crypto.randomUUID().replaceAll('-','').slice(0,14);
  const container='forge-'+worker;
  const scope=execFileSync('docker',['context','show'],{encoding:'utf8'}).trim();
  const architecture=execFileSync('docker',['info','--format','{{.Architecture}}'],{encoding:'utf8'}).trim();
  const platform=['arm64','aarch64'].includes(architecture)?'linux/arm64':'linux/amd64';
  const env={...process.env,FORGE_HOME:client};
  for(const key of ['FORGE_INPUT','FORGE_OUTPUT_DIR','FORGE_RESULT','FORGE_RUN_ID','FORGE_ENVIRONMENT'])delete env[key];
  let pid:number|undefined;
  const docker=(...args:string[])=>execFileSync('docker',['--context',scope,...args],{encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
  try{
    execFileSync(forge,['--project',root,'init','--offline'],{env,stdio:'pipe'});
    const authority=join(root,'.forge/scripts/cloud');mkdirSync(authority,{recursive:true});
    writeFileSync(join(authority,'worker.sh'),readFileSync(resolve('../../recipes/cloud/docker-worker.sh')));
    writeFileSync(join(root,'.forge/cloud.yaml'),JSON.stringify({version:1,worker,scope,platform,branch:'main',authority:'.forge/scripts/cloud/worker.sh'}));
    for(const args of [['init','-b','main'],['config','user.name','Device login acceptance'],['config','user.email','device@example.invalid'],['remote','add','origin',origin],['add','.'],['commit','-m','test: isolated GitHub device worker']])execFileSync('git',['-C',root,...args],{stdio:'pipe'});
    const launched=spawnSync(forge,['--project',root,'launch','cloud','--no-browser','--json'],{env,encoding:'utf8',timeout:300000});
    expect(launched.status,launched.stdout+' '+launched.stderr).toBe(0);
    const first=JSON.parse(launched.stdout);pid=first.tunnel_pid;
    // Public repositories verify read access without sign-in; private targets can already
    // have a pending launch code. Explicit reconnect still exercises the real device flow.
    expect(['authenticated','pending']).toContain(first.github.state);
    const authUrl=new URL('/api/forge/work',first.url).href;
    const base=new URL(first.url).origin;
    const denied=await request.post(authUrl,{headers:{Origin:'https://foreign.invalid','X-Forge-Observe':'1'},data:{action:'github_login'}});
    expect(denied.status()).toBe(403);
    await page.goto(first.url);
    await page.getByRole('button',{name:'GitHub connection',exact:true}).click();
    if(first.github.state==='authenticated'){
      await expect(page.getByText('GitHub access verified',{exact:false}).first()).toBeVisible();
      await page.getByRole('button',{name:'Reconnect GitHub',exact:true}).click();
    }
    await expect(page.getByLabel('GitHub device code')).toHaveText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, {timeout:45_000});
    const code=await page.getByLabel('GitHub device code').innerText();
    if(first.github.state==='pending'){
      expect(code).toBe(first.github.user_code);
      expect(launched.stderr).toContain(code);
      expect(launched.stderr).toContain('https://github.com/login/device');
    }
    const repeated=await request.post(authUrl,{headers:{Origin:base,'X-Forge-Observe':'1'},data:{action:'github_login'}});
    expect((await repeated.json()).github.user_code).toBe(code);
    await expect(page.getByRole('link',{name:'Open GitHub'})).toHaveAttribute('href','https://github.com/login/device');
    await expect(page.getByRole('button',{name:'GitHub sign-in pending'})).toBeDisabled();
    await page.screenshot({path:info.outputPath('github-device-work.png'),fullPage:true});
    const nativeState=JSON.parse(docker('exec',first.resource_id,'cat','/var/lib/forge/work/project/.forge/local/github-auth/status.json'));
    expect(nativeState.state).toBe('pending');
    expect(nativeState.user_code).toBe(code);
    expect(nativeState).not.toHaveProperty('oauth_token');
    expect(nativeState).not.toHaveProperty('access_token');
    await info.attach('github-device-target.json',{body:JSON.stringify({target:origin,worker:worker,native_cli:'actual gh auth login --web',human_consent:'Not automated; this connected check stops at the real pending code.'}),contentType:'application/json'});
  }finally{
    await page.close();
    if(pid){try{process.kill(pid,'SIGTERM')}catch{}}
    try{const owned=JSON.parse(docker('inspect',container))[0];if(owned.Config.Labels?.['com.forge.worker']===worker)docker('rm','--force',container)}catch{}
    try{const owned=JSON.parse(docker('volume','inspect',container+'-data'))[0];if(owned.Labels?.['com.forge.worker']===worker)docker('volume','rm',container+'-data')}catch{}
    rmSync(workspace,{recursive:true,force:true});
  }
});
