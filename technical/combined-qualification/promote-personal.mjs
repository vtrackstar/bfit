// Apply only the approved Personal presentation delta to the sealed public guest baseline.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,copyFileSync,mkdirSync} from "node:fs";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
const root="combined-nutrition-current-candidate",dir=root+"/candidate/",inv="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
const raw=read(dir+inv),old=JSON.parse(raw),meta=JSON.parse(read(root+"/review.json"));
assert.equal(hash(raw),"c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619");
assert.equal(meta.candidateSeal,hash(raw));assert.equal(meta.nutritionCloudSync,false);assert.equal(meta.deploy,false);assert.equal(meta.releaseAdmission,false);
assert.equal(meta.origin,"https://bfit-app.trainwithbfit.workers.dev");
const qa="qa/assets/bfit/app/",manifest=JSON.parse(read("manifest.json"));
assert.equal(hash(read("PRIVATE-ONLY-netlify-project.zip")),"5b6495c6e7403d3d1fbdef010694a0fc38bfa56a5be3c6f5f1d03b00f51edceb");
assert.equal(manifest.personalPushupCreditReview.cohort,"9a3b890ecf5dd649644a90f9daf1af1eb582951e33a0de1e71fed77aecec078c");
const allowed=new Set(["app/index.html","app/shell.mjs","app/training-dashboard.mjs",...["first-5k","first-push-up","first-pull-up","first-pistol-squat"].map(k=>"milestones/"+k+"/index.html"),...["build-your-glutes","build-your-mobility","build-your-conditioning","weekend-warrior","50-plus/plan"].map(k=>"guides/"+k+"/index.html")]);
const added=["shared/focused-workout.css","shared/focused-workout-entry.mjs","shared/focused-workout.mjs"];
const files=new Map();
for(const e of old.entries){
 const b=read(dir+e.path);assert.equal(hash(b),e.sha256);files.set(e.path,b);
 if(["app/account.html","install-worker.js","install/download-info.json","install/download.mjs"].includes(e.path))continue;
 const source=read(qa+e.path);
 if(!allowed.has(e.path)){assert.equal(hash(source.includes("bfit-connected-qa.netlify.app")?Buffer.from(source.toString().replaceAll(manifest.origin,meta.origin)):source),e.sha256,e.path);continue;}
 files.set(e.path,source);
}
for(const p of added)files.set(p,read(qa+p));
for(const p of [...allowed,...added]){
 const b=files.get(p);assert(b&&!/netlify\.app|\/bfit\/api|restricted-auth|downloaded-workout|provider-sandbox/.test(b.toString()),p);
 assert.equal(hash(b),manifest.projectFiles.find(x=>x.path==="assets/bfit/app/"+p).sha256);
}
assert.equal(files.size,176);
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const inventory=Buffer.from(JSON.stringify({releaseAdmission:false,entries:entries()})),inventorySha256=hash(inventory);
const cohort=buildMobileCohort({inventory,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:[...meta.cohort.entries.map(e=>e.path),...added]},readBytes:p=>files.get(p)});
assert.equal(cohort.entries.length,121);
const worker=files.get("install-worker.js").toString();
assert(worker.startsWith("const COHORT="+JSON.stringify({id:meta.cohort.id,entries:meta.cohort.entries})+";\n"));
files.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";"+worker.slice(worker.indexOf("\n"))));
files.set("install/download-info.json",Buffer.from(JSON.stringify({files:121,bytes:cohort.bytes,releaseAdmission:false})));
const final=entries(),stats={files:final.length,bytes:final.reduce((n,e)=>n+e.bytes,0)},next=Buffer.from(JSON.stringify({...old,stats,entries:final},null,2));
for(const [p,b] of files)write(dir+p,b);
write(dir+inv,next);
write(root+"/review.json",JSON.stringify({...meta,parentSeal:hash(raw),candidateSeal:hash(next),cohort,stats},null,2)+"\n");
console.log("BFIT_PERSONAL_GUEST",hash(next),cohort.id,stats,cohort.bytes);
