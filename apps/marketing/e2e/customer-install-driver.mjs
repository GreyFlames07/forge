// Real browser acceptance driver; invoked by the native install journey, no routed responses.
import { chromium, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [mode,url,artifacts]=process.argv.slice(2);
const browser=await chromium.launch();
try {
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();
 await page.goto(url);
 if(mode==='website') {
  const missing=await context.request.get(new URL('unavailable-installation/',url).href);
  expect(missing.status()).toBe(404);
  const copy=page.getByRole('button',{name:'Copy Installation Steps',exact:true});
  await expect(copy).toBeEnabled();
  await copy.click();
  const command=await page.evaluate(()=>navigator.clipboard.readText());
  expect(command).toContain('bash -o pipefail');
  expect(command).toContain('/install.sh');
  expect(command.split('\n')).toHaveLength(1);
  expect(command).not.toContain('python');
  expect(command).not.toContain('.whl');
  await expect(page.getByText('forge upgrade',{exact:true})).toBeVisible();
  await expect(page.getByText('forge uninstall',{exact:true})).toBeVisible();
  writeFileSync(join(artifacts,'copied-install-command.txt'),command);
  for(const [name,width,height] of [['desktop',1440,1000],['phone',390,844]]) {
   await page.setViewportSize({width,height});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await page.screenshot({path:join(artifacts,`installation-${name}.png`),fullPage:true});
  }
 } else {
  await expect(page.getByRole('heading',{name:'Architecture',level:1,exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'System context',exact:true})).toBeVisible();
  const model=await context.request.get(new URL('/forge-model.json',url).href);
  expect(model.status()).toBe(200);
  expect((await model.json()).findings.filter(finding=>finding.severity==='error')).toEqual([]);
  expect((await context.request.post(new URL('/api/forge/work',url).href,{data:'{}'})).status()).toBe(405);
  expect((await context.request.get(new URL('/forge-model.json',url).href,{headers:{Host:'foreign.invalid'}})).status()).toBe(403);
  await expect(page.getByRole('button',{name:'Deployments',exact:true})).toHaveCount(0);
  await page.screenshot({path:join(artifacts,'installed-dashboard.png'),fullPage:true});
 }
 await context.close();
} finally {await browser.close();}
