import { build } from 'esbuild';
await build({entryPoints:['backend/server.ts'], outfile:'dist-server/server.mjs', bundle:true, platform:'node', format:'esm', target:'node22'});
