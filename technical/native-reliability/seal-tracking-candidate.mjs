// Reproducible private candidate inventory. No deploy, no new offline training authority.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
const source="tracking-read-candidate",parent="tracking-live-source",out="tracking-sealed-candidate",manifest="app/package-inventory.json",sha=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(join(parent,manifest)),prior=JSON.parse(raw);assert.equal(sha(raw),"d0ebf13cae7892b9c36b1aa4d89aede58d11222da7850fcbc2b411ad68b6ec6e");assert(!existsSync(out));cpSync(source,out,{recursive:true,errorOnExist:true});
const walk=(dir)=>readdirSync(join(out,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);
const paths=walk("").filter(p=>p!==manifest).sort(),added=paths.filter(p=>!prior.entries.some(e=>e.path===p));
assert.deepEqual(added,["app/training-dashboard.mjs","app/training-display-copy.mjs","app/training-focus-store.mjs","app/training-focus.mjs","app/training-history-detail.mjs","app/training-read-model.mjs"].sort());assert.equal(paths.length,95);
const entries=paths.map(path=>{const b=readFileSync(join(out,path));return {path,bytes:b.length,sha256:sha(b)};});
const changed=[];for(const e of prior.entries){const n=entries.find(x=>x.path===e.path);assert(n);if(n.sha256!==e.sha256)changed.push(e.path);else assert.deepEqual(e,n);}
assert.deepEqual(changed.sort(),["app/index.html","app/shell.mjs","runtime/common-transaction.fixture.mjs"].sort());
for(const p of ["install-worker.js","install/register.mjs","install/manifest.webmanifest"])assert.equal(sha(readFileSync(join(out,p))),sha(readFileSync(join(parent,p))),"installation boundary unchanged");
const worker=readFileSync(join(out,"install-worker.js"),"utf8");assert(!/caches\.|indexedDB|skipWaiting|clients\.claim/.test(worker));assert(worker.includes("Connect to continue")&&worker.includes("fetch(r).catch"));
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};const inventory=JSON.stringify({...prior,scope:"private unified tracking release candidate, not deployment admission",releaseAdmission:false,stats,entries},null,2);
writeFileSync(join(out,manifest),inventory);
console.log(JSON.stringify({audit:"sealed-tracking-candidate",parent:sha(raw),seal:sha(Buffer.from(inventory)),stats,changed,added,offlineTrainingAuthorized:false,deploy:false}));
