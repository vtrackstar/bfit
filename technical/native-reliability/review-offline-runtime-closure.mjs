// Reconcile static candidates with observed runtime requests; no cache writes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const raw=readFileSync("consolidated-app-audit/app/package-inventory.json"),sha=createHash("sha256").update(raw).digest("hex"),manifest=JSON.parse(raw);
const stat=JSON.parse(readFileSync("offline-training-dependency-audit.json")),trace=JSON.parse(readFileSync("offline-training-runtime-trace.json"));
assert.equal(stat.inventorySha256,sha);assert.equal(trace.inventorySha256,sha);
assert.equal(manifest.releaseAdmission,false);assert.equal(stat.releaseAdmission,false);assert.equal(trace.releaseAdmission,false);
const paths=new Map(manifest.entries.map(x=>[x.path,x]));
const staticPaths=new Set(stat.groups.flatMap(g=>g.files)),observed=new Set(),notAdmitted=[],queries=[];
for(const e of trace.traces){
 for(const q of e.requests){if(!q.admitted||!paths.has(q.path)){notAdmitted.push({engine:e.engine,...q});continue;}observed.add(q.path);if(q.query)queries.push({engine:e.engine,...q});}
}
const eligible=p=>!p.startsWith("offline/")&&!/(^|\/)(private|paid|technical|secrets|credentials)(\/|$)/i.test(p)&&!/^app\/(?:personalized|coaching|video-review)\./.test(p);
const union=[...new Set([...staticPaths,...observed])].sort();
const excluded=union.filter(p=>!eligible(p)),candidate=union.filter(eligible).map(p=>paths.get(p));
const runtimeOnly=[...observed].filter(p=>!staticPaths.has(p)).sort(),staticOnly=[...staticPaths].filter(p=>!observed.has(p)).sort();
const out={scope:"review candidate; online navigation coverage only",inventorySha256:sha,engines:trace.traces.map(e=>e.engine),staticFiles:staticPaths.size,observedFiles:observed.size,runtimeOnly,staticOnly,excluded,notAdmitted,queries,external:trace.traces.flatMap(e=>e.external.map(url=>({engine:e.engine,url}))),candidateFiles:candidate,uniqueBytes:candidate.reduce((n,e)=>n+e.bytes,0),workoutTraceComplete:false,cacheWrites:false,offlineTrainingQualified:false,releaseAdmission:false};
writeFileSync("offline-training-closure-review.json",JSON.stringify(out,null,2));
console.log(JSON.stringify({scope:out.scope,engines:out.engines,staticFiles:out.staticFiles,observedFiles:out.observedFiles,runtimeOnly,staticOnly,excluded,notAdmitted,queries:queries.length,files:candidate.length,bytes:out.uniqueBytes,releaseAdmission:false}));
