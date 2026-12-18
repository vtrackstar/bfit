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
  athleteFirstIndex,
  athleteFirstDashboard
} from "./athlete-first-shell-candidate.mjs";

const root=process.argv[2];
assert(root?.includes("bfit-private-integration-"));
assert.equal(process.env.CI,"true");
const out="artifacts/personal-import-package",dest=join(out,"candidate");
assert(!existsSync(dest),"private Personal import candidate already exists");
const inv="app/package-inventory.json";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const raw=read(join(root,inv)),parentSeal=hash(raw),old=JSON.parse(raw);
assert.equal(parentSeal,"599e747ddfa30a9408dcef6d5eecc7f57e80ff51438a2fc2b1755245700e79a3");
assert.equal(old.releaseAdmission,false);
assert.equal(old.entries.length,218);
const files=new Map(old.entries.map(entry=>{
  const bytes=read(join(root,entry.path));
  assert.equal(bytes.length,entry.bytes);
  assert.equal(hash(bytes),entry.sha256);
  return [entry.path,bytes];
}));
assert.equal(files.size,218);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];
assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
const parent=JSON.parse(first.slice("const COHORT=".length,-1));
assert.equal(parent.id,"06ae6288ca56bcbc296832da1e10e4a89af1ee06e93ef6010c73a9c2e483f2bc");
assert.equal(parent.entries.length,163);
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
files.set("app/shell.mjs",Buffer.from(shellAfter));
const indexBefore=files.get("app/index.html").toString();
const indexAfter=athleteFirstIndex(indexBefore);
assert.notEqual(indexBefore,indexAfter,"primary navigation must be updated in the packaged app index");
files.set("app/index.html",Buffer.from(indexAfter));
const dashboardBefore=files.get("app/training-dashboard.mjs").toString();
const dashboardAfter=athleteFirstDashboard(dashboardBefore);
assert.notEqual(dashboardBefore,dashboardAfter,"Today must include the training progress overview");
files.set("app/training-dashboard.mjs",Buffer.from(dashboardAfter));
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
  "shared/workout-import/manual-workout-candidate.mjs",
  "shared/workout-import/personal-records-candidate.mjs",
  "shared/workout-import/personal-records.mjs",
  "shared/workout-import/personal-store-adapter-candidate.mjs",
  "shared/workout-import/review-approval.mjs",
  "shared/workout-import/native-session-runner-candidate.mjs",
  "shared/workout-import/saved-program-runner.mjs",
  "runtime/guest-record-authority.mjs"
];
for(const path of additions){
  assert(!files.has(path),"candidate addition already exists in parent inventory: "+path);
  const sourcePath=path.startsWith("shared/workout-import/")?path.replace("shared/workout-import/","technical/workout-import/"):
    path.startsWith("shared/personal-migration/")?path.replace("shared/personal-migration/","technical/personal-migration/"):
    path.startsWith("app/data-transfer.")?path.replace("app/",".github/bfit-private-migration-app/"):
    path.startsWith("app/")?path.replace("app/",".github/bfit-private-app/"):path;
  const bytes=read(join(process.cwd(),sourcePath));
  files.set(path,bytes);
}
const packagedSnapshotValidatorPath="shared/workout-import/guest-authority-snapshot-validator.mjs";
files.set(packagedSnapshotValidatorPath,read(join(process.cwd(),"technical/workout-import/guest-authority-snapshot-validator.mjs")));
const nativeReviewPath="app/native-recovery-review.mjs";
let nativeReviewSource=files.get(nativeReviewPath).toString();
const productionOriginGuard='location.origin==="https://bfit-app.trainwithbfit.workers.dev"';
assert(nativeReviewSource.includes(productionOriginGuard),"native review origin guard must be present");
nativeReviewSource=nativeReviewSource.replace(
  productionOriginGuard,
  '(location.origin==="https://bfit-app.trainwithbfit.workers.dev"||location.origin==="https://bfit-host-rehearsal.trainwithbfit.workers.dev")'
);
const diagnosticValidatorImport='import {validateFixtureSnapshot} from "../runtime/common-transaction.fixture.mjs";\n';
assert(nativeReviewSource.includes(diagnosticValidatorImport),"native reviewer diagnostic validator import must be found");
nativeReviewSource=nativeReviewSource.replace(diagnosticValidatorImport,"");
const diagnosticValidationCall="validateFixtureSnapshot(snapshot);";
assert(nativeReviewSource.includes(diagnosticValidationCall),"native reviewer diagnostic validation call must be found");
nativeReviewSource=nativeReviewSource.replace(diagnosticValidationCall,
  'if(!snapshot||snapshot.schema!==1||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<0||typeof snapshot.quarantined!=="boolean"||!Array.isArray(snapshot.rows)||snapshot.rows.length>10000||!snapshot.rows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==="string"&&typeof row[1]==="string"))throw Error("Native review snapshot envelope invalid");'
);
assert(!nativeReviewSource.includes("common-transaction.fixture.mjs"),"production native review must not import the diagnostic fixture");
files.set(nativeReviewPath,Buffer.from(nativeReviewSource));
const authorityPath="runtime/guest-record-authority.mjs";
const authoritySource=files.get(authorityPath).toString();
const sourceSnapshotValidatorImport="../technical/workout-import/guest-authority-snapshot-validator.mjs";
assert(authoritySource.includes(sourceSnapshotValidatorImport),"production authority must import the semantic snapshot validator");
files.set(authorityPath,Buffer.from(authoritySource.replace(sourceSnapshotValidatorImport,"../shared/workout-import/guest-authority-snapshot-validator.mjs")));

const rewiredPaths=[];
for(const [path,bytes] of files){
  if(path==="runtime/common-transaction.fixture.mjs"||path==="app/native-recovery-review.mjs")continue;
  const source=bytes.toString();
  const next=source
    .replaceAll("../runtime/common-transaction.fixture.mjs","../runtime/guest-record-authority.mjs")
    .replaceAll("./common-transaction.fixture.mjs","./guest-record-authority.mjs");
  if(next!==source){files.set(path,Buffer.from(next));rewiredPaths.push(path);}
}
const expectedRewiredPaths=[
  "app/combined-local-archive-ui.mjs","app/programs.mjs","app/shell.mjs",
  "app/training-dashboard.mjs","app/import.mjs","runtime/common-pistol-adapter.fixture.mjs",
  "runtime/routine-transaction-runtime.mjs","runtime/pistol-action-recovery.fixture.mjs",
  "runtime/common-5k-lifecycle.fixture.mjs","runtime/common-safety-actions.mjs",
  "runtime/local-record-backup.fixture.mjs","runtime/native-snapshot-workout-runtime.mjs",
  "nutrition/full-session-preview.mjs"
];
assert.deepEqual(rewiredPaths.sort(),expectedRewiredPaths.sort(),"every guest authority caller must move together");
for(const [path,bytes] of files){
  if(path==="runtime/common-transaction.fixture.mjs"||path==="app/native-recovery-review.mjs")continue;
  const source=bytes.toString();
  if(source.includes('from "../runtime/common-transaction.fixture.mjs"') ||
     source.includes('from "./common-transaction.fixture.mjs"') ||
     source.includes('import("../runtime/common-transaction.fixture.mjs")') ||
     source.includes('import("./common-transaction.fixture.mjs")')){
    throw new Error("Unrewired diagnostic authority import remains in "+path);
  }
}
const paths=[...parentPaths,...additions,packagedSnapshotValidatorPath].sort();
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
assert.equal(cohort.entries.length,parent.entries.length+additions.length+1);
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-training-plan-xlsx.mjs"),"Training Plan interpreter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-daily-column-training-plan-xlsx.mjs"),"Daily-column Training Plan adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-program-candidate.mjs"),"Training Plan review-only mapping adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-prescription-review.mjs"),"Training Plan prescription review must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-native-conversion-candidate.mjs"),"Training Plan native conversion candidate must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-personal-program-candidate.mjs"),"Training Plan Personal program bridge must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-source-details.mjs"),"Training Plan source-details renderer must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/manual-workout-candidate.mjs"),"Single-workout builder contract must be included in offline cohort");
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
const expectedChanged=[...new Set([
  "app/shell.mjs","app/index.html","app/training-dashboard.mjs","runtime/guest-record-authority.mjs","shared/workout-import/guest-authority-snapshot-validator.mjs","app/native-recovery-review.mjs",
  "install-worker.js","install/download-info.json",...additions,...rewiredPaths
])].sort();
assert.deepEqual(changed.map(entry=>entry.path).sort(),expectedChanged);
const stats={files:final.length,bytes:final.reduce((sum,entry)=>sum+entry.bytes,0)};
const next=Buffer.from(JSON.stringify({...old,stats,entries:final},null,2));
const review={
  kind:"private-personal-import-candidate",
  parentSeal,candidateSeal:hash(next),parentCohort:parent.id,cohort,stats,changed,
  origin:"https://bfit-app.trainwithbfit.workers.dev",
  stagingOrigin:"https://bfit-host-rehearsal.trainwithbfit.workers.dev",
  allowedOrigins:["https://bfit-app.trainwithbfit.workers.dev","https://bfit-host-rehearsal.trainwithbfit.workers.dev"],
  basePath:"/bfit/app/",
  releaseAdmission:false,deploy:false,accountSync:false,paidEntitlements:false,
  notes:[
    "Personal import page and browser parsers are included in the offline cohort.",
    "Guest authority accepts only validated Personal program/history records.",
    "Imported programs can be started in the Personal imported-workout runner; set history is saved through the same local authority.",
    "The Personal library includes a one-workout-at-a-time manual builder that saves into the same program, session runner and history records as imports.",
    "The Personal library links to the BFIT paid-premade and free-guide catalog; paid entitlements and purchases are not inferred or granted by this private beta."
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
