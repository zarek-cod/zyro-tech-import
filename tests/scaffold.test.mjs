import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
const root = new URL('../',import.meta.url);
test('workspaces and brand exist',async()=>{const p=JSON.parse(await readFile(new URL('package.json',root),'utf8'));assert.equal(p.private,true);for(const f of ['apps/storefront/package.json','apps/admin/package.json','apps/api/package.json','assets/brand/logo-original.webp','assets/brand/logo.webp','packages/config/src/theme.css','AGENTS.md'])await access(new URL(f,root));});
test('no remote worker endpoint enabled in scaffold',async()=>{const p=JSON.parse(await readFile(new URL('apps/api/wrangler.jsonc',root),'utf8'));assert.equal(p.workers_dev,false);});
