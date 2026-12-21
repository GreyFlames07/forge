// @vitest-environment node
import express from "express";
import request from "supertest";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { distributionRoutes } from "./distribution";
const folders: string[]=[];
afterEach(()=>{for(const folder of folders.splice(0)) rmSync(folder,{recursive:true,force:true});});
it("does not advertise an unpublished installer",async()=>{
 const app=express().use(distributionRoutes({origin:"https://example.test"}));
 expect((await request(app).get('/api/distribution')).body.available).toBe(false);
 expect((await request(app).get('/install.sh')).status).toBe(503);
});
it("serves only declared releases and renders the configured source without trusting Host",async()=>{
 const root=mkdtempSync(join(tmpdir(),'forge-distribution-'));folders.push(root);
 const filename='forge-0.1.0-darwin-arm64.tar.gz';
 writeFileSync(join(root,filename),'API route fixture, not an executable runtime');
 writeFileSync(join(root,'darwin-arm64.txt'),`0.1.0\n${filename}\n${'a'.repeat(64)}\n`);
 writeFileSync(join(root,'.env'),'do not serve');
 const app=express().use(distributionRoutes({origin:'https://example.test',releaseDirectory:root}));
 expect((await request(app).get('/api/distribution')).body).toMatchObject({available:true,platforms:['darwin-arm64']});
 const installer=await request(app).get('/install.sh').set('Host','attacker.invalid');
 expect(installer.text).toContain("source_url='https://example.test/downloads'");
 expect(installer.text).not.toContain('@FORGE_RELEASE_SOURCE@');
 expect((await request(app).get('/downloads/darwin-arm64.txt')).text).toContain(filename);
 expect((await request(app).get('/downloads/.env')).status).toBe(404);
 expect((await request(app).get('/downloads/linux-arm64.txt')).status).toBe(404);
});
// @forge:test_case
// id: customer_distribution_routes
// name: Customer distribution routes
// description: Serve configured filesystem metadata through the real Express router, reject
//   undeclared assets and expose unavailability instead of advertising an unpublished installer.
// component: component:commercial_http_api
// verifies:
// - criterion: criterion:customer_install_lifecycle
//   description: The website supplies an origin-bound bootstrap only for published platform bundles.
// @forge:end
