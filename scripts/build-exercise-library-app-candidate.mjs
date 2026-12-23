// Ephemeral private review candidate; no release admission or provider writes.
// Reuse the existing mobile cohort builder and current verified live app bytes.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
assert.equal(process.env.CI,"true");
assert(process.env.RUNNER_TEMP);
const parent=join(process.env.RUNNER_TEMP,"bfit-library-verified-parent"),dest=join(process.env.RUNNER_TEMP,"bfit-library-private-candidate");
assert(!existsSync(dest));
const inv="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const raw=read(join(parent,inv)),parentSeal=hash(raw),old=JSON.parse(raw);
assert.equal(parentSeal,"192848349d68f7e70696ddbb384af80ad32b1e6775da74418e9be24ffe399cca");
assert.equal(old.entries.length,236);
assert.equal(old.releaseAdmission,false);
const files=new Map(old.entries.map(e=>{const b=read(join(parent,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);return [e.path,b];}));
assert.equal(files.size,236);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];
assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
const previous=JSON.parse(first.slice("const COHORT=".length,-1));
assert.equal(previous.id,"33f85a2b2fdb3c84a327eb6a25f5e3736d65ee2a05fb10cddc16c38e2518b9b0");
assert.equal(previous.entries.length,181);
assert.equal(hash(JSON.stringify(previous.entries)),previous.id);
for(const e of previous.entries){const b=files.get(e.path);assert(b);assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256);}
const library=["index.html","catalog.json","app.js","catalog-feed.js","feed-config.js","glossary.js"].map(n=>"exercise-library/"+n);
assert(library.every(p=>files.has(p)&&previous.entries.some(e=>e.path===p)),"Current parent must already contain the library");
const liveHtml=files.get("exercise-library/index.html").toString();
// Only update the two discovery assets; preserve app-specific feed, catalog, navigation and all other bytes.
assert.deepEqual(JSON.parse(files.get("exercise-library/catalog.json")),JSON.parse(read("exercise-library/catalog.json")));
for(const path of ["exercise-library/index.html","exercise-library/app.js"])files.set(path,read(path));
assert(files.has("shared/guide-navigation.js"),"Retain existing app-specific shared navigation");
const catalog=JSON.parse(files.get("exercise-library/catalog.json"));
assert.equal(catalog.entries.length,264);
assert.equal(new Set(catalog.entries.map(e=>e.id)).size,264);
assert.equal(catalog.entries.filter(e=>/^WITHHELD/.test(e.readiness)).length,1);
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,"Reviewed seam changed: "+a);return s.replace(a,b);};
// The current deployed shell already contains both links. Preserve its bytes.
const shell=files.get("app/shell.mjs").toString();
assert.equal(shell.split('"Find an exercise","../exercise-library/index.html"').length,3);
assert(liveHtml.includes("Back to BFit App"));
// Only the app copy receives a local return link. The Hub's HTML, embedded
// catalog and all other library asset bytes remain the same.
let html=files.get("exercise-library/index.html").toString();
const marker='<main class="wrap" id="main" tabindex="-1">';
html=exact(html,marker,marker+'<p><a class="bfit-nav-chip" href="../app/index.html#learn">Back to BFit App</a></p>');
const embedded=html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
assert(embedded);assert.deepEqual(JSON.parse(embedded[1]),catalog);
files.set("exercise-library/index.html",Buffer.from(html));
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
// This is a delta over the exact independently verified production cohort,
 // not a new admission of arbitrary paths. Keep every prior path and permit
 // changes to the two discovery assets only. Never broaden the generic allowlist.
const paths=previous.entries.map(e=>e.path);
assert.equal(paths.length,new Set(paths).size);
assert.equal(paths.length,181);
assert(paths.includes("shared/guide-navigation.js"));
const mutable=new Set(["exercise-library/index.html","exercise-library/app.js"]);
assert([...mutable].every(p=>paths.includes(p)));
const cohortEntries=previous.entries.map(e=>{
 const b=files.get(e.path);assert(Buffer.isBuffer(b));
 const row={path:e.path,bytes:b.length,sha256:hash(b)};
 if(!mutable.has(e.path))assert.deepEqual(row,e,"Non-library offline asset changed: "+e.path);
 return row;
});
const bytes=cohortEntries.reduce((sum,e)=>sum+e.bytes,0);
assert(Number.isSafeInteger(bytes)&&bytes<=5000000);
const cohort={id:hash(JSON.stringify(cohortEntries)),entries:cohortEntries,bytes,releaseAdmission:false};
assert.notEqual(cohort.id,previous.id);
assert(!paths.includes("install-worker.js")&&!paths.includes("install/download-info.json"));
files.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";"+worker.slice(first.length)));
const oldDownload=JSON.parse(files.get("install/download-info.json"));
files.set("install/download-info.json",Buffer.from(JSON.stringify({...oldDownload,files:cohort.entries.length,bytes:cohort.bytes,releaseAdmission:false})));
const final=entries(),before=new Map(old.entries.map(e=>[e.path,e]));
const changed=final.filter(e=>e.sha256!==before.get(e.path)?.sha256);
const allowed=new Set(["exercise-library/index.html","exercise-library/app.js","install-worker.js","install/download-info.json"]);
assert(changed.some(e=>e.path==="exercise-library/app.js")&&changed.some(e=>e.path==="exercise-library/index.html"));
assert(changed.every(e=>allowed.has(e.path)),"Unrelated asset changed");
assert.equal(final.length,236);assert(old.entries.every(e=>files.has(e.path)),"Existing asset removed");
const stats={files:final.length,bytes:final.reduce((n,e)=>n+e.bytes,0)};
const next=Buffer.from(JSON.stringify({...old,stats,entries:final,releaseAdmission:false},null,2));
const review={kind:"private-exercise-library-candidate",parentSeal,candidateSeal:hash(next),parentCohort:previous.id,cohort,stats,changed,origin:"https://bfit-app.trainwithbfit.workers.dev",stagingOrigin:"https://bfit-host-rehearsal.trainwithbfit.workers.dev",allowedOrigins:["https://bfit-app.trainwithbfit.workers.dev","https://bfit-host-rehearsal.trainwithbfit.workers.dev"],basePath:"/bfit/app/",releaseAdmission:false,deploy:false,accountSync:false,paidEntitlements:false,baselineReviewRequired:true};
for(const [p,b] of files){const path=join(dest,p);mkdirSync(dirname(path),{recursive:true});write(path,b);}
write(join(dest,inv),next);write(join(dest,"review.json"),JSON.stringify(review,null,2)+"\n");
const evidence="artifacts/exercise-library-app-preflight";mkdirSync(evidence,{recursive:true});write(join(evidence,"private-candidate-review.json"),JSON.stringify(review,null,2)+"\n");
console.log("BFIT_LIBRARY_PRIVATE_PACKAGE "+JSON.stringify({parentSeal,candidateSeal:review.candidateSeal,files:final.length+1,offlineFiles:cohort.entries.length,offlineBytes:cohort.bytes,changed:changed.map(e=>e.path),releaseAdmission:false,deploy:false}));
