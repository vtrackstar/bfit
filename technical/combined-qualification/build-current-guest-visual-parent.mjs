// Build a sealed visual-transfer parent directly from the exact live guest package.
// No account activation, no source rewrite, no publication.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
const guest="combined-guest-release2-source",mobile="mobile-offline-candidate",out="combined-mobile-candidate",dest=out+"/candidate",manifest="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex");
const raw=readFileSync(join(guest,manifest));
assert.equal(hash(raw),"dc71fc51a28b023bb58866e816bd565dfa6b00c368c4406202168b2fe6819054","Current live guest inventory changed; stop and review");
const inventory=JSON.parse(raw);assert.equal(inventory.entries.length,176);assert.equal(inventory.releaseAdmission,false);
assert(!existsSync(out));
const index=new Map(inventory.entries.map(e=>[e.path,e]));assert.equal(index.size,176);assert(!index.has(manifest));
for(const e of inventory.entries){
 assert(typeof e.path==="string"&&!e.path.startsWith("/")&&!e.path.includes("\\")&&!e.path.split("/").some(x=>!x||x==="."||x===".."),e.path);
 const b=readFileSync(join(guest,e.path));assert.equal(b.length,e.bytes,e.path);assert.equal(hash(b),e.sha256,e.path);
}
const worker=readFileSync(join(guest,"install-worker.js"),"utf8");
const match=worker.match(/^const COHORT=(\{[^\n]+\});$/m);
assert(match,"Current guest install worker must contain the sealed cohort");
const embedded=JSON.parse(match[1]);
assert.equal(embedded.entries.length,121);
let cohortBytes=0;
for(const e of embedded.entries){const source=index.get(e.path);assert(source,e.path);assert.equal(source.bytes,e.bytes,e.path);assert.equal(source.sha256,e.sha256,e.path);cohortBytes+=e.bytes;}
assert.equal(hash(JSON.stringify(embedded.entries)),embedded.id);
const readingState=JSON.parse(readFileSync(join(guest,"offline/reading-cohort-manifest.json"),"utf8"));
const reading=readingState.manifest,successor=readingState.successor;
assert.equal(reading.id,"app-reading-1");assert.equal(successor.id,"app-reading-2");assert.equal(successor.seq,2);
assert.equal(Object.keys(reading.packs).length,9);assert.deepEqual(reading.packs,successor.packs);
const readingParent="combined-mobile-candidate/reading-successor-parent";
mkdirSync(readingParent,{recursive:true});
for(const [p,e] of Object.entries(successor.files)){
 const sourcePath="offline/releases/"+successor.id+"/"+p,sourceEntry=index.get(sourcePath);
 assert(sourceEntry,sourcePath);assert.equal(sourceEntry.bytes,e.bytes,sourcePath);assert.equal(sourceEntry.sha256,e.sha256,sourcePath);
 const b=readFileSync(join(guest,sourcePath));assert.equal(b.length,e.bytes,sourcePath);assert.equal(hash(b),e.sha256,sourcePath);
 const target=join(readingParent,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});
}
writeFileSync(readingParent+".json",JSON.stringify({sourceId:successor.id,sourceSeq:successor.seq,nextId:"app-reading-"+(successor.seq+1),nextSeq:successor.seq+1,files:successor.files,releaseAdmission:false},null,2)+"\\n",{flag:"wx"});
const mobileReview=JSON.parse(readFileSync(mobile+"/review.json","utf8"));
assert.equal(mobileReview.releaseAdmission,false);assert.equal(mobileReview.deploy,false);
assert.equal(mobileReview.basePath,"/bfit/app/");assert.equal(mobileReview.origin,"https://bfit-app.trainwithbfit.workers.dev");
assert(mobileReview.headers&&typeof mobileReview.headers==="object");
mkdirSync(out);mkdirSync(dest);
for(const e of inventory.entries){const target=join(dest,e.path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,readFileSync(join(guest,e.path)),{flag:"wx"});}
writeFileSync(join(dest,manifest),raw,{flag:"wx"});
const cohort={...embedded,bytes:cohortBytes,releaseAdmission:false};
const stats={files:inventory.entries.length,bytes:inventory.entries.reduce((n,e)=>n+e.bytes,0)};
const reviewRecord={...mobileReview,scope:"exact current guest package with isolated approved visual transfer",sourceSeal:hash(raw),parentSeal:hash(raw),candidateSeal:hash(raw),stats,cohort,releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(out+"/review.json",JSON.stringify(reviewRecord,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({audit:"current-guest-visual-parent",sourceSeal:hash(raw),files:stats.files,bytes:stats.bytes,cohort:cohort.id,cohortEntries:cohort.entries.length,cohortBytes:cohort.bytes,reading:reading.id,readingSuccessor:successor.id,successorFiles:Object.keys(successor.files).length,packs:Object.keys(reading.packs).length,releaseAdmission:false}));
