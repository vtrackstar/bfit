// PRIVATE ONLY. Build a reviewable guest Personal-import package candidate.
// No deployment, release admission, account sync, paid entitlement or provider writes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildMobileCohort } from "../mobile-offline/build-mobile-cohort.mjs";
import {
  athleteFirstShell,
  athleteFirstPersonalImportCard,
  athleteFirstPersonalAuthority
} from "./athlete-first-shell-candidate.mjs";

const root=process.argv[2];
assert(root?.includes("bfit-private-integration-"));
assert.equal(process.env.CI,"true");
const out="artifacts/personal-import-package",dest=join(out,"candidate");
assert(!existsSync(dest),"private Personal import candidate already exists");
const inv="app/package-inventory.json";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const raw=read(join(root,inv)),parentSeal=hash(raw),old=JSON.parse(raw);
assert.equal(parentSeal,"ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42");
assert.equal(old.releaseAdmission,false);
assert.equal(old.entries.length,176);
const files=new Map(old.entries.map(entry=>{
  const bytes=read(join(root,entry.path));
  assert.equal(bytes.length,entry.bytes);
  assert.equal(hash(bytes),entry.sha256);
  return [entry.path,bytes];
}));
assert.equal(files.size,176);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];
assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
const parent=JSON.parse(first.slice("const COHORT=".length,-1));
assert.equal(parent.id,"ac4daf2fc2ff70ed8d0462bd5b4e6ff026167cd1aea3a97bb4bd8b2a6bba5614");
assert.equal(parent.entries.length,121);
assert.equal(hash(JSON.stringify(parent.entries)),parent.id);
const parentPaths=parent.entries.map(entry=>entry.path);
for(const entry of parent.entries){
  const bytes=files.get(entry.path);
  assert(bytes);
  assert.equal(bytes.length,entry.bytes);
  assert.equal(hash(bytes),entry.sha256);
}
const shellBefore=files.get("app/shell.mjs").toString();
const shellAfter=athleteFirstPersonalImportCard(athleteFirstShell(shellBefore));
assert.notEqual(shellBefore,shellAfter);
assert(shellAfter.includes("Back up BFit data") && shellAfter.includes("./data-transfer.html"),"Guest More screen must link to the browser backup page");
files.set("app/shell.mjs",Buffer.from(shellAfter));
const authorityBefore=files.get("runtime/common-transaction.fixture.mjs").toString();
const authorityAfter=athleteFirstPersonalAuthority(authorityBefore);
assert.notEqual(authorityBefore,authorityAfter);
files.set("runtime/common-transaction.fixture.mjs",Buffer.from(authorityAfter));

const additions=[
  "app/import.html",
  "app/import.mjs",
  "app/programs.html",
  "app/programs.mjs",
  "app/data-transfer.html",
  "app/data-transfer.mjs",
  "shared/personal-migration/portable-migration.mjs",
  "shared/personal-migration/browser-legacy-export.mjs",
  "shared/personal-migration/encrypted-portable-migration.mjs",
  "shared/personal-migration/schema-migrations.mjs",
  "shared/workout-import/browser-personal-import.mjs",
  "shared/workout-import/browser-file-intake.mjs",
  "shared/workout-import/browser-xlsx-reader.mjs",
  "shared/workout-import/browser-xlsx-review-bridge.mjs",
  "shared/workout-import/interpret-training-plan-xlsx.mjs",
  "shared/workout-import/interpret-daily-column-training-plan-xlsx.mjs",
  "shared/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs",
  "shared/workout-import/interpret-simple-weekly-schedule-xlsx.mjs",
  "shared/workout-import/training-plan-program-candidate.mjs",
  "shared/workout-import/training-plan-prescription-review.mjs",
  "shared/workout-import/training-plan-native-conversion-candidate.mjs",
  "shared/workout-import/training-plan-personal-program-candidate.mjs",
  "shared/workout-import/training-plan-source-details.mjs",
  "shared/workout-import/browser-docx-reader.mjs",
  "shared/workout-import/browser-docx-review-bridge.mjs",
  "shared/workout-import/browser-zip-reader.mjs",
  "shared/workout-import/preview-delimited.mjs",
  "shared/workout-import/assemble-review-draft.mjs",
  "shared/workout-import/assemble-xlsx-review-draft.mjs",
  "shared/workout-import/assemble-docx-review-draft.mjs",
  "shared/workout-import/assemble-recreational-running-docx-review.mjs",
  "shared/workout-import/browser-recreational-running-docx-review.mjs",
  "shared/workout-import/program-contract-candidate.mjs",
  "shared/workout-import/personal-records-candidate.mjs",
  "shared/workout-import/personal-store-adapter-candidate.mjs",
  "shared/workout-import/review-approval.mjs",
  "shared/workout-import/native-session-runner-candidate.mjs",
  "shared/workout-import/saved-program-runner.mjs"
];
for(const path of additions){
  assert(!files.has(path),"candidate addition already exists in parent inventory: "+path);
  const sourcePath=path.startsWith("shared/workout-import/")?path.replace("shared/workout-import/","technical/workout-import/"):
    path.startsWith("shared/personal-migration/")?path.replace("shared/personal-migration/","technical/personal-migration/"):
    path.startsWith("app/data-transfer.")?path.replace("app/","technical/personal-migration/private-app/"):
    path.startsWith("app/")?path.replace("app/","technical/workout-import/private-app/"):path;
  const bytes=read(join(process.cwd(),sourcePath));
  files.set(path,bytes);
}
const paths=[...parentPaths,...additions].sort();
assert.equal(new Set(paths).size,paths.length);
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b))
  .map(([path,bytes])=>({path,bytes:bytes.length,sha256:hash(bytes)}));
const pre=Buffer.from(JSON.stringify({releaseAdmission:false,entries:entries()}));
const preSeal=hash(pre);
const cohort=buildMobileCohort({
  inventory:pre,inventorySha256:preSeal,
  review:{inventorySha256:preSeal,releaseAdmission:false,paths},
  readBytes:path=>files.get(path)
});
assert.equal(cohort.entries.length,parent.entries.length+additions.length);
assert(cohort.entries.some(entry=>entry.path==="shared/personal-migration/browser-legacy-export.mjs"),"Legacy browser export adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/personal-migration/portable-migration.mjs"),"Portable migration contract must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/personal-migration/encrypted-portable-migration.mjs"),"Encrypted backup module must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/personal-migration/schema-migrations.mjs"),"Personal schema migration registry must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="app/data-transfer.html"),"Browser backup page must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="app/data-transfer.mjs"),"Browser backup UI must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-training-plan-xlsx.mjs"),"Training Plan interpreter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/assemble-recreational-running-docx-review.mjs"),"Recreational-running DOCX adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/browser-recreational-running-docx-review.mjs"),"Recreational-running browser DOCX bridge must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-daily-column-training-plan-xlsx.mjs"),"Daily-column Training Plan adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-weekly-calendar-training-plan-xlsx.mjs"),"Weekly-calendar Training Plan adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-simple-weekly-schedule-xlsx.mjs"),"Common weekly schedule adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-program-candidate.mjs"),"Training Plan review-only mapping adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-prescription-review.mjs"),"Training Plan prescription review must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-native-conversion-candidate.mjs"),"Training Plan native conversion candidate must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-personal-program-candidate.mjs"),"Training Plan Personal program bridge must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-source-details.mjs"),"Training Plan source-details renderer must be included in offline cohort");
assert.deepEqual(cohort.entries.map(e=>e.path).sort(),paths);
assert.notEqual(cohort.id,parent.id);
assert(!paths.includes("install-worker.js")&&!paths.includes("install/download-info.json"));
files.set("install-worker.js",Buffer.from(
  "const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";"+worker.slice(first.length)
));
files.set("install/download-info.json",Buffer.from(JSON.stringify({
  files:cohort.entries.length,bytes:cohort.bytes,releaseAdmission:false
})));
const final=entries();
const changed=final.filter(entry=>entry.sha256!==old.entries.find(previous=>previous.path===entry.path)?.sha256);
const expectedChanged=[
  "app/shell.mjs","runtime/common-transaction.fixture.mjs",
  "install-worker.js","install/download-info.json",...additions
].sort();
assert.deepEqual(changed.map(entry=>entry.path).sort(),expectedChanged);
const stats={files:final.length,bytes:final.reduce((sum,entry)=>sum+entry.bytes,0)};
const next=Buffer.from(JSON.stringify({...old,stats,entries:final},null,2));
const review={
  kind:"private-personal-import-candidate",
  parentSeal,candidateSeal:hash(next),parentCohort:parent.id,cohort,stats,changed,
  origin:"https://bfit-app.trainwithbfit.workers.dev",
  basePath:"/bfit/app/",
  releaseAdmission:false,deploy:false,accountSync:false,paidEntitlements:false,
  notes:[
    "Personal import page and browser parsers are included in the offline cohort.",
    "The private candidate transform adds Personal row validation to the diagnostic guest snapshot fixture only; it does not create or admit a production Personal authority.",
    "The private browser candidate can start imported programs and persist set history through the transformed diagnostic snapshot fixture for qualification only; this does not establish a production Personal storage authority or authorize production writes."
  ]
};
for(const [path,bytes] of files){
  const target=join(dest,path);
  mkdirSync(dirname(target),{recursive:true});
  write(target,bytes);
}
write(join(dest,inv),next);
mkdirSync(out,{recursive:true});
write(join(out,"review.json"),JSON.stringify(review,null,2)+"\n");
console.log("BFIT_PERSONAL_IMPORT_PRIVATE_PACKAGE "+JSON.stringify({
  parentSeal,candidateSeal:review.candidateSeal,parentCohort:parent.id,
  cohort:cohort.id,files:stats.files,offlineFiles:cohort.entries.length,
  bytes:cohort.bytes,changed:changed.map(entry=>entry.path),
  releaseAdmission:false,deploy:false
}));
