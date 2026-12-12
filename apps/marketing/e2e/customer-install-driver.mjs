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
  await expect(page.getByRole('heading',{name:'Overview',level:1,exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Evidence freshness',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'GitHub connection',exact:true})).toBeVisible();
  await page.screenshot({path:join(artifacts,'installed-dashboard.png'),fullPage:true});
 }
 await context.close();
} finally {await browser.close();}
