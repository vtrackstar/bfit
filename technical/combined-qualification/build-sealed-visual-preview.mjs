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
const readingPrefix="offline/releases/app-reading-3/";
for(const e of transfer.files){
 assert(files.has(e.path)||e.path.startsWith(readingPrefix));
 const b=readFileSync(join(draft,"files",e.path));assert.equal(hash(b),e.newSha256);assert.equal(b.length,e.newBytes);
 if(e.reading){assert(e.path.startsWith(readingPrefix));readingEdits.set(e.path.slice(readingPrefix.length),b);continue;}
 assert(review.cohort.entries.some(x=>x.path===e.path));assert(/^(guides|milestones)\//.test(e.path));files.set(e.path,b);changed.add(e.path);
}
assert.equal(changed.size,7);assert.equal(readingEdits.size,3);
// Restore owner-required beginner safety language without changing any
// controller decisions or training progression.
const safetyBefore="Stop the affected exercise. Seek professional advice before resuming. This is your own report, not medical clearance. Other recorded concerns continue to apply.";
const safetyAfter="Stop the affected exercise now. Pain or uncertainty is different from familiar muscle soreness and fatigue. Unfinished practice does not count as a completed workout. Contact a qualified healthcare professional before returning to the affected exercise. Seek prompt medical care for severe symptoms and emergency care for emergency symptoms. This is your own report, not medical clearance. Other recorded concerns continue to apply.";
for(const guide of ["first-push-up","first-pull-up"]){
 const p="milestones/"+guide+"/native-transaction-controller.js",old=files.get(p).toString("utf8");
 if(old.includes(safetyBefore)){
  assert.equal(old.split(safetyBefore).length,2,"Native safety copy anchor "+guide);
  const next=old.replace(safetyBefore,safetyAfter);assert.equal(next.replace(safetyAfter,safetyBefore),old);files.set(p,Buffer.from(next));
 }else assert(old.includes(safetyAfter),"Current native safety copy requires review: "+guide);
}
// Typography-only correction is idempotent: keep already-correct geometry,
// otherwise change only the viewBox, background height and two label baselines.
function spaceBoneLabels(buffer){
 const old=buffer.toString("utf8"),re=/<svg role="img" aria-labelledby="bone-title bone-desc"[^>]*>[\\s\\S]*?<\\/svg>/g;
 const matches=[...old.matchAll(re)];assert.equal(matches.length,1,"one bone illustration");
 const svg=matches[0][0],already=svg.includes('viewBox="0 0 320 160"')&&svg.includes('<rect width="320" height="160" fill="#f6f9f3"/>')&&["87.5","232.5"].every(x=>svg.includes('<text x="'+x+'" y="142">spaced</text>'));
 if(already)return buffer;
 const single=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
 let next=single(svg,'viewBox="0 0 320 148"','viewBox="0 0 320 160"');
 next=single(next,'<rect width="320" height="148" fill="#f6f9f3"/>','<rect width="320" height="160" fill="#f6f9f3"/>');
 for(const x of ["87.5","232.5"])next=single(next,'<text x="'+x+'" y="134">spaced</text>','<text x="'+x+'" y="142">spaced</text>');
 assert.equal(next.replace('viewBox="0 0 320 160"','viewBox="0 0 320 148"').replace('<rect width="320" height="160" fill="#f6f9f3"/>','<rect width="320" height="148" fill="#f6f9f3"/>').replaceAll('y="142">spaced</text>','y="134">spaced</text>'),svg,"reversible typography only");
 return Buffer.from(old.replace(svg,()=>next));
}
for(const p of ["guides/50-plus/index.html","guides/50-plus/example-week.html"]){assert(changed.has(p));files.set(p,spaceBoneLabels(files.get(p)));}
assert(readingEdits.has("guides/50-plus/example-week.html"));
readingEdits.set("guides/50-plus/example-week.html",spaceBoneLabels(readingEdits.get("guides/50-plus/example-week.html")));

// Preserve v1 and v2 byte-for-byte. Build a third reading pack from the
// existing v2 educational content, applying only the approved visual deltas.
const readingState=JSON.parse(files.get("offline/reading-cohort-manifest.json"));
const v1=readingState.manifest,existingSuccessor=readingState.successor;
assert.equal(v1.id,"app-reading-1");assert.equal(existingSuccessor.id,"app-reading-2");
const existingReadingIds=[...files.keys()].map(p=>p.match(/^offline\/releases\/(app-reading-(\d+))\//)).filter(Boolean).map(m=>Number(m[2]));
const nextSeq=Math.max(v1.seq,existingSuccessor.seq,...existingReadingIds)+1;
const v3=structuredClone(existingSuccessor);v3.id="app-reading-"+nextSeq;v3.seq=nextSeq;
let readingBytes=0,readingChanged=0;
for(const [p,e] of Object.entries(v3.files)){
 const b=readFileSync(join("combined-mobile-candidate/reading-successor-parent",p));assert.equal(hash(b),e.sha256);assert.equal(b.length,e.bytes);
 const n=readingEdits.get(p)||b;v3.files[p]={bytes:n.length,sha256:hash(n)};readingBytes+=n.length;if(hash(n)!==e.sha256)readingChanged++;
 const target=join(out,"reading-successor-draft",p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,n,{flag:"wx"});
}
assert(readingBytes<=15000000);assert.deepEqual(v3.packs,existingSuccessor.packs);assert.deepEqual(v3.queryPages,existingSuccessor.queryPages);
assert(readingChanged>=0&&readingChanged<=3);
writeFileSync(out+"/reading-successor-draft-manifest.json",JSON.stringify({manifest:v1,successor:existingSuccessor,nextSuccessor:v3,releaseAdmission:false,workerAdmission:false,upgradeQualified:false},null,2)+"\n",{flag:"wx"});
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))})),inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:review.cohort.entries.map(e=>e.path)},readBytes:p=>files.get(p)});
const changedTrainingFiles=[...changed].filter(p=>!files.get(p).equals(original.get(p)));
if(changedTrainingFiles.length===0)assert.equal(cohort.id,review.cohort.id);else assert.notEqual(cohort.id,review.cohort.id);
assert.equal(cohort.entries.length,review.cohort.entries.length);
for(const [p,b] of mobileManager({origin:review.origin,cohort})){assert(original.has(p));files.set(p,b);changed.add(p);}
for(const [p,b] of original){if(!changed.has(p)||p.startsWith("offline/")||p.startsWith("runtime/"))assert.deepEqual(files.get(p),b,p);}
assert.equal(files.size,original.size);
for(const [p,b] of files){const target=join(dest,p);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,b,{flag:"wx"});if(/\.m?js$/.test(p)&&changed.has(p))execFileSync(process.execPath,["--check",target],{stdio:"inherit"});}
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)})),stats={files:entries.length,bytes:entries.reduce((s,e)=>s+e.bytes,0)};
writeFileSync(join(dest,manifest),JSON.stringify({scope:"isolated approved visual preview; v1 reading preserved",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",dest],{stdio:"inherit"});
const report={...review,scope:"isolated approved visual preview; reading v2 draft not admitted",parentSeal:review.candidateSeal,candidateSeal:hash(readFileSync(join(dest,manifest))),cohort,stats,readingBytes,readingUpdated:readingChanged,readingUpgradeRequired:readingChanged>0,readingSuccessorDraftId:v3.id,changed:[...changed].sort(),changedTrainingFiles,visualsAlreadyPresent:changedTrainingFiles.length===0,visualPreviewOnly:true,releaseAdmission:false,deploy:false,offlineTrainingAuthorized:false,physicalInstallationVerified:false};
writeFileSync(out+"/review.json",JSON.stringify(report,null,2)+"\n",{flag:"wx"});
assert.equal(hash(readFileSync(join(dir,manifest))),review.candidateSeal);
console.log(JSON.stringify({audit:"sealed-visual-preview-and-reading-successor-draft",parentSeal:review.candidateSeal,candidateSeal:report.candidateSeal,trainingBytes:cohort.bytes,trainingAssets:cohort.entries.length,readingBytes,readingUpdated:readingChanged,readingUpgradeRequired:readingChanged>0,changedTrainingFiles:changedTrainingFiles.length,visualsAlreadyPresent:changedTrainingFiles.length===0,oldReadingExact:true,readingUpgradeQualified:false,releaseAdmission:false}));
