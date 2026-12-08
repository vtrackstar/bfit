// Static/dynamic legacy bookmark inventory. No synthetic equivalence or activation.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const inv=JSON.parse(readFileSync("supported-route-bridge-inventory.json","utf8"));
const source="main-source";
const read=path=>readFileSync(source+"/"+path,"utf8");
const sha=s=>createHash("sha256").update(s).digest("hex");
const text=s=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,"");
const ids=s=>new Set([...text(s).matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m=>m[2]));
const routes=inv.routes.filter(r=>r.kind==="training-entry");assert.equal(routes.length,12);
const dynamic={
 "milestones/first-push-up/index.html":["start","setup","workout","progress","completionDraft"],
 "milestones/first-pull-up/index.html":["start","setup","check","workout","progress","milestone","complete"]
};
const split={"start":"activities","priorities":"activities","explore":"activities","strength":"plan","first-workout":"plan","build":"plan","four-weeks":"progress","review":"progress"};
const root=read("guides/50-plus/index.html");
assert(root.includes("id==='start'||id==='priorities'||id==='explore'?'activities/'"));
assert(root.includes("id==='strength'||id==='first-workout'||id==='build'?'plan/'"));
assert(root.includes("id==='four-weeks'||id==='review'?'progress/'"));
const results=routes.map(r=>{
 const s=read(r.path);assert.equal(sha(s),r.sourceSha256);
 const anchors=ids(s),links=[...new Set([...text(s).matchAll(/href\s*=\s*["']#([^"']+)["']/gi)].map(m=>m[1]))].sort();
 const d=dynamic[r.path]||[];
 if(d.length)assert(s.includes(JSON.stringify(d).replaceAll('"',"'")),r.path+" dynamic router changed");
 const historical=r.path==="guides/50-plus/index.html"?Object.entries(split).map(([fragment,section])=>{
  const dest="guides/50-plus/"+section+"/index.html";assert(routes.some(q=>q.path===dest));
  return {fragment,destination:dest+"#"+fragment,staticTargetPresent:ids(read(dest)).has(fragment),disposition:"historic route only; review meaning before redirect"};
 }):[];
 const all=[...new Set([...anchors,...links,...d,...historical.map(h=>h.fragment)])].sort();
 return {path:r.path,sourceSha256:r.sourceSha256,staticIds:[...anchors].sort(),authoredHashLinks:links,dynamicRouteNames:d,historicalSplitRoutes:historical,fragments:all.map(fragment=>({fragment,staticTarget:anchors.has(fragment),authoredLink:links.includes(fragment),dynamicRouter:d.includes(fragment),disposition:"retain bookmark; no claim of restored session or equivalent content"})),semanticEquivalenceProven:false};
});
assert.equal(results.flatMap(r=>r.dynamicRouteNames).length,12);
assert.equal(results.flatMap(r=>r.historicalSplitRoutes).length,8);
const total=results.reduce((n,r)=>n+r.fragments.length,0);
writeFileSync("training-bookmark-review.json",JSON.stringify({source:inv.source,routes:results,scope:"static candidates and two explicitly reviewed dynamic routers; other runtime fragments may exist",semanticEquivalenceProven:false,trainingAuthorized:false,deploy:false},null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({trainingRoutes:results.length,fragmentCandidates:total,knownDynamicRouteNames:12,historicSplitRoutes:8,semanticEquivalenceProven:false,deploy:false}));
