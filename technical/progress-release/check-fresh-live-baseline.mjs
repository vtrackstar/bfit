// Check current production baseline immediately before authorized deployment.
// No writes or secrets. Recovery requires a known qualified normal inventory,
// but does not require a damaged normal UI to be functional.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const a=JSON.parse(readFileSync("protected-release-admission.json")),base="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
const hash=b=>createHash("sha256").update(b).digest("hex");
async function get(path){
 const u=new URL(path,base);assert.equal(u.origin,new URL(base).origin);assert(u.pathname.startsWith("/bfit/app/"));
 let r=await fetch(u,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});
 if([301,302,303,307,308].includes(r.status)){const n=new URL(r.headers.get("location")??"",u);assert.equal(n.origin,u.origin);assert(n.pathname.startsWith("/bfit/app/"));r=await fetch(n,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});}
 assert.equal(r.status,200,path);return Buffer.from(await r.arrayBuffer());
}
const p="app/package-inventory.json",raw=await get(p);assert.equal(hash(raw),a.expectedLiveSeal,"Live package changed or is not the qualified normal recovery source");
const inv=JSON.parse(raw),count=a.mode==="normal"?228:231;assert.equal(inv.entries.length,count);assert.equal(new Set(inv.entries.map(e=>e.path)).size,count);
if(a.mode==="normal")for(let i=0;i<count;i+=8)await Promise.all(inv.entries.slice(i,i+8).map(async e=>{assert(/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."));const b=await get(e.path);assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);}));
assert.equal(hash(await get(p)),a.expectedLiveSeal);
console.log("BFIT_FRESH_LIVE_BASELINE_PASS",{mode:a.mode,seal:a.expectedLiveSeal,assetsChecked:a.mode==="normal"?count:0});
