// Exact byte accounting only; no inferred battery, RAM or production costs.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const hash=b=>createHash("sha256").update(b).digest("hex");
for(const root of process.argv.slice(2)){
 const dir=root+"/candidate",raw=readFileSync(dir+"/app/package-inventory.json"),review=JSON.parse(readFileSync(root+"/review.json"));assert.equal(hash(raw),review.candidateSeal);
 const entries=JSON.parse(raw).entries,groups={},seen=new Map();
 for(const e of entries){
  const b=readFileSync(dir+"/"+e.path);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);
  const group=e.path.startsWith("offline/releases/")?e.path.split("/").slice(0,3).join("/"):e.path.startsWith("offline/")?"offline-shell":e.path.startsWith("runtime/")?"native-runtime":e.path.startsWith("milestones/")?"milestones":e.path.startsWith("guides/")?"guides":"app-and-shared";
  const g=groups[group]??={files:0,bytes:0};g.files++;g.bytes+=e.bytes;
  if(!seen.has(e.sha256))seen.set(e.sha256,{bytes:e.bytes,paths:[]});seen.get(e.sha256).paths.push(e.path);
 }
 const duplicateBytes=[...seen.values()].reduce((s,e)=>s+(e.paths.length-1)*e.bytes,0);
 const largest=[...entries].sort((a,b)=>b.bytes-a.bytes).slice(0,12).map(({path,bytes})=>({path,bytes}));
 console.log(JSON.stringify({audit:"sealed-resource-byte-profile",root,seal:review.candidateSeal,files:entries.length,packageBytes:entries.reduce((s,e)=>s+e.bytes,0),trainingCohortBytes:review.cohort.bytes,trainingCohortFiles:review.cohort.entries.length,groups,identicalContentDuplicateBytes:duplicateBytes,largest,scope:"uncompressed exact file bytes; actual storage overhead and battery not measured",releaseAdmission:false}));
}
