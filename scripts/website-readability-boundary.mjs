// Website-only first-impression regression: compare exact candidate to a caller-supplied base.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const base=process.argv[2];
assert.ok(base && /^[0-9a-f]{40}$/.test(base),'Supply the reviewed base commit SHA');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
const pages=['index.html','start/index.html','services/index.html'];
const allow=[...pages,'docs/audit/WEBSITE-MOBILE-READABILITY-2026-12-11.md','scripts/website-readability-boundary.mjs','scripts/sync-program-catalog.mjs','.github/workflows/website-readability-boundary.yml'].sort();
assert.deepEqual(git('diff','--name-only',base,'HEAD').trim().split('\n').sort(),allow,'Unexpected changed path; stop and review app isolation');
const tags=x=>[...x.matchAll(/<[^>]+>/g)].map(m=>m[0]).filter(t=>!/^<\/?strong>$/.test(t));
const blocks=x=>[...x.matchAll(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m=>m[0]);
const app=x=>[...x.matchAll(/<a\b[^>]*data-app-guide[^>]*>[\s\S]*?<\/a>|<article\b[^>]*data-bfit-app-path[^>]*>[\s\S]*?<\/article>/g)].map(m=>m[0]);
const words=x=>x.replace(/<!--[\s\S]*?-->|<(script|style|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').trim().split(/\s+/).length;
let before=0,after=0;
for(const p of pages){
 const old=git('show',base+':'+p),now=fs.readFileSync(p,'utf8');
 assert.deepEqual(tags(now),tags(old),p+' structure, links and IDs');
 assert.deepEqual(blocks(now),blocks(old),p+' scripts/styles');
 assert.deepEqual(app(now),app(old),p+' generated app entry');
 const a=words(old),b=words(now);
 assert.ok(b<a,p+' not shorter');before+=a;after+=b;
 console.log(p+': '+a+' -> '+b+' static words');
}
assert.ok(after<=before*.8,'Initial batch should reduce static words by at least 20%');

const generator='scripts/sync-program-catalog.mjs';
const previous=git('show',base+':'+generator),current=fs.readFileSync(generator,'utf8');
// Only the public Hub/Services copy may differ. The storefront preview and paid details renderer are unchanged.
const mask=x=>x.replace(/(<p(?: class="program-preview")?>)([^<]*)(<\/p>)/g,(_,open,body,close)=>open+'[COPY]'+close);
assert.equal(mask(current),mask(previous),'Unexpected generator changes');
const preview='docs/paid-catalog-preview/index.html';
assert.equal(fs.readFileSync(preview,'utf8'),git('show',base+':'+preview),'Paid preview changed');
execFileSync(process.execPath,[generator,'--check'],{stdio:'inherit'});

console.log('PASS exact website-only scope; app fingerprint inputs unchanged; static structure and app entry preserved');
