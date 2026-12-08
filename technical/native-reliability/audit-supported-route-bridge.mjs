// Exact supported-route bridge preflight; no source edits, redirects or training admission.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {milestoneRoutes,educationRoutes,legacyAliases} from "./local-app-route-contract.mjs";
import {readingEntries} from "./assembled-reading-builder.mjs";
import {sourcePins} from "./local-app-build-contract.mjs";
const root="main-source",pin=sourcePins["main-source"];
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",maxBuffer:32*1024*1024});
const sha=b=>createHash("sha256").update(b).digest("hex");
const interactive=[
 ["guides/build-your-glutes/index.html","build-glutes"],
 ["guides/build-your-mobility/index.html","build-mobility"],
 ["guides/build-your-conditioning/index.html","build-conditioning"],
 ["guides/50-plus/index.html","keep-moving"],
 ["guides/50-plus/activities/index.html","keep-moving"],
 ["guides/50-plus/plan/index.html","keep-moving"],
 ["guides/50-plus/progress/index.html","keep-moving"],
 ["guides/weekend-warrior/index.html","weekend-warrior"]
];
const manualDependencies=["shared/safety-ledger.js","shared/manual-safety.js","shared/free-guide-education.js"];
const read=p=>readFileSync(root+"/"+p);
const scripts=html=>[...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>m[1]);
export function classifyRoutes(){
 const entries=[
  ...milestoneRoutes().map(([id])=>["milestones/"+id+"/index.html",id,"training-entry"]),
  ...interactive.map(([path,id])=>[path,id,"training-entry"]),
  ...educationRoutes().map(path=>[path,readingEntries.find(row=>row[1]===path)[4],"education-safety"])
 ];
 const seen=new Set(),aliases=new Set();
 const rows=entries.map(([path,id,kind])=>{
  assert(!seen.has(path),"Duplicate route: "+path);seen.add(path);
  const routeAliases=legacyAliases(path);for(const a of routeAliases){assert(!aliases.has(a));aliases.add(a);}
  return {path,id,kind,aliases:routeAliases,sourceSha256:sha(read(path)),sourceBlob:git("hash-object",path).trim(),
   scripts:scripts(read(path).toString("utf8")),
   policy:kind==="education-safety"?"preserve education; review independent safety writes":"preserve instructions and anchors; review workout, progress and safety writes",
   preserveOriginal:true,legacyExportRequired:true,automaticRedirect:false,trainingAuthorized:false};
 });
 assert.equal(rows.length,19);assert.equal(aliases.size,31);
 assert.equal(rows.filter(r=>r.kind==="training-entry").length,12);
 assert.equal(rows.filter(r=>r.kind==="education-safety").length,7);
 assert.equal(new Set(rows.filter(r=>r.kind==="training-entry").map(r=>r.id)).size,9);
 return rows;
}
export function buildBridgeInventory(){
 assert.equal(git("rev-parse","HEAD").trim(),pin,"Source changed");
 const routes=classifyRoutes(),paths=new Set(routes.map(r=>r.path));
 const tracked=git("ls-files","-z").split("\0").filter(p=>/\.(?:html?|m?js|cjs)$/i.test(p)&&!p.startsWith(".github/")&&!p.startsWith("technical/")&&!p.startsWith("scripts/")&&!p.startsWith("docs/"));
 const candidates=[];
 for(const path of tracked){
  const b=read(path),s=b.toString("utf8");
  const safety=/BFitSafetyLedger|BFitManualSafety|(?:safety-ledger|manual-safety|free-guide-education)\.js/.test(s);
  const localMutation=/\b(?:localStorage|sessionStorage)\b/.test(s)&&/\b(?:setItem|removeItem|clear)\s*\(/.test(s);
  const worker=/serviceWorker|importScripts|skipWaiting|clients\.claim/.test(s);
  const database=/\bindexedDB\b/.test(s);
  if(!safety&&!localMutation&&!worker&&!database)continue;
  candidates.push({path,sha256:sha(b),safety,localMutation,worker,database,disposition:paths.has(path)?"supported-route-review":"dependency-or-additional-writer-review"});
 }
 const dependencies=manualDependencies.map(path=>({path,sha256:sha(read(path)),scripts:[]}));
 for(const d of dependencies)assert(candidates.some(c=>c.path===d.path),"Missing shared dependency: "+d.path);
 const additional=candidates.filter(c=>!paths.has(c.path));
 // Do not infer that a pattern match is a writer, or that an unmatched file is safe.
 return {source:pin,routes,dependencies,additional,referenceOnly:readingEntries.filter(r=>r[3]==="reference-only").map(r=>r[1]),
  sourceChanges:0,legacyWriterExclusionProven:false,restoreAuthorized:false,trainingAuthorized:false,deploy:false};
}
const inventory=buildBridgeInventory();
writeFileSync(process.argv[2]||"supported-route-bridge-inventory.json",JSON.stringify(inventory,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({routes:inventory.routes.length,aliases:inventory.routes.flatMap(r=>r.aliases).length,trainingRoutes:12,educationRoutes:7,additionalReview:inventory.additional.length,referenceOnly:inventory.referenceOnly.length,sourceChanges:0,deploy:false}));
