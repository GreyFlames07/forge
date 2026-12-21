import { test, expect } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

// @forge:test_case
// id: unified_work_infrastructure_journey
// name: Unified Work Infrastructure Journey
// description: On an isolated real CLI dashboard and JSON store, inspect a seeded blocked episode,
//   create and reload an authored ticket, filter mixed work, recover old links, and retain separate Deployments.
// verifies:
// - criterion: criterion:unified_work_attention
//   description: The real browser combines persisted tickets and incidents and exposes unknown execution separately from recovery.
// - criterion: criterion:unified_work_navigation
//   description: Legacy links resolve to Work; editing persists through the actual API and Deployments remains independent.
// - criterion: criterion:unified_work_search
//   description: Escape retains search focus and restores results from persisted tickets in all three views.
// @forge:end
test('AC1 unified Work combines requested and detected work through the real local API', async ({page}, info) => {
  const root=mkdtempSync(join(tmpdir(),'forge-unified-work-'));
  const python=resolve('../../packages/cli/.venv/bin/python');
  execFileSync(python,['-m','forge_cli','--project',root,'init','--offline'],{stdio:'pipe'});
  const directory=join(root,'.forge/local/maintenance');
  mkdirSync(join(directory,'incidents'),{recursive:true});
  mkdirSync(join(directory,'events'),{recursive:true});
  const incident={id:'INC-demo',state:'blocked',dispatch:'unknown',attempts:1,environment:'production',component:'container:app',revision:null,detail:'Staging queue access is unavailable. Inspect native state before retrying.',created_at:'2026-12-05T12:00:00Z',updated_at:'2026-12-05T12:02:00Z'};
  writeFileSync(join(directory,'incidents','INC-demo.json'),JSON.stringify(incident));
  writeFileSync(join(directory,'events','demo.json'),JSON.stringify({id:'demo',incident:'INC-demo',code:'workflow_interrupted',at:'2026-12-05T12:02:00Z',environment:'production',revision:null,detail:incident.detail}));
  const server=spawn(python,['-m','forge_cli.dashboard',root,'0'],{stdio:['pipe','pipe','pipe']});
  server.stderr.resume();
  try {
    const port=await new Promise<number>((resolvePort,reject)=>{
      const lines=createInterface({input:server.stdout});
      const timeout=setTimeout(()=>reject(new Error('Local dashboard did not start')),10000);
      lines.once('line',line=>{clearTimeout(timeout);lines.close();try{resolvePort(JSON.parse(line).port)}catch(e){reject(e)}});
      server.once('error',reject);
    });
    const origin=`http://127.0.0.1:${port}`;
    await page.goto(origin+'/?page=Project%20management');
    await expect(page.getByRole('heading',{name:'Work',exact:true})).toBeVisible();
    await expect(page).toHaveURL(/page=Work/);
    await expect(page.getByRole('button',{name:'Project management',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Maintenance',exact:true})).toHaveCount(0);
    const queue=page.getByRole('region',{name:'Work queue',exact:true});
    const detail=page.getByRole('region',{name:'Work details',exact:true});
    await expect(queue.getByText('INC-demo',{exact:true})).toBeVisible();
    await expect(detail).toContainText('unknown · Runner: stopped');
    await expect(detail).toContainText('Production recovery');
    await expect(detail).toContainText('Unverified');
    await page.getByRole('button',{name:'New ticket',exact:true}).click();
    await page.getByLabel('Title',{exact:true}).fill('Export account history');
    await page.getByRole('button',{name:'Add criterion',exact:true}).click();
    await page.getByLabel('AC1',{exact:true}).fill('Download persisted account history');
    await page.getByRole('button',{name:'Create ticket',exact:true}).click();
    await expect(page.getByRole('button',{name:'Save ticket',exact:true})).toBeEnabled();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await expect(queue.getByText('Export account history',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:/Backlog/}).click();
    await expect(queue.getByText('INC-demo',{exact:true})).toHaveCount(0);
    await expect(detail.getByRole('heading',{name:'Export account history',exact:true})).toBeVisible();
    await test.step('AC1 clears Work search with Escape in each view', async () => {
      for (const view of ['Workspace', 'Board', 'List']) {
        const viewButton = page.getByRole('button', {name: view, exact: true});
        await viewButton.click();
        const search = page.getByRole('searchbox', {name: view === 'Workspace' ? 'Search work' : 'Search tickets'});
        const results = view === 'Workspace' ? queue : page.getByRole('region', {name: 'Ticket list', exact: true});
        const savedTicket = results.getByText('Export account history', {exact: true});
        await expect(savedTicket).toBeVisible();
        await search.fill('no matching work');
        await expect(savedTicket).toHaveCount(0);
        await search.press('Escape');
        await expect(search).toHaveValue('');
        await expect(search).toBeFocused();
        await expect(savedTicket).toBeVisible();
        await expect(viewButton).toHaveAttribute('aria-pressed', 'true');
        await search.fill('no matching work');
        await page.getByRole('button', {name: 'Clear search', exact: true}).click();
        await expect(search).toHaveValue('');
        await expect(savedTicket).toBeVisible();
      }
      await page.getByRole('button', {name: 'Workspace', exact: true}).click();
      await expect(page.getByRole('button', {name: /Backlog/})).toHaveAttribute('aria-pressed', 'true');
      await expect(queue.getByText('INC-demo', {exact: true})).toHaveCount(0);
    });
    await page.getByRole('tab',{name:'Impact',exact:true}).click();
    await expect(detail).toContainText('Download persisted account history');
    await page.reload();
    await expect(detail).toContainText('Download persisted account history');
    await page.getByRole('button',{name:'Open ticket & agent controls',exact:true}).click();
    await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Export account history');
    await expect(page.getByRole('button',{name:'Start agent',exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    const tickets=join(root,'.forge/tickets');
    const saved=readdirSync(tickets).map(name=>JSON.parse(readFileSync(join(tickets,name),'utf8')));
    expect(saved.find(row=>row.title==='Export account history').acceptance).toEqual([{id:'AC1',description:'Download persisted account history'}]);
    await page.getByRole('button',{name:/All work/}).click();
    await queue.getByRole('button',{name:/INC-demo/}).click();
    await page.getByRole('tab',{name:'Activity',exact:true}).click();
    await expect(detail.getByRole('list',{name:'Incident timeline'})).toContainText('workflow interrupted');
    await page.getByRole('button',{name:'New ticket',exact:true}).click();
    await page.getByLabel('Title',{exact:true}).fill('Keep this unsaved draft');
    await queue.getByRole('button',{name:/INC-demo/}).click({position:{x:12,y:12}});
    await expect(page.getByRole('dialog',{name:'Discard unsaved edits?'})).toBeVisible();
    await page.getByRole('button',{name:'Keep editing',exact:true}).click();
    await expect(page.getByLabel('Title',{exact:true})).toHaveValue('Keep this unsaved draft');
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'Discard',exact:true}).click();
    await page.screenshot({path:info.outputPath('work-light.png'),fullPage:true});
    await page.getByRole('button',{name:'Dark mode',exact:true}).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.screenshot({path:info.outputPath('work-dark.png'),fullPage:true});
    await page.getByRole('button',{name:'Deployments',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Deployments',exact:true})).toBeVisible();
    await expect(queue).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Toggle Deployments subpages',exact:true})).toHaveCount(0);
    await page.goto(origin+'/?page=Maintenance&workItem=incident%3AINC-demo');
    await expect(page.getByRole('heading',{name:'Work',exact:true})).toBeVisible();
    await expect(detail).toContainText('INC-demo');
    await page.setViewportSize({width:375,height:812});
    await expect(page.getByRole('tab',{name:'Evidence',exact:true})).toBeVisible();
    await page.getByRole('tab',{name:'Evidence',exact:true}).click();
    await expect(detail).toContainText('No review evidence yet');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('work-mobile.png'),fullPage:true});
  } finally {
    await page.close();server.stdin.end();server.kill();
    await new Promise<void>(done=>{if(server.exitCode!==null)done();else server.once('exit',()=>done())});
    rmSync(root,{recursive:true,force:true});
  }
});
