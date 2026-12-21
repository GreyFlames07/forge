import { test, expect } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

// @forge:test_case
// id: shared_github_header_journey
// name: Shared GitHub header journey
// description: Initialize an isolated real CLI/Git checkout and inspect its branch and
//   commit through the shared header on every dashboard page, reload, and a narrow
//   viewport. Assert the former Work banner is absent and local mode offers no worker login.
// verifies:
// - criterion: criterion:cloud_checkout_visibility
//   description: Real local checkout identity remains accessible throughout dashboard navigation.
// @forge:end
test('shared GitHub control exposes the real checkout on every dashboard page', async ({page}, info) => {
  const root=mkdtempSync(join(tmpdir(),'forge-github-header-'));
  const python=resolve('../../packages/cli/.venv/bin/python');
  execFileSync(python,['-m','forge_cli','--project',root,'init'],{stdio:'pipe'});
  writeFileSync(join(root,'README.md'),'Isolated header acceptance project\n');
  for(const args of [['init','-b','workshop'],['add','README.md'],['-c','user.name=Forge test','-c','user.email=forge@example.invalid','-c','commit.gpgsign=false','commit','-m','test: header checkout']])
    execFileSync('git',['-C',root,...args],{stdio:'pipe'});
  const commit=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const server=spawn(python,['-m','forge_cli.dashboard',root,'0'],{stdio:['pipe','pipe','pipe']});
  server.stderr.resume();
  try {
    const port=await new Promise<number>((done,reject)=>{
      const lines=createInterface({input:server.stdout});
      const timer=setTimeout(()=>reject(new Error('Dashboard did not start')),10000);
      lines.once('line',line=>{clearTimeout(timer);lines.close();try{done(JSON.parse(line).port)}catch(error){reject(error)}});
      server.once('error',reject);
    });
    await page.goto(`http://127.0.0.1:${port}/?page=Work`);
    const header=page.locator('.dashboard-header');
    const trigger=header.getByRole('button',{name:'GitHub connection',exact:true});
    for(const name of ['Work','Overview','Architecture','Containers','Components','Data','Decisions','Supporting documents','Testing & validation','Test results','Deployments']) {
      await page.getByRole('button',{name,exact:true}).click();
      await expect(page.getByRole('heading',{name,level:1,exact:true})).toBeVisible();
      await expect(trigger).toBeVisible();
      await expect(page.getByRole('main',{name:`${name} page`,exact:true}).getByRole('region',{name:'Checkout status',exact:true})).toHaveCount(0);
      await trigger.click();
      const checkout=page.getByRole('region',{name:'Checkout status',exact:true});
      await expect(checkout).toContainText('Branch workshop');
      await expect(checkout).toContainText(commit.slice(0,8));
      await expect(checkout.getByRole('button',{name:'Reconnect GitHub'})).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
    await page.reload();
    await trigger.click();
    await expect(page.getByRole('region',{name:'Checkout status'})).toContainText(commit.slice(0,8));
    await page.setViewportSize({width:390,height:844});
    const popup=page.getByRole('dialog',{name:'GitHub connection details'});
    await expect(popup).toBeVisible();
    const box=(await popup.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('github-header-narrow.png'),fullPage:true});
  } finally {
    server.kill('SIGTERM');
    await new Promise<void>(done=>{if(server.exitCode!==null)done();else server.once('exit',()=>done());});
    rmSync(root,{recursive:true,force:true});
  }
});
