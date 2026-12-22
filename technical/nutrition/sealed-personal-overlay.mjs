// Private compatibility overlay; never writes to a hosting provider or modifies the parent.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,cpSync,existsSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
const source="parent-package/candidate",dest="artifacts/personal-import-package/candidate",inv="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex"),blob=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
const parentSeal="80be498751b9beaf1e2328ecfdfd393b3346840267d122f37a22e4890ec9a0d1",parentCohort="ecaa86a210e8ea1ed44066f62545ef0d78a177f6c3e3922a39378b4efda4a708";
const raw=read(join(source,inv));assert.equal(hash(raw),parentSeal);
const inventory=JSON.parse(raw),review=JSON.parse(read("parent-package/review.json"));assert.equal(review.candidateSeal,parentSeal);assert.equal(review.deploy,false);assert.equal(review.releaseAdmission,false);assert.equal(inventory.releaseAdmission,false);assert.equal(inventory.entries.length,228);
const files=new Map(inventory.entries.map(e=>{assert(/^[A-Za-z0-9_./-]+$/.test(e.path)&&!e.path.startsWith("/")&&!e.path.split("/").includes(".."));const b=read(join(source,e.path));assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);return [e.path,b];}));assert.equal(files.size,228);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];assert(first.startsWith("const COHORT=")&&first.endsWith(";"));const cohort=JSON.parse(first.slice(13,-1));assert.equal(cohort.id,parentCohort);assert.equal(hash(JSON.stringify(cohort.entries)),parentCohort);assert.equal(cohort.entries.length,173);
for(const e of cohort.entries){const b=files.get(e.path);assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);}
const paths=cohort.entries.map(e=>e.path);
const touched=new Set(["nutrition/diary-history.mjs","nutrition/food-search.mjs","nutrition/diary-preview.mjs","nutrition/diary-preview.html","nutrition/diary-core.mjs","nutrition/nutrition-local-adapter.mjs"]);
for(const path of touched)assert(paths.includes(path),"Nutrition file must be in offline cohort: "+path);
for(const [name,prior] of [["diary-history.mjs","355a2bf0717b8445916356943f72db4efb9d84a2"],["food-search.mjs","cd4313f5177694db05bf35485bcf7e3259183895"],["diary-core.mjs","ae44c3e7a9d0354deaec1946be021462dd3ca5ff"],["nutrition-local-adapter.mjs","c1f61c19558788632f2abf9c8248ffd89b3cfa5a"]]){
 const path="nutrition/"+name,next=read(join("technical/nutrition",name));assert([prior,blob(next)].includes(blob(files.get(path))),"Unexpected parent module; reconcile instead of overwriting "+path);files.set(path,next);
}
const patches=JSON.parse(read("technical/nutrition/sealed-diary-ui-patches.json","utf8"));
for(const [name,before,after] of patches){const path="nutrition/"+name,s=files.get(path).toString();assert.equal(s.split(before).length,2,"Exact parent anchor required: "+name+" "+before.slice(0,60));files.set(path,Buffer.from(s.replace(before,after)));}
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const pre=Buffer.from(JSON.stringify({...inventory,entries:entries()})),seal=hash(pre);
const nextCohort=buildMobileCohort({inventory:pre,inventorySha256:seal,review:{inventorySha256:seal,releaseAdmission:false,paths},readBytes:p=>files.get(p)});
assert.equal(nextCohort.entries.length,173);assert.notEqual(nextCohort.id,parentCohort);
files.set("install-worker.js",Buffer.from("const COHORT="+JSON.stringify({id:nextCohort.id,entries:nextCohort.entries})+";"+worker.slice(first.length)));
const info=JSON.parse(files.get("install/download-info.json"));assert.equal(info.files,173);files.set("install/download-info.json",Buffer.from(JSON.stringify({...info,files:173,bytes:nextCohort.bytes,releaseAdmission:false})));
const final=entries(),changed=final.filter(e=>e.sha256!==inventory.entries.find(x=>x.path===e.path).sha256);const allowed=new Set([...touched,"install-worker.js","install/download-info.json"]);assert(changed.every(e=>allowed.has(e.path)));assert(changed.some(e=>e.path==="nutrition/diary-preview.mjs"));
const stats={files:final.length,bytes:final.reduce((n,e)=>n+e.bytes,0)},next=Buffer.from(JSON.stringify({...inventory,stats,entries:final},null,2));
assert(!existsSync(dest));mkdirSync(dest,{recursive:true});for(const [p,b] of files){mkdirSync(join(dest,p,".."),{recursive:true});write(join(dest,p),b);}write(join(dest,inv),next);
for(const path of touched){if(path.endsWith(".mjs"))execFileSync(process.execPath,["--check",join(dest,path)],{stdio:"inherit"});}
write("artifacts/personal-import-package/review.json",JSON.stringify({kind:"private-nutrition-compatibility-overlay",parentSeal,parentCohort,candidateSeal:hash(next),cohort:nextCohort,stats,changed,releaseAdmission:false,deploy:false,accountSync:false},null,2));
console.log("BFIT_NUTRITION_SEALED_OVERLAY "+JSON.stringify({parentSeal,candidateSeal:hash(next),cohort:nextCohort.id,files:final.length,offlineFiles:nextCohort.entries.length,changed:changed.map(e=>e.path),releaseAdmission:false,deploy:false}));
