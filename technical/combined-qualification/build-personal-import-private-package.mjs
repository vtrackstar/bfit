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
assert.equal(parentSeal,"5ad8223014d82b2edd14245066154d1c8e808b4c8ed9cf727ccf7d0dba16c2e1");
assert.equal(old.releaseAdmission,false);
assert.equal(old.entries.length,228);
const files=new Map(old.entries.map(entry=>{
  const bytes=read(join(root,entry.path));
  assert.equal(bytes.length,entry.bytes);
  assert.equal(hash(bytes),entry.sha256);
  return [entry.path,bytes];
}));
assert.equal(files.size,228);
const worker=files.get("install-worker.js").toString(),first=worker.split("\n")[0];
assert(first.startsWith("const COHORT=")&&first.endsWith(";"));
const parent=JSON.parse(first.slice("const COHORT=".length,-1));
assert.equal(parent.id,"df533d84abea509a6a0e6903193144772f16c67cc4e384daf86801b916303380");
assert.equal(parent.entries.length,173);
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
assert(dashboardAfter.includes("bfitNextWorkout") && dashboardAfter.includes("authority.projectGuestShellRows(snapshot)"),"Today must retain the current guest workout entry and progress projection");
files.set("app/training-dashboard.mjs",Buffer.from(dashboardAfter));
const additions=[];
// Historical isolated UI harness pre-dates the packaged library. Include the
// actual current repository catalog as a sealed, offline test dependency.
// This does not change the historical parent identity or release admission.
const catalogPath="exercise-library/catalog.json";
const catalogBytes=read(join(process.cwd(),catalogPath));
const catalog=JSON.parse(catalogBytes);
assert.equal(catalog.entries.length,264);
assert.equal(new Set(catalog.entries.map(entry=>entry.id)).size,264);
files.set(catalogPath,catalogBytes);
if(!parentPaths.includes(catalogPath))additions.push(catalogPath);
const uiReplacements=["app/import.html","app/import.mjs","app/programs.html","app/programs.mjs"];
const syncWorkoutModule=name=>{
  const path="shared/workout-import/"+name;
  files.set(path,read(join(process.cwd(),"technical/workout-import",name)));
  if(!parent.entries.some(entry=>entry.path===path)&&!additions.includes(path))additions.push(path);
};
for(const name of [
  "browser-personal-import.mjs","browser-file-intake.mjs","browser-xlsx-review-bridge.mjs","browser-docx-review-bridge.mjs",
  "browser-xlsx-reader.mjs","browser-docx-reader.mjs","browser-zip-reader.mjs",
  "assemble-review-draft.mjs","assemble-xlsx-review-draft.mjs","assemble-docx-review-draft.mjs","preview-delimited.mjs",
  "interpret-training-plan-xlsx.mjs","interpret-daily-column-training-plan-xlsx.mjs","interpret-ampm-workout-plan-xlsx.mjs",
  "interpret-weekly-matrix-xlsx.mjs","interpret-athlete-horizontal-xlsx.mjs","interpret-daily-plan-xlsx.mjs",
  "interpret-ethan-calendar-xlsx.mjs","interpret-legacy-merged-training-grid.mjs","interpret-paragraph-workout-docx.mjs",
  "training-plan-program-candidate.mjs","training-plan-prescription-review.mjs","training-plan-native-conversion-candidate.mjs",
  "training-plan-personal-program-candidate.mjs","training-plan-source-details.mjs","manual-workout-candidate.mjs","manual-grouping-candidate.mjs","manual-set-customization-candidate.mjs","personal-interval-timer.mjs","running-session-planner.mjs","quick-timer-ui.mjs",
  "program-contract-candidate.mjs","personal-records.mjs","personal-records-candidate.mjs","personal-store-adapter-candidate.mjs",
  "native-session-runner-candidate.mjs","personal-engine-runner-candidate.mjs","saved-program-runner.mjs",
  "workout-engine-contract.mjs","workout-engine-execution-candidate.mjs"
])syncWorkoutModule(name);
const engineRunnerPath="shared/workout-import/personal-engine-runner-candidate.mjs";
for(const path of uiReplacements){
  const sourcePath=path.replace("app/",".github/bfit-private-app/");
  files.set(path,read(join(process.cwd(),sourcePath)));
}
// Release-package guard: the assembled Personal runner must carry the same
// previous-performance context and prescription detail used by the reviewed UI.
// Historical values are references only; actual-result inputs remain user-entered.
const packagedPersonalRunner=files.get("app/programs.mjs").toString();
for(const [token,label] of [
  ["function priorAttemptsFor(data,program,session)","prior attempt lookup"],
  ["function previousEngineResult(item,attempts)","typed movement/set matching"],
  ["function previousNativeSet(movement,setIndex,attempts)","native movement/set matching"],
  ["Last time · ","previous-session label"],
  ["pendingEngineRecoverySeconds","shared runner recovery timer persistence"]
])assert(packagedPersonalRunner.includes(token),"Packaged Personal runner is missing "+label);
assert.match(packagedPersonalRunner,/input\.placeholder="Target: "\+formatEngineQuantity\(target\)/,
  "Previous results must not prefill today's typed actual-result input");
assert.match(files.get("app/programs.html").toString(),/\.previous-performance/,
  "Packaged Personal runner must include the mobile previous-performance treatment");
assert(files.get("app/programs.html").toString().includes('href="./index.html#train"'),
  "Candidate My Workouts page must return to the Train gateway");
const packagedSnapshotValidatorPath="shared/workout-import/guest-authority-snapshot-validator.mjs";
files.set(packagedSnapshotValidatorPath,read(join(process.cwd(),"technical/workout-import/guest-authority-snapshot-validator.mjs")));
const nativeReviewPath="app/native-recovery-review.mjs";
let nativeReviewSource=files.get(nativeReviewPath).toString();
const productionOriginGuard='location.origin==="https://bfit-app.trainwithbfit.workers.dev"';
const rehearsalOriginGuard='location.origin==="https://bfit-host-rehearsal.trainwithbfit.workers.dev"';
if(nativeReviewSource.includes(productionOriginGuard)&&!nativeReviewSource.includes(rehearsalOriginGuard)){
  nativeReviewSource=nativeReviewSource.replace(
    productionOriginGuard,
    '(location.origin==="https://bfit-app.trainwithbfit.workers.dev"||location.origin==="https://bfit-host-rehearsal.trainwithbfit.workers.dev")'
  );
}else{
  assert(nativeReviewSource.includes(rehearsalOriginGuard),"native review must support the isolated rehearsal origin");
}
const diagnosticValidatorImport='import {validateFixtureSnapshot} from "../runtime/common-transaction.fixture.mjs";\n';
const diagnosticValidationCall="validateFixtureSnapshot(snapshot);";
if(nativeReviewSource.includes(diagnosticValidatorImport)){
  assert(nativeReviewSource.includes(diagnosticValidationCall),"native reviewer diagnostic validation call must be found");
  nativeReviewSource=nativeReviewSource.replace(diagnosticValidatorImport,"");
  nativeReviewSource=nativeReviewSource.replace(diagnosticValidationCall,
    'if(!snapshot||snapshot.schema!==1||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<0||typeof snapshot.quarantined!=="boolean"||!Array.isArray(snapshot.rows)||snapshot.rows.length>10000||!snapshot.rows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==="string"&&typeof row[1]==="string"))throw Error("Native review snapshot envelope invalid");'
  );
}else{
  assert(!nativeReviewSource.includes(diagnosticValidationCall),"diagnostic validator call cannot remain without its import");
}
assert(!nativeReviewSource.includes("common-transaction.fixture.mjs"),"production native review must not import the diagnostic fixture");
files.set(nativeReviewPath,Buffer.from(nativeReviewSource));
const authorityPath="runtime/guest-record-authority.mjs";
const authoritySource=files.get(authorityPath).toString();
const sourceSnapshotValidatorImport="../technical/workout-import/guest-authority-snapshot-validator.mjs";
const packagedSnapshotValidatorImport="../shared/workout-import/guest-authority-snapshot-validator.mjs";
if(authoritySource.includes(sourceSnapshotValidatorImport)){
  files.set(authorityPath,Buffer.from(authoritySource.replace(sourceSnapshotValidatorImport,packagedSnapshotValidatorImport)));
}else{
  assert(authoritySource.includes(packagedSnapshotValidatorImport),"production authority must use the packaged semantic snapshot validator");
}

const rewiredPaths=[];
for(const [path,bytes] of files){
  if(path==="runtime/common-transaction.fixture.mjs"||path==="app/native-recovery-review.mjs")continue;
  const source=bytes.toString();
  const next=source
    .replaceAll("../runtime/common-transaction.fixture.mjs","../runtime/guest-record-authority.mjs")
    .replaceAll("./common-transaction.fixture.mjs","./guest-record-authority.mjs");
  if(next!==source){files.set(path,Buffer.from(next));rewiredPaths.push(path);}
}
const allowedRewiredPaths=[
  "app/combined-local-archive-ui.mjs","app/programs.mjs","app/shell.mjs",
  "app/training-dashboard.mjs","app/import.mjs","runtime/common-pistol-adapter.fixture.mjs",
  "runtime/routine-transaction-runtime.mjs","runtime/pistol-action-recovery.fixture.mjs",
  "runtime/common-5k-lifecycle.fixture.mjs","runtime/common-safety-actions.mjs",
  "runtime/local-record-backup.fixture.mjs","runtime/native-snapshot-workout-runtime.mjs",
  "nutrition/full-session-preview.mjs"
];
assert(rewiredPaths.every(path=>allowedRewiredPaths.includes(path)),"only approved guest authority callers may be rewired");
const shellPath="app/shell.mjs";
let shellSource=files.get(shellPath).toString();
const learnDownload='const download=el("a","Manage educational downloads");download.className="action";download.href="../offline/pilot.html";intro.append(download);';
const moreDownload='const readingLink=el("a","Manage educational downloads");readingLink.className="action";readingLink.href="../offline/pilot.html";offline.append(readingLink);';
const oldOfflineCopy='Prepare training files or selected educational guides before losing your connection. Download management for training needs a connection.';
if(shellSource.includes(learnDownload))shellSource=shellSource.replace(learnDownload,'intro.append(el("p","Reading copies are included with the BFit training download. Verify the download before going offline; workout records are separate."));');
else assert(shellSource.includes("Reading copies are included with the BFit training download."),"Learn tab must retain the reviewed offline reading guidance");
if(shellSource.includes(moreDownload))shellSource=shellSource.replace(moreDownload,'offline.append(el("p","Reading copies are included with the BFit training download. Separate educational downloads are not part of this beta."));');
else assert(shellSource.includes("Separate educational downloads are not part of this beta."),"More tab must retain the reviewed download guidance");
if(shellSource.includes(oldOfflineCopy))shellSource=shellSource.replace(oldOfflineCopy,"Prepare BFit training and reading resources before losing your connection. Downloading and updates require a connection.");
else assert(shellSource.includes("Prepare BFit training and reading resources before losing your connection."),"Offline guidance must use the current beta copy");
assert(!shellSource.includes("../offline/pilot.html"),"Public app navigation must not link to the development-only educational download pilot");
files.set(shellPath,Buffer.from(shellSource));
const downloadHtmlPath="install/download.html";
let downloadHtml=files.get(downloadHtmlPath).toString();
const oldEducationCopy='<p>Training and educational guides are separate downloads. You can choose which educational guides to save.</p><p><a href="/bfit/app/offline/pilot.html">Manage educational downloads</a></p>';
if(downloadHtml.includes(oldEducationCopy))downloadHtml=downloadHtml.replace(oldEducationCopy,'<p><strong>Beta feature:</strong> Download and verify BFit training and reading resources on this device before relying on offline access. Your saved workout and Nutrition records are stored separately.</p><p><a href="https://vtrackstar.github.io/bfit/">Open the Training Hub</a> while connected.</p>');
else assert(downloadHtml.includes("Download and verify BFit training and reading resources"),"Training download page must retain current offline guidance");
assert(!downloadHtml.includes("/bfit/app/offline/pilot.html"),"Training download page must not link to the development-only educational download pilot");
files.set(downloadHtmlPath,Buffer.from(downloadHtml));
const managerPath="install/download.mjs";
let managerSource=files.get(managerPath).toString();
const managerComment="// Network-only management rehearsal outside training worker scope.";
if(managerSource.includes(managerComment)){
  managerSource=managerSource.replace(managerComment,"// Closed-beta, network-only download manager. No personal storage access, automatic registration, deletion or force activation.");
}else{
  // The deployed manager's implementation can evolve without changing this
  // qualification. Enforce the actual boundary, not a comment's exact wording.
  assert(!/\\bindexedDB\\b|bfit-guest-records-v1|bfit-personal-programs-v1|bfit-personal-session-history-v1/.test(managerSource),
    "Download manager must not access personal training storage");
}
files.set(managerPath,Buffer.from(managerSource));
const workerPath="install-worker.js";
let workerSource=files.get(workerPath).toString();
const workerComment=workerSource.match(/^\/\/ .*offline training cohort worker.*(?:\r?\n)(\/\/ .*no record access.*no runtime response caching.*)$/im);
assert(workerComment,
  "offline worker must retain its reviewed no-record-access and no-runtime-cache safety comment");
workerSource=workerSource.replace(workerComment[0],
  "// Guest-only offline training cohort worker. Explicit user-triggered registration only.\n"+workerComment[1]);
files.set(workerPath,Buffer.from(workerSource));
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
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-training-plan-xlsx.mjs"),"Training Plan interpreter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/interpret-daily-column-training-plan-xlsx.mjs"),"Daily-column Training Plan adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-program-candidate.mjs"),"Training Plan review-only mapping adapter must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-prescription-review.mjs"),"Training Plan prescription review must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-native-conversion-candidate.mjs"),"Training Plan native conversion candidate must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-personal-program-candidate.mjs"),"Training Plan Personal program bridge must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/training-plan-source-details.mjs"),"Training Plan source-details renderer must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/manual-workout-candidate.mjs"),"Single-workout builder contract must be included in offline cohort");
assert(cohort.entries.some(entry=>entry.path==="shared/workout-import/manual-grouping-candidate.mjs"),"Manual grouping module must be included offline");
assert(cohort.entries.some(entry=>entry.path===catalogPath),"Actual exercise catalog must be in the offline test package");
assert(cohort.entries.some(entry=>entry.path===engineRunnerPath),"Personal shared-engine runner must be included in the offline cohort");
const personalProgramsSource=files.get("app/programs.mjs").toString();
assert(personalProgramsSource.includes("renderEngineRunner")&&personalProgramsSource.includes("recordPersonalEngineResult"),
  "Packaged Personal workout screen must include the typed shared-engine runner");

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
const dashboardSource=files.get("app/training-dashboard.mjs").toString();
assert(dashboardSource.includes("bfitNextWorkout")&&dashboardSource.includes("projectGuestShellRows"),"Current Today dashboard must already contain the guest workout entry and supported progress projection");
const requiredChanged=[
  "app/shell.mjs","app/index.html","app/import.html","app/programs.html","app/programs.mjs",
  "install-worker.js","install/download-info.json"
];
const missingRequiredChanged=requiredChanged.filter(path=>!changed.some(entry=>entry.path===path));
assert.deepEqual(missingRequiredChanged,[],"approved workout UI/offline files did not change: "+JSON.stringify(missingRequiredChanged));
const allowedChanged=new Set([
  ...requiredChanged,...allowedRewiredPaths,
  ...paths.filter(path=>path.startsWith("shared/workout-import/")),
  "runtime/guest-record-authority.mjs","shared/workout-import/guest-authority-snapshot-validator.mjs",
  "app/native-recovery-review.mjs",catalogPath
]);
const disallowedChanged=changed.filter(entry=>!allowedChanged.has(entry.path)).map(entry=>entry.path);
assert.equal(disallowedChanged.length,0,"private candidate changed files outside the UI/authority allowlist: "+JSON.stringify(disallowedChanged));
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
    "Typed strength, sprint, jump, isometric, mobility and conditioning work uses the shared-engine runner and writes typed results into the existing Personal history record.",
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
