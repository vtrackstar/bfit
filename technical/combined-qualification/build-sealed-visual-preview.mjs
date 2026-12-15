// Separate sealed visual-preview candidate, not a release. Preserve the
// immutable v1 educational downloads; construct v2 reading data separately.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {dirname,join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {mobileManager} from "../mobile-offline/mobile-installation-adapter.mjs";
const parent="combined-mobile-candidate",draft="combined-visual-transfer-draft",out="combined-visual-preview",dir=parent+"/candidate",dest=out+"/candidate",manifest="app/package-inventory.json",hash=b=>createHash("sha256").update(b).digest("hex");
assert(!existsSync(out));
const raw=readFileSync(join(dir,manifest)),review=JSON.parse(readFileSync(parent+"/review.json")),transfer=JSON.parse(readFileSync(draft+"/review.json"));
assert.equal(hash(raw),review.candidateSeal);assert.equal(transfer.parentSeal,review.candidateSeal);assert.equal(review.releaseAdmission,false);assert.equal(transfer.releaseAdmission,false);assert.equal(transfer.files.length,10);assert.equal(transfer.placements.length,14);
const files=new Map(JSON.parse(raw).entries.map(e=>{const b=readFileSync(join(dir,e.path));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);return [e.path,b];}));
const original=new Map(files),changed=new Set(),readingEdits=new Map();
for(const e of transfer.files){
 assert(files.has(e.path)&&hash(files.get(e.path))===e.oldSha256);
 const b=readFileSync(join(draft,"files",e.path));assert.equal(hash(b),e.newSha256);assert.equal(b.length,e.newBytes);
 if(e.reading){assert(e.path.startsWith("offline/releases/app-reading-1/"));readingEdits.set(e.path.slice("offline/releases/app-reading-1/".length),b);continue;}
 assert(review.cohort.entries.some(x=>x.path===e.path));assert(/^(guides|milestones)\//.test(e.path));files.set(e.path,b);changed.add(e.path);
}
assert.equal(changed.size,7);assert.equal(readingEdits.size,3);
// Restore the owner-required instructional detail on the actual native hold
// panel, without changing any report, training, or return decision.
const safetyBefore="Stop the affected exercise. Seek professional advice before resuming. This is your own report, not medical clearance. Other recorded concerns continue to apply.";
const safetyAfter="Stop the affected exercise now. Pain or uncertainty is different from familiar muscle soreness and fatigue. Unfinished practice does not count as a completed workout. Contact a qualified healthcare professional before returning to the affected exercise. Seek prompt medical care for severe symptoms and emergency care for emergency symptoms. This is your own report, not medical clearance. Other recorded concerns continue to apply.";
for(const guide of ["first-push-up","first-pull-up"]){
 const p="milestones/"+guide+"/native-transaction-controller.js",old=files.get(p).toString("utf8");
 assert.equal(old.split(safetyBefore).length,2,"Native safety copy anchor "+guide);
 const next=old.replace(safetyBefore,safetyAfter);
 assert.equal(next.replace(safetyAfter,safetyBefore),old);
 files.set(p,Buffer.from(next));
}

// Typography-only correction to owner-approved bone illustration.
// Preserve every path, scientific description, title, label and x-coordinate.
// Increase line separation and lower margin in both training copies and v2.
// Previously committed v1 remains byte-exact.
function spaceBoneLabels(buffer){
 const old=buffer.toString("utf8");
 const re=/<svg role="img" aria-labelledby="bone-title bone-desc"[^>]*>[\s\S]*?<\/svg>/g;
 const matches=[...old.matchAll(re)];assert.equal(matches.length,1,"one bone illustration");
 const svg=matches[0][0];
 const single=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
 let next=single(svg,'viewBox="0 0 320 148"','viewBox="0 0 320 160"');
 next=single(next,'<rect width="320" height="148" fill="#f6f9f3"/>','<rect width="320" height="160" fill="#f6f9f3"/>');
 for(const x of ["87.5","232.5"])next=single(next,'<text x="'+x+'" y="134">spaced</text>','<text x="'+x+'" y="142">spaced</text>');
 assert.equal(next.replace('viewBox="0 0 320 160"','viewBox="0 0 320 148"').replace('<rect width="320" height="160" fill="#f6f9f3"/>','<rect width="320" height="148" fill="#f6f9f3"/>').replaceAll('y="142">spaced</text>','y="134">spaced</text>'),svg,"reversible typography only");
 return Buffer.from(old.replace(svg,()=>next));
}
for(const p of ["guides/50-plus/index.html","guides/50-plus/example-week.html"]){
 assert(changed.has(p));files.set(p,spaceBoneLabels(files.get(p)));
}
assert(readingEdits.has("guides/50-plus/example-week.html"));
readingEdits.set("guides/50-plus/example-week.html",spaceBoneLabels(readingEdits.get("guides/50-plus/example-week.html")));

// Build a distinct immutable v2 reading payload and manifest as a separate
// non-served draft. No worker admission until upgrade qualification.
const v1=JSON.parse(files.get("offline/reading-cohort-manifest.json")).manifest;
assert.equal(v1.id,"app-reading-1");assert.equal(v1.seq,1);
const existingReadingIds=[...files.keys()].map(p=>p.match(/^offline\/releases\/(app-reading-(\d+))\//)).filter(Boolean).map(m=>({id:m[1],seq:Number(m[2])}));
const nextSeq=Math.max(v1.seq,...existingReadingIds.map(x=>x.seq))+1;
const v2=structuredClone(v1);v2.id="app-reading-"+nextSeq;v2.seq=nextSeq;
let readingBytes=0;
for(const [p,e] of Object.entries(v1.files)){
 const b=files.get("offline/releases/"+v1.id+"/"+p);assert(b);assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);
 const n=readingEdits.get(p)||b;v2.files[p]={bytes:n.length,sha256:hash(n)};readingBytes+=n.length;
 const target=join(out,"reading-successor-draft",p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,n,{flag:"wx"});
}
assert(readingBytes<=15000000);assert.deepEqual(v2.packs,v1.packs);assert.deepEqual(v2.queryPages,v1.queryPages);
assert.equal(Object.keys(v2.files).filter(p=>v2.files[p].sha256!==v1.files[p].sha256).length,3);
writeFileSync(out+"/reading-successor-draft-manifest.json",JSON.stringify({manifest:v2,releaseAdmission:false,workerAdmission:false,upgradeQualified:false},null,2)+"\n",{flag:"wx"});
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))})),inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:review.cohort.entries.map(e=>e.path)},readBytes:p=>files.get(p)});
assert.notEqual(cohort.id,review.cohort.id);assert.equal(cohort.entries.length,review.cohort.entries.length);
for(const [p,b] of mobileManager({origin:review.origin,cohort})){assert(original.has(p));files.set(p,b);changed.add(p);}
for(const [p,b] of original){if(!changed.has(p)||p.startsWith("offline/")||p.startsWith("runtime/"))assert.deepEqual(files.get(p),b,p);}
assert.equal(files.size,original.size);
for(const [p,b] of files){const target=join(dest,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});if(/\.m?js$/.test(p)&&changed.has(p))execFileSync(process.execPath,["--check",target],{stdio:"inherit"});}
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)})),stats={files:entries.length,bytes:entries.reduce((s,e)=>s+e.bytes,0)};
writeFileSync(join(dest,manifest),JSON.stringify({scope:"isolated approved visual preview; v1 reading preserved",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",dest],{stdio:"inherit"});
const report={...review,scope:"isolated approved visual preview; reading v2 draft not admitted",parentSeal:review.candidateSeal,candidateSeal:hash(readFileSync(join(dest,manifest))),cohort,stats,changed:[...changed].sort(),visualPreviewOnly:true,releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
assert.equal(hash(readFileSync(join(dir,manifest))),review.candidateSeal);
console.log(JSON.stringify({audit:"sealed-visual-preview-and-reading-successor-draft",parentSeal:review.candidateSeal,candidateSeal:report.candidateSeal,trainingBytes:cohort.bytes,trainingAssets:cohort.entries.length,readingBytes,readingUpdated:3,oldReadingExact:true,readingUpgradeQualified:false,releaseAdmission:false}));
