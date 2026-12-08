// Pass 3: sealed-package dependency inventory, no service worker or cache writes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {join,posix} from "node:path";
import {createHash} from "node:crypto";
const root=process.argv[2]||"consolidated-app-audit";
const raw=readFileSync(join(root,"app/package-inventory.json"));
const manifest=JSON.parse(raw),sha=b=>createHash("sha256").update(b).digest("hex");
assert.equal(manifest.releaseAdmission,false);
const files=new Map(manifest.entries.map(e=>[e.path,e]));
assert.equal(files.size,manifest.entries.length);
const source=new Map();
for(const [p,e] of files){const b=readFileSync(join(root,p));assert.equal(b.length,e.bytes,p);assert.equal(sha(b),e.sha256,p);if(/\.(?:html|m?js|css)$/i.test(p))source.set(p,b.toString());}
const routes={
 shell:["app/index.html","app/empty-records.json","app/reading-manifest.json"],
 pushup:["milestones/first-push-up/index.html"],
 pullup:["milestones/first-pull-up/index.html"],
 pistol:["milestones/first-pistol-squat/index.html"],
 first5k:["milestones/first-5k/index.html"],
 glutes:["guides/build-your-glutes/index.html"],
 mobility:["guides/build-your-mobility/index.html"],
 conditioning:["guides/build-your-conditioning/index.html"],
 keepMoving:["guides/50-plus/index.html","guides/50-plus/activities/index.html","guides/50-plus/plan/index.html","guides/50-plus/progress/index.html"],
 weekend:["guides/weekend-warrior/index.html"],
 records:["app/safety-center.html","app/migration.html"]
};
const edges=new Map(),missing=[],external=[],dynamic=[];
const base="https://bfit-app.invalid/bfit/app-rehearsal/";
function add(p,ref,kind){
 if(!ref||/^(?:data:|blob:|#)/.test(ref))return;
 if(kind==="module"&&!ref.startsWith(".")&&!ref.startsWith("/")&&!ref.startsWith("https:")){dynamic.push({path:p,kind,ref});return;}
 let u;try{u=new URL(ref,base+p);}catch{missing.push({path:p,ref,kind});return;}
 if(!u.href.startsWith(base)){external.push({path:p,ref,kind});return;}
 const q=u.pathname.slice(new URL(base).pathname.length);
 if(!files.has(q)){missing.push({path:p,ref,kind,resolved:q});return;}
 edges.get(p).add(q);
}
for(const [p,s] of source){
 if(p.startsWith("offline/"))continue; // preserve separate existing reading cohort
 edges.set(p,new Set());
 if(p.endsWith(".html")){
  for(const m of s.matchAll(/<(script|link)\b[^>]*>/gi)){
   const tag=m[0],script=m[1].toLowerCase()==="script";
   if(!script&&!/\brel\s*=\s*["']stylesheet["']/i.test(tag))continue;
   const ref=tag.match(script?/\bsrc\s*=\s*["']([^"']+)["']/i:/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
   if(ref)add(p,ref,"html-runtime");
  }
  for(const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(/\bsrc\s*=/.test(m[1])||!m[2].trim())continue;
   const body=m[2];dynamic.push({path:p,kind:"inline-script-review"});
   for(const q of body.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g))add(p,q[1],"module");
   for(const q of body.matchAll(/\bfetch\s*\(\s*["']([^"']+)["']/g))dynamic.push({path:p,kind:"fetch-document-base-review",ref:q[1]});
  }
 }
 if(/\.m?js$/.test(p)){
  for(const m of s.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']/g))add(p,m[1],"module");
  // Literal fetches are candidates; their base may be the current document
  // rather than module URL. Record rather than falsely resolve them.
  for(const m of s.matchAll(/\bfetch\s*\(\s*["']([^"']+)["']/g))dynamic.push({path:p,kind:"fetch-document-base-review",ref:m[1]});
  if(/\b(?:fetch|import|new Worker|importScripts)\s*\(/.test(s))dynamic.push({path:p,kind:"runtime-request-trace-required"});
 }
 if(p.endsWith(".css"))for(const m of s.matchAll(/url\(\s*["']?([^)"'\s]+)["']?\s*\)/g))add(p,m[1],"css-url");
}
// Explicit source-pinned entry seeds and reviewed document-relative fetches.
for(const [path,refs] of Object.entries({"app/shell.mjs":["app/empty-records.json","app/reading-manifest.json"]})){
 assert(edges.has(path),path);for(const target of refs){assert(files.has(target),target);edges.get(path).add(target);}
}
const groups=[];
for(const [id,roots] of Object.entries(routes)){
 for(const p of roots)assert(files.has(p),id+" missing entry "+p);
 const seen=new Set(),pending=[...roots];
 while(pending.length){const p=pending.pop();if(seen.has(p))continue;seen.add(p);for(const q of edges.get(p)||[])pending.push(q);}
 groups.push({id,roots,files:[...seen].sort(),bytes:[...seen].reduce((n,p)=>n+files.get(p).bytes,0),staticMissing:missing.filter(x=>seen.has(x.path)),runtimeReview:dynamic.filter(x=>seen.has(x.path)),externalRuntime:external.filter(x=>seen.has(x.path))});
}
const unique=new Set(groups.flatMap(x=>x.files));
const result={scope:"static dependency candidates; runtime traces, update and device tests required",inventorySha256:sha(raw),groups,uniqueFiles:unique.size,uniqueBytes:[...unique].reduce((n,p)=>n+files.get(p).bytes,0),missing,external,dynamic,offlineTrainingQualified:false,cacheWrites:false,releaseAdmission:false};
writeFileSync("offline-training-dependency-audit.json",JSON.stringify(result,null,2));
console.log(JSON.stringify({scope:result.scope,groups:groups.map(g=>({id:g.id,files:g.files.length,bytes:g.bytes,staticMissing:g.staticMissing.length,runtimeReview:g.runtimeReview.length,external:g.externalRuntime.length})),uniqueFiles:result.uniqueFiles,uniqueBytes:result.uniqueBytes,releaseAdmission:false}));
