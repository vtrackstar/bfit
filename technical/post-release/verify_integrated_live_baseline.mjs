// Read-only baseline check. Provider metadata is supplied by protected workflow.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {PINS} from "./integrated-release-evidence.mjs";
const mode=process.env.BFIT_MODE;
assert(["normal","recovery"].includes(mode));
const expected=mode==="normal"?PINS.baseline.seal:PINS.normal.seal;
const count=mode==="normal"?231:236;
const root="https://bfit-app.trainwithbfit.workers.dev/bfit/app/";
const hash=b=>createHash("sha256").update(b).digest("hex");
async function get(path){
 assert(typeof path==="string"&&/^[A-Za-z0-9_./-]+$/.test(path)&&!path.startsWith("/")&&!path.split("/").some(v=>v===".."||v==="."));
 const url=new URL(path,root);
 let r=await fetch(url,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});
 if([301,302,303,307,308].includes(r.status)){
  const to=new URL(r.headers.get("location")??"",url);
  assert(to.href.startsWith(root));r=await fetch(to,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(20000)});
 }
 assert.equal(r.status,200,path);return Buffer.from(await r.arrayBuffer());
}
const manifestPath="app/package-inventory.json",raw=await get(manifestPath);
assert.equal(hash(raw),expected,"Unexpected live package");
const inv=JSON.parse(raw);
assert.equal(inv.entries.length,count);assert.equal(new Set(inv.entries.map(v=>v.path)).size,count);
// Recovery may be necessary when a normal UI asset is broken. Require the
// exact known normal manifest, but full asset health only before normal release.
if(mode==="normal")for(let i=0;i<count;i+=8)await Promise.all(inv.entries.slice(i,i+8).map(async e=>{
 const b=await get(e.path);assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);
}));
assert.equal(hash(await get(manifestPath)),expected);
const result={mode,liveSeal:expected,assetsChecked:mode==="normal"?count:0,inventoryVerified:true,deploy:false};
writeFileSync("integrated-live-baseline.json",JSON.stringify(result,null,2)+"\n");
console.log("BFIT_INTEGRATED_LIVE_BASELINE_PASS",JSON.stringify(result));
