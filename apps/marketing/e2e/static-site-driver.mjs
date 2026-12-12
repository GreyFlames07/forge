// Strict static hosting acceptance; no SPA rewrites, API routes or mocked browser responses.
import express from 'express';
import { chromium, expect } from '@playwright/test';
import { readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
const [directory,base,artifacts]=process.argv.slice(2);
const root=resolve(directory);
mkdirSync(artifacts,{recursive:true});
const routes=['/',...readdirSync(root,{withFileTypes:true}).filter(item=>item.isDirectory()&&existsSync(join(root,item.name,'index.html'))).map(item=>`/${item.name}/`)];
const app=express();
app.use(base,express.static(root));
app.use((_req,res)=>res.status(404).sendFile(join(root,'404.html')));
const server=await new Promise(resolve=>{const listener=app.listen(0,'127.0.0.1',()=>resolve(listener));});
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch();
const errors=[],requests=[],readbacks=[];
const page=await browser.newPage();
page.on('pageerror',error=>errors.push(String(error)));
page.on('request',request=>{if(['script','stylesheet','fetch','document'].includes(request.resourceType())) requests.push(request.url());});
try {
 for(const [layout,width,height] of [['desktop',1440,1000],['phone',390,844]]) {
  await page.setViewportSize({width,height});
  for(const route of routes) {
   const url=origin+base+route.slice(1);
   const response=await page.goto(url);
   expect(response.status(),url).toBe(200);
   await expect(page.getByRole('heading',{level:1})).toBeVisible();
   await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   expect((await page.reload()).status(),url).toBe(200);
   await expect(page.getByRole('heading',{level:1})).toBeVisible();
   readbacks.push({layout,route,status:response.status(),refresh:200});
  }
  await page.goto(origin+base+'get-started/');
  await expect(page.getByText('The customer installer has not been published on this website yet.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Copy Installation Steps',exact:true})).toBeDisabled();
  await page.screenshot({path:join(artifacts,`installation-${layout}.png`),fullPage:true});
 }
 // Exercise actual in-app links as well as direct static loads.
 await page.goto(origin+base);
 await page.getByRole('link',{name:'Explore Forge',exact:true}).click();
 await expect(page).toHaveURL(new RegExp(base+'product$'));
 expect((await page.reload()).status()).toBe(200);
 for(const route of ['pricing','sign-in','sign-up','account','workspaces','cli/authorize','auth/callback']) {
  const response=await page.goto(origin+base+route+'/');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('heading',{level:1})).toHaveText('Page not found.');
 }
 expect(errors).toEqual([]);
 expect(requests.every(url=>new URL(url).pathname.startsWith(base))).toBe(true);
 expect(requests.some(url=>/\/api\//.test(url))).toBe(false);
 writeFileSync(join(artifacts,'readback.json'),JSON.stringify({base,routes:readbacks,removed_pages:404,page_errors:errors,api_requests:0},null,2));
 console.log(`Static ${base}: ${routes.length} routes at two widths, direct loads, refreshes and removed-page 404s passed.`);
} catch(error) {
 await page.screenshot({path:join(artifacts,'failure.png'),fullPage:true});
 writeFileSync(join(artifacts,'failure.json'),JSON.stringify({error:String(error),page_errors:errors,requests},null,2));
 throw error;
} finally {
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
