// Read-only inventory of approved source fragments vs the exact combined package.
// A missing/outdated illustration is a tracked release blocker, not permission
// to copy an entire website controller or mutate the sealed candidate.
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const plan=JSON.parse(readFileSync(new URL("./approved-visual-source-map.json",import.meta.url)));
const git=(...args)=>execFileSync("git",args,{cwd:"visual-source",encoding:"utf8"}).trim();
const sha=b=>createHash("sha256").update(b).digest("hex");
assert.equal(plan.schema,1);assert.equal(plan.releaseAdmission,false);assert.equal(git("rev-parse","HEAD"),plan.approvedCommit);
assert.equal(plan.sources.length,7);assert.equal(new Set(plan.sources.flatMap(s=>s.groups)).size,8);
const root="combined-mobile-candidate",dir=root+"/candidate",raw=readFileSync(dir+"/app/package-inventory.json"),review=JSON.parse(readFileSync(root+"/review.json"));
assert.equal(review.candidateSeal,sha(raw));assert.equal(review.releaseAdmission,false);
const inventory=JSON.parse(raw),map=new Map(inventory.entries.map(e=>[e.path,e]));
const read=p=>{const e=map.get(p);assert(e,p);const b=readFileSync(join(dir,p));assert.equal(e.bytes,b.length,p);assert.equal(e.sha256,sha(b),p);return b;};
const readingState=JSON.parse(read("offline/reading-cohort-manifest.json"));
const readManifest=readingState.manifest,existingSuccessor=readingState.successor;
assert.equal(readManifest.id,"app-reading-1");assert.equal(existingSuccessor.id,"app-reading-2");assert.equal(existingSuccessor.seq,2);
assert.equal(Object.keys(readManifest.packs).length,9);assert.deepEqual(readManifest.packs,existingSuccessor.packs);
for(const manifest of [readManifest,existingSuccessor]){
 for(const [p,e] of Object.entries(manifest.files)){
  const b=read("offline/releases/"+manifest.id+"/"+p);assert.equal(e.bytes,b.length);assert.equal(e.sha256,sha(b));
 }
}
// Preserve both installed reading versions. The new visual successor is staged
// from v2 separately and is not written over either existing offline pack.
const serialized=JSON.stringify([readManifest,existingSuccessor]);
assert(read("offline/advanced-worker.js").toString().includes("const manifests="+serialized+";"));
assert(read("offline/pilot-ui.js").toString().includes("const pilotDownloadManifests="+serialized+";"));
const readingParent="combined-mobile-candidate/reading-successor-parent";
const readingParentMeta=JSON.parse(readFileSync(readingParent+".json"));
assert.equal(readingParentMeta.sourceId,existingSuccessor.id);assert.equal(readingParentMeta.nextId,"app-reading-3");
function readTarget(p){
 const prefix="offline/releases/app-reading-3/";
 if(p.startsWith(prefix)){
  const rel=p.slice(prefix.length),e=existingSuccessor.files[rel];assert(e,p);
  const b=readFileSync(join(readingParent,rel));assert.equal(b.length,e.bytes,p);assert.equal(sha(b),e.sha256,p);return b;
 }
 return read(p);
}
function extract(s,{kind,name}){
 if(kind==="function")return s.split("\n").filter(l=>l.startsWith("function "+name+"("));
 const tags=kind==="figure"?[...s.matchAll(/<figure\b[^>]*>[\s\S]*?<\/figure>/g)]:[...s.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g)];
 const marker=kind==="figure"?'data-bfit-visual="'+name+'"':'aria-labelledby="'+name+'"';
 return tags.map(m=>m[0]).filter(t=>t.slice(0,t.indexOf(">")).includes(marker));
}
const observations=[],approvedBone=[];
for(const source of plan.sources){
 assert.equal(git("hash-object",source.path),source.blob,source.path);
 const approved=readFileSync(join("visual-source",source.path),"utf8");
 for(const selector of source.selectors){
  const a=extract(approved,selector);assert.equal(a.length,1,source.path+" "+selector.name);
  assert(a[0].includes('role="img"')||a[0].includes('role=\\"img\\"'),"approved figure semantics");
  if(selector.kind==="svg-label")approvedBone.push(a[0]);
  for(const target of source.targets){
   const exists=map.has(target)||target.startsWith("offline/releases/app-reading-3/");
   const b=exists?extract(readTarget(target).toString("utf8"),selector):[];
   assert(b.length<=1,"duplicate candidate figure "+target+" "+selector.name);
   const accepted=b[0]&&selector.acceptedExistingSha256===sha(Buffer.from(b[0]));
   const status=!exists?"route-not-packaged":b.length===0?"missing":b[0]===a[0]?"exact":accepted?"accepted-existing":"different";
   observations.push({target,selector:selector.name,approvedSha256:sha(a[0]),approvedBytes:Buffer.byteLength(a[0]),candidateSha256:b[0]?sha(b[0]):null,status,reading:target.startsWith("offline/"),trainingCohort:review.cohort.entries.some(e=>e.path===target)});
  }
 }
}
assert.equal(approvedBone.length,2);assert.equal(approvedBone[0],approvedBone[1]);
for(const r of observations.filter(r=>r.reading)){assert(r.target.startsWith("offline/releases/app-reading-3/"));assert(!r.trainingCohort);assert(existingSuccessor.files[r.target.split("/app-reading-3/")[1]]);}
const counts=Object.fromEntries(["exact","accepted-existing","different","missing","route-not-packaged"].map(s=>[s,observations.filter(o=>o.status===s).length]));
console.log(JSON.stringify({audit:"approved-visual-transfer-inventory",approvedCommit:plan.approvedCommit,candidateSeal:review.candidateSeal,groups:7,additionalConceptualBone:true,counts,observations,releaseAdmission:false,visualTransferQualified:false}));
// Inventory only, never marks visual transfer complete. Do not change output files.
assert.equal(sha(readFileSync(dir+"/app/package-inventory.json")),review.candidateSeal);
