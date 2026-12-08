// Private consolidated package, not production authority. Preserve original intermediate builds.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,cpSync,existsSync,mkdirSync,readdirSync,lstatSync} from "node:fs";
import {join,dirname,relative,posix} from "node:path";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
const root="consolidated-app-audit",source="transactional-all-routines-rehearsal";
assert(!existsSync(root));cpSync(source,root,{recursive:true,errorOnExist:true});
const put=(path,raw)=>{mkdirSync(dirname(join(root,path)),{recursive:true});writeFileSync(join(root,path),raw);};
const get=path=>readFileSync(join(root,path),"utf8");
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,b);};
// These exact dependencies previously came from the test server's main-source fallback.
for(const path of ["shared/manual-safety.js","guides/conditioning/style.css"]){assert(existsSync(join("main-source",path)));put(path,readFileSync(join("main-source",path)));}
const routines=[
 ["build-glutes","Build Your Glutes","guides/build-your-glutes/index.html"],
 ["build-mobility","Build Your Mobility","guides/build-your-mobility/index.html"],
 ["build-conditioning","Build Your Conditioning","guides/build-your-conditioning/index.html"],
 ["keep-moving","Keep Moving 50+","guides/50-plus/activities/index.html"],
 ["weekend-warrior","Weekend Warrior","guides/weekend-warrior/index.html"]
];
let shell=get("app/shell.mjs");
// Immutable cohort seed: normal fetch is service-worker interceptable in
// Firefox; explicit no-store bypassed the worker in disconnected CI.
// Worker verifies exact bytes, server no-store remains independent, and
// initializeAuthority still checks emptiness and native seed semantics.
shell=replace(shell,'fetch("empty-records.json",{cache:"no-store"})','fetch("empty-records.json")');
shell=replace(shell,'const tabs=["Today","Train","Progress","Learn","More"];','const tabs=["Today","Train","Progress","Learn","More"];\nconst routineRoutes='+JSON.stringify(routines)+';');
shell=replace(shell,'if(lean&&selected==="More"){','if(lean&&selected==="More"){\n  const records=card("Safety and existing training","Review safety restrictions or prepare a protected copy of older website records. These private tools do not activate imported training.");external(records,"Review safety records","./safety-center.html");external(records,"Review existing training records","./migration.html");');
shell=replace(shell,'if(selected==="Train"&&lean){const s=card("Personalized programs"', 'if(selected==="Train"&&lean){for(const [id,title,path] of routineRoutes){const q=safety(id),s=card(title,!q.ok?"Safety record needs review.":q.blocked?"Training paused — review the originating safety concern.":"Open your routine to build or review your training.");if(!q.ok||q.blocked)s.classList.add("warning");external(s,"Open "+title,"../"+path);}const s=card("Personalized programs"');
shell=replace(shell,'if(lean){action(s,"Browse educational resources"','if(lean){external(s,"Review existing training records","./migration.html");action(s,"Browse educational resources"');

 // Context-specific edits in the private consolidated app only. Diagnostic
 // labels elsewhere remain exact for release evidence; no programming edits.
 const copyEdits=[["Pinned educational reference","Learn the basics, then explore the examples at your own pace."],["Initialize fictional app records","Start saving workouts on this device"],["Fictional records initialized.","You can now save sample workouts on this device."],["Confirmed records unavailable","Your saved workouts are unavailable"],["No confirmed starting record","No starting check saved yet"],["Native journal available — open guide to review","Your Pistol Squat records are saved. Open the guide to review them."],["Native training record available","Your training history is saved"],["Create checked evidence file","Download a copy of your saved records"],["Review a checked evidence file (no import)","Check a saved file (does not replace your records)"],["Review a previous evidence file","Check a previously saved file"],["Check browser storage","Check how your browser saves records"],["Storage needs review: ","Your saved records need checking: "],["Confirmed training records","Your saved training"],["Do not replace or clear existing records. Initialize only this empty fictional diagnostic authority.","Keep your existing records. Check them before starting again."],["Choose training when you are ready. No account, payment or personal profile is required to set up local records.","Start saving sample workouts in this private test app when you are ready. You can read the guides first without setting anything up."]];
 for(const [old,next] of copyEdits)shell=replace(shell,old,next);
 const routineCopy={"build-glutes":"Build strength in your glutes and legs with a guided gym routine.","build-mobility":"Choose a movement or a short whole-body routine. Start with a comfortable version.","build-conditioning":"Build stamina or recover between efforts using an activity you already know.","keep-moving":"Choose manageable strength, balance and everyday movement for adults 50 and older.","weekend-warrior":"Fit short strength and cardio sessions around a busy week."};
 shell=replace(shell,'const routineRoutes='+JSON.stringify(routines)+';','const routineRoutes='+JSON.stringify(routines)+';\nconst routineCopy='+JSON.stringify(routineCopy)+';');
 shell=replace(shell,'"Open your routine to build or review your training."','routineCopy[id]');
 shell=replace(shell,'if(selected==="Today")card("Choose or review your training"', 'if(selected==="Train"&&lean){const start=card("What would you like to work on?","Choose one guide that fits your goal. You can read the instructions before starting; you do not need to do every program.");action(start,"Read a guide first",()=>navigate("Learn"),true);}\n  if(selected==="Today")card("Choose or review your training"');
// Extend evidence export/review only in the nine-routine rehearsal. Earlier
// four-guide and production-boundary candidates retain their exact scope.
const backupPath="runtime/local-record-backup.fixture.mjs";
let backup=get(backupPath);
const routineKeys=["bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
backup=replace(backup,'const LIMIT=32*1024*1024;','const LIMIT=32*1024*1024;\nconst routineKeys='+JSON.stringify(routineKeys)+';');
backup=replace(backup,'!(/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(k)||[','!(/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(k)||routineKeys.includes(k)||[');
backup=replace(backup,'if(!record||typeof record!=="object"||Array.isArray(record))','if(!record||typeof record!=="object"||(Array.isArray(record)&&k!=="bfit-mobility-draft-v1"))');
backup=replace(backup,'const nativeRecordCount=s.rows.filter(([k])=>nativeKeys.includes(k)).length;','const nativeRecordCount=s.rows.filter(([k])=>nativeKeys.includes(k)).length;\n const routineRecordCount=s.rows.filter(([k])=>routineKeys.includes(k)).length;');
backup=replace(backup,'recordCount:s.rows.length,nativeRecordCount,','recordCount:s.rows.length,nativeRecordCount,routineRecordCount,');
backup=replace(backup,'const native=reviewNativeSnapshot(snapshot),current=await inspectFixture(idb);','const native=reviewNativeSnapshot(snapshot),current=await inspectFixture(idb);\n const {reviewRoutineSemantics}=await import("../app/routine-record-review.mjs");\n const routines=reviewRoutineSemantics(snapshot);');
backup=replace(backup,'||native.attempt==="invalid";','||native.attempt==="invalid"||routines.records.some(r=>r.semanticStatus==="manual-review-required");');
backup=replace(backup,'return {digest,native,disposition:','return {digest,native,routines,disposition:');
backup=replace(backup,'if(digest!==reviewDigest)throw Error("Evidence changed; review again");','if(digest!==reviewDigest)throw Error("Evidence changed; review again");\n if(snapshot.rows.some(([k])=>routineKeys.includes(k)))throw Error("Routine evidence requires separate native restore qualification; no staging");');
// A protected cross-device copy is distinct from both migration and activation.
// Retain the original source baseline in the quarantined snapshot; never
// rebind that evidence to the destination or permit writes against it.
backup+=`
export async function stageProtectedBackup(idb,file,{confirmed=false,reviewDigest}={}){
 origin();
 if(confirmed!==true||!/^[a-f0-9]{64}$/.test(reviewDigest||""))throw Error("Explicit matching review required");
 const {snapshot,digest}=await parseBackup(file);
 if(digest!==reviewDigest)throw Error("Evidence changed; review again");
 const review=await reviewNativeBackup(idb,file);
 if(review.digest!==digest||review.disposition==="invalid-native-evidence")throw Error("Native evidence requires review");
 if(review.disposition!=="archive-review-only")throw Error("Existing destination; no replacement");
 const {stageProtectedArchive}=await import("./common-transaction.fixture.mjs");
 return stageProtectedArchive(idb,snapshot,{confirmed:true});
}
`;
put(backupPath,backup);
execFileSync(process.execPath,["--check",join(root,backupPath)],{stdio:"inherit"});
shell=replace(shell,'+" training records pass native checks.")+" No records changed. Restore and training authorization are unavailable."','+" milestone records pass native checks; "+native.routines.records.filter(r=>r.semanticStatus==="semantic-checks-passed").length+" routine records pass preliminary meaning checks (not restore validation).")+" No records changed. Restore and training authorization are unavailable."');
// The shell and inspection paths must not advertise ready records if the
// legacy source changed while no app page was listening for storage events.
// This is detection and fail-closed quarantine, NOT stale writer exclusion.
const authorityPath="runtime/common-transaction.fixture.mjs";
let authority=get(authorityPath);
authority=replace(authority,'export async function inspectAuthority(idb){const result=await inspectUnwrapped(idb);if(result.status==="ready")watchLegacy(idb);return result;}','async function inspectObservedAuthority(idb){const result=await inspectUnwrapped(idb);if(result.status==="ready")watchLegacy(idb);return result;}');
authority=replace(authority,'export async function inspectShellFixture(idb){','async function inspectObservedShell(idb){');
authority=replace(authority,'return {status:projection.quarantined?"quarantined":"ready",projection};','return {status:projection.quarantined?"quarantined":"ready",projection,legacyMarker:current.rows.find(([k])=>k===BASELINE)?.[1]};');
authority+=`
async function observeRead(idb,result,marker){
 if(result.status!=="ready")return true;
 watchLegacy(idb);
 try{
  const expected=JSON.parse(marker),c=await capture();
  if(expected.version===1&&expected.sha256===c.sha256&&sameSource(c))return true;
 }catch{}
 // A mismatch is latched on the canonical record, never repaired by deleting
 // or overwriting old storage. If latching fails, do not expose ready status.
 try{await mutateUnwrapped(idb,{allowStaleSafety:true,decide:()=>({ok:false,quarantine:true,error:"Legacy records changed before read"})});}catch{}
 return false;
}
export async function inspectAuthority(idb){
 const result=await inspectObservedAuthority(idb);
 const marker=result.snapshot?.rows.find(([k])=>k===BASELINE)?.[1];
 if(await observeRead(idb,result,marker))return result;
 const next=await inspectUnwrapped(idb);
 return next.status==="quarantined"?next:{status:"unavailable",snapshot:null};
}
// Isolated archive operation. There is deliberately no corresponding
// activation method or path to clear quarantine.
export async function stageProtectedArchive(idb,snapshot,{confirmed=false}={}){
 if(confirmed!==true)fail("Explicit protected copy confirmation required");
 const source=valid(structuredClone(snapshot));
 if(source.revision===Number.MAX_SAFE_INTEGER)fail("Diagnostic revision exhausted");
 const c=await capture();
 if(c.bytes!=="[]"||!sameSource(c))fail("Existing website records; keep both files for review");
 const staged=valid({...source,revision:source.revision+1,quarantined:true});
 return run(idb,(current,os)=>{
  if(current!==undefined||!sameSource(c))fail("Destination conflict; no replacement");
  os.add(staged,KEY);
  return {status:"staged-protected-copy",revision:staged.revision,restoreAuthorized:false,trainingAuthorized:false};
 });
}
export async function inspectShellFixture(idb){
 const {legacyMarker,...result}=await inspectObservedShell(idb);
 if(await observeRead(idb,result,legacyMarker))return result;
 const {legacyMarker:ignored,...next}=await inspectObservedShell(idb);
 return next.status==="quarantined"?next:{status:"unavailable",projection:null};
}
`;
put(authorityPath,authority);
execFileSync(process.execPath,["--check",join(root,authorityPath)],{stdio:"inherit"});

// Expose only the verified protected-copy operation, not an active restore.
// Review and confirmation are separate, file and digest bound to this view.
shell=replace(shell,'file.onchange=async()=>{const epoch=viewEpoch,chosen=file.files?.[0];if(!chosen)return;file.disabled=true;',`const protectedPanel=el("fieldset"),protectedLegend=el("legend","Keep a protected copy"),protectedLabel=el("label"),protectedConsent=el("input");
  protectedConsent.type="checkbox";protectedLabel.append(protectedConsent,document.createTextNode(" I understand this copy is for review only and will not let me resume training. Keep my original file."));
  protectedPanel.append(protectedLegend,el("p","Only use this on a device without existing BFit records. This saves a protected copy, not an active training history."),protectedLabel);
  protectedPanel.hidden=true;data.append(protectedPanel);
  let reviewedFile=null,reviewedDigest=null,reviewEpoch=0;
  const saveProtected=action(protectedPanel,"Save protected copy on this device",async()=>{
   if(saveProtected.disabled||!reviewedFile||!protectedConsent.checked||reviewEpoch!==viewEpoch)return;
   const epoch=viewEpoch,chosen=reviewedFile,digest=reviewedDigest;
   saveProtected.disabled=true;file.disabled=true;protectedConsent.disabled=true;
   try{
    const {stageProtectedBackup}=await import("../runtime/local-record-backup.fixture.mjs");
    if(epoch!==viewEpoch)return;
    const result=await stageProtectedBackup(indexedDB,chosen,{confirmed:true,reviewDigest:digest});
    if(result.status!=="staged-protected-copy")throw Error("Protected copy not confirmed");
    if(epoch===viewEpoch){protectedPanel.hidden=true;reviewedFile=null;reviewedDigest=null;status.textContent="Protected copy saved. Keep your original file. Training is still unavailable.";}
   }catch{if(epoch===viewEpoch){protectedPanel.hidden=true;reviewedFile=null;reviewedDigest=null;status.textContent="Protected copy could not be confirmed. Keep your original file and check existing records before trying again.";}}
   finally{file.disabled=false;protectedConsent.disabled=false;protectedConsent.checked=false;}
  });
  saveProtected.disabled=true;protectedConsent.onchange=()=>{saveProtected.disabled=!protectedConsent.checked||!reviewedFile||reviewEpoch!==viewEpoch;};
  file.onchange=async()=>{const epoch=viewEpoch,chosen=file.files?.[0];protectedPanel.hidden=true;reviewedFile=null;reviewedDigest=null;protectedConsent.checked=false;saveProtected.disabled=true;if(!chosen)return;file.disabled=true;`);
shell=replace(shell,'if(epoch!==viewEpoch)return;status.textContent="Evidence revision "+r.revision','if(epoch!==viewEpoch)return;if(native.disposition==="archive-review-only"&&r.status==="destination-missing"&&native.digest===r.digest){reviewedFile=chosen;reviewedDigest=r.digest;reviewEpoch=epoch;protectedPanel.hidden=false;}status.textContent="Evidence revision "+r.revision');
shell=replace(shell,'Reviewing a file does not import it or restore training access.','Checking a file never changes your records. If this device is empty, you can separately choose to save a protected copy for review. It does not restore training access.');
put("app/shell.mjs",shell);
// Validate emitted code, not just this generator, before starting browser tests.
execFileSync(process.execPath,["--check",join(root,"app/shell.mjs")],{stdio:"inherit"});
const integrated=[...routines.map(x=>x[2]),"guides/50-plus/index.html","guides/50-plus/plan/index.html","guides/50-plus/progress/index.html"];
const educational=["guides/50-plus/example-week.html","guides/athleticism/example-week.html","guides/conditioning/example-week.html","guides/foundation/example-week.html","guides/gamer-fit/walkthrough.html","guides/mobility/example-week.html","guides/run-strong/example-week.html"];
for(const path of [...new Set([...integrated,...educational])]){
 let html=get(path);assert(/<main\b[^>]*>/.test(html));
 const relativeApp=posix.relative(posix.dirname(path),"app/index.html");
 html=html.replace(/<main\b[^>]*>/,tag=>tag+'<p class="bfit-app-return"><a href="'+relativeApp+(educational.includes(path)?'#learn':'#train')+'">Back to BFit app</a> · <a href="'+posix.relative(posix.dirname(path),"app/safety-center.html")+'">Review safety records</a></p>');
 put(path,html);
}
let migration=get("app/migration.html");migration=replace(migration,"</main>",'<p><a href="./index.html#more">Back to BFit app</a></p></main>');put("app/migration.html",migration);
// Pass 4 scoped presentation-only corrections. No native handlers,
// storage schema, safety decisions, educational source or public files change.
const appCss=`
@media screen {
html[data-bfit-launch="local-first"] input[type=file]::file-selector-button{min-height:44px;max-width:100%;font:inherit;white-space:normal;padding:.4rem .65rem;margin-inline-end:.5rem}
html[data-bfit-launch="local-first"] input[type=checkbox]{inline-size:24px;block-size:24px;vertical-align:middle;accent-color:var(--accent)}
html[data-bfit-launch="local-first"] fieldset{min-inline-size:0}
html[data-bfit-launch="local-first"] :is(input,button,a,summary):focus-visible{scroll-margin-block:1rem 6rem}
@media(min-width:761px){html[data-bfit-launch="local-first"] .navigation{position:static}}
html[data-bfit-launch="local-first"] section>.action{min-inline-size:0;min-block-size:48px;flex-shrink:0}
}
`;
const keepCss=`
@media screen{
body[data-page="activities"] .choice{min-height:48px;align-items:flex-start}
body[data-page="activities"] .choice input:is([type=checkbox],[type=radio]){inline-size:24px;block-size:24px;margin:3px 0 0;flex:0 0 24px}
body[data-page="activities"] .choice:focus-within{outline:3px solid var(--bfit-focus,#285b86);outline-offset:2px}
body[data-page="activities"] .choice span{min-width:0;overflow-wrap:anywhere}
body[data-page="activities"] .bfit-app-return a{display:inline-flex;align-items:center;min-height:44px;max-width:100%}
@media(max-width:760px){body[data-page="activities"] .top{position:static;backdrop-filter:none}body[data-page="activities"] .bfit-guide-switch{position:static;margin:8px 17px 0;white-space:normal;max-width:calc(100% - 34px)}}
}
`;
for(const [path,css] of [["app/index.html",appCss],["guides/50-plus/activities/index.html",keepCss]]){
 let html=get(path);assert.equal(html.split("</head>").length,2,path);
 put(path,html.replace("</head>",'<style id="bfit-pass4-local-accessibility">'+css+'</style></head>'));
}
// Beginner orientation is static and non-prescriptive. Existing native
// controls remain the source of truth; no new progression or readiness rule.
// Keep safety and existing-return state visible; don't invent a next workout.
const startingPaths=[
 ["guides/build-your-glutes/index.html","training-setup","Choose your week and workout","If this is your first visit, read the first-workout instructions before choosing a starting weight."],
 ["guides/build-your-mobility/index.html","setup","Choose your starting options","New to mobility? Keep the suggested general routine if it fits your needs."],
 ["guides/build-your-conditioning/index.html","plan","Review your starting workout options","Choose a familiar activity and answer the starting questions. If you have already saved a plan, review it before changing anything."],
 ["guides/50-plus/activities/index.html","start","Choose your starting point","Start with how active and steady you feel. Then choose the everyday activities that matter to you."],
 ["guides/weekend-warrior/index.html","training-setup","Review your training days","Choose days that fit your week. If you have already started, check your saved plan before changing it."],
 ["milestones/first-5k/index.html","startHere","Open my training","Use the starting check if you are new. If you have saved training, review your current workout and any recovery or safety messages."]
];
for(const [path,target,label,description] of startingPaths){
 let html=get(path);assert(new RegExp('id=["\x27]'+target+'["\x27]').test(html),path+" target missing");
 // Place after the main introductory heading's enclosing header/hero where
 // possible; not above a native safety alert, not inside a form.
 const panel='<aside class="bfit-starting-path" aria-label="Find your next step"><p><strong>Find your next step</strong> · '+description+'</p><a href="#'+target+'">'+label+'</a></aside>';
 const style='<style id="bfit-pass4-starting-path">@media screen{.bfit-starting-path{border:1px solid currentColor;border-radius:12px;padding:.75rem 1rem;margin:1rem 0;max-width:100%;overflow-wrap:anywhere}.bfit-starting-path p{margin:0 0 .35rem}.bfit-starting-path a{display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:3px;font-weight:700}.bfit-starting-path a:focus-visible{outline:3px solid currentColor;outline-offset:3px}}@media print{.bfit-starting-path{display:none}}</style>';
 // Use the existing app-return paragraph where present; otherwise locate
 // the main first header in 5K. Preserve all original content.
 if(path.startsWith("guides/")){
  const m=html.match(/<p class="bfit-app-return">[\s\S]*?<\/p>/);assert(m,path);
  html=replace(html,m[0],m[0]+panel);
 }else{
  const m=html.match(/<main\b[^>]*>[\s\S]*?<\/header>/);assert(m,path);html=replace(html,m[0],m[0]+panel);
 }
 put(path,replace(html,"</head>",style+"</head>"));
}
// Optional Pistol readiness observations retain exactly the same unchecked
// defaults and recordFields closure. Native details only; required setup,
// symptoms, reportBox and Record set remain visible, no automatic evidence.
const pistolPath="milestones/first-pistol-squat/guide-preview.js";
let pistol=get(pistolPath);
pistol=replace(pistol,'const g=group(parent,"Optional readiness observations — check only what actually happened");observations=', 'const d=el("details");add(d,el("summary","Optional readiness observations"));add(parent,d);const g=group(d,"Check only what actually happened");observations=');
put(pistolPath,pistol);new Function(pistol);
// Exact accessibility manual-review findings and larger native choice glyphs.
// Scope to the nine training entries and Keep Moving plan/progress, not reading.
for(const path of [...routines.map(x=>x[2]),"guides/50-plus/plan/index.html","guides/50-plus/progress/index.html","milestones/first-push-up/index.html","milestones/first-pull-up/index.html","milestones/first-pistol-squat/index.html","milestones/first-5k/index.html"]){
 let html=get(path);
 if(path==="milestones/first-pistol-squat/index.html")html=replace(html,'<div class="actions" aria-label="Choose your experience">','<div class="actions" role="group" aria-label="Choose your experience">');
 const extra=path==="guides/build-your-glutes/index.html"?'#note{color:#f7f7f4;background:#1b2832}':'';
 const css='<style id="bfit-pass4-workout-choices">@media screen{html body input:is([type=checkbox],[type=radio]){width:24px;height:24px;min-width:24px;min-height:24px;max-width:24px;flex-shrink:0;vertical-align:middle}html body label:has(>input:is([type=checkbox],[type=radio])){overflow-wrap:anywhere}html body .bfit-app-return a{display:inline-flex;align-items:center;min-height:44px;max-width:100%}html body details>summary{min-height:44px;box-sizing:border-box;padding-block:.5rem}'+extra+'}</style>';
 put(path,replace(html,"</head>",css+"</head>"));
}
// Shorten repeated instructional prose only. Retain original question labels,
// explicit symptom choices, safety handling and both progression inputs.
const mobilityPath="guides/build-your-mobility/transactional-routine.mjs";
let mobility=get(mobilityPath);
mobility=replace(mobility,"Reporting pain pauses this routine. Reporting uncertainty about symptoms also pauses other BFit guides that share this check in your browser. Your recorded practice stays available.","Pain pauses this routine. Uncertain symptoms also pause connected BFit guides in this browser. Your saved practice stays available.");
mobility=replace(mobility,"After you finish, tell me how the movement went. If you had pain or unusual instability, select that option even if you completed the exercise.","After practice: choose how it felt. Report pain or unusual instability even if you finished.");
put(mobilityPath,mobility);
execFileSync(process.execPath,["--check",join(root,mobilityPath)],{stdio:"inherit"});
// Pass 4 narrow reflow candidate. Preserve content, native controls, values,
// safety decisions, record authority and offline file inventory. Do not hide
// horizontal overflow: allow real wrapping and shrinkable layout tracks.
const narrowReflow = `
@media screen and (max-width:480px){
 body{overflow-wrap:anywhere}
 main,section,article,aside,fieldset,legend,header,nav,footer,form,details,summary{min-inline-size:0;max-inline-size:100%;box-sizing:border-box}
 :is(h1,h2,h3,h4,p,li,legend,label,summary){overflow-wrap:anywhere}
 :is(button,a,input:not([type=checkbox]):not([type=radio]),select,textarea){max-inline-size:100%;min-inline-size:0;box-sizing:border-box}
 :is(button,a,summary,label){white-space:normal;overflow-wrap:anywhere}
 :is(button,a,.bfit-starting-path,.bfit-app-return,.bfit-common-menu,.bfit-common-hub,.bfit-nav-chip,.bfit-nav-card){min-inline-size:0;max-inline-size:100%;box-sizing:border-box}
 :is(img,svg,video,iframe,canvas){max-inline-size:100%}
 :is(header,nav,.actions,.button-row,.top-in,.top-links,.page-moves,.bfit-app-return){flex-wrap:wrap}
 :is(header,nav,.actions,.button-row,.top-in,.top-links,.page-moves,.choice,.choices,.check,.tick)>*{min-inline-size:0;max-inline-size:100%}
 :is(.choice,.choices,.check,.tick) :is(input[type=checkbox],input[type=radio]){min-inline-size:24px;max-inline-size:24px;flex-shrink:0}
 :is(.row,.two,.repgrid,.grid,.form-grid,.hero,.page-nav,.choice-list,.position-diagrams){grid-template-columns:minmax(0,1fr)}
 :is(.row,.two,.repgrid,.grid,.form-grid,.hero,.page-nav,.choice-list,.position-diagrams)>*{min-inline-size:0;max-inline-size:100%}
 .bfit-starting-path a{white-space:normal;overflow-wrap:anywhere}
}
`;
const reflowRoutes=[
 ["guides/build-your-conditioning/index.html",`@media screen and (max-width:480px){header{position:static;align-items:flex-start}header nav{flex:1 1 100%}header .brand{flex-wrap:wrap;max-width:100%;overflow-wrap:anywhere}.layout{min-width:0}aside:not(.bfit-starting-path) nav{grid-template-columns:minmax(0,1fr)}.clock{overflow-wrap:anywhere}.table-scroll{min-width:0;max-width:100%}.calendar-row span:first-child{min-width:0}}`],
 ["guides/build-your-mobility/index.html",`@media screen and (max-width:480px){header{position:static;align-items:flex-start}header nav{flex:1 1 100%}header .brand{flex-wrap:wrap;max-width:100%;overflow-wrap:anywhere}.layout{min-width:0}aside:not(.bfit-starting-path) nav{grid-template-columns:minmax(0,1fr)}#existing{grid-template-columns:minmax(0,1fr)}}`],
 ["guides/50-plus/activities/index.html",`@media screen and (max-width:480px){.top-in,.top-links{min-width:0;max-width:100%}.page-nav a,.page-moves .btn{min-width:0;overflow-wrap:anywhere}.page-nav{grid-template-columns:minmax(0,1fr)}.form-field,.choice span,.bfit-guide-switch{min-width:0;max-width:100%;white-space:normal}}`],
 ["guides/weekend-warrior/index.html",`@media screen and (max-width:480px){.row{grid-template-columns:minmax(0,1fr)}.sound{margin-left:0;flex-wrap:wrap;max-width:100%}.clock,#upNext{overflow-wrap:anywhere}.prior{overflow-wrap:anywhere}}`],
 ["milestones/first-push-up/index.html",`@media screen and (max-width:480px){nav{flex-wrap:wrap;position:static}nav button{flex:1 1 min(100%,120px);min-width:0}.step>*:not(.num){min-width:0}.num{width:auto;min-width:32px;height:auto;min-height:32px}.tap-options label{min-width:0}.position-diagrams{grid-template-columns:minmax(0,1fr)}}`],
 ["milestones/first-pull-up/index.html",`@media screen and (max-width:480px){header{align-items:flex-start}nav{position:static}.choices label,.tick{min-width:0}.choices label>span,.tick>span{min-width:0;overflow-wrap:anywhere}.repgrid{grid-template-columns:minmax(0,1fr)}.timer>*{min-width:0;max-width:100%}}`],
 ["app/safety-center.html",`@media screen and (max-width:480px){main{max-width:100%;box-sizing:border-box}select{display:block;width:100%;min-width:0;max-width:100%}label,button{overflow-wrap:anywhere}h1{overflow-wrap:anywhere}}`]
];
for(const [path,extra] of reflowRoutes){
 const html=get(path);put(path,replace(html,"</head>",'<style id="bfit-pass4-narrow-reflow">'+narrowReflow+extra+'</style></head>'));
}
// Explicit readable placeholder as well as entered text; do not change the note.
const glutesNotePath="guides/build-your-glutes/index.html";
put(glutesNotePath,replace(get(glutesNotePath),"#note{color:#f7f7f4;background:#1b2832}","#note{color:#f7f7f4;background:#1b2832}#note::placeholder{color:#d9e2ea;opacity:1}"));

// Independently enumerate every file rather than inheriting a partial inventory.
function walk(dir){const result=[];for(const n of readdirSync(dir).sort()){const p=join(dir,n),st=lstatSync(p);assert(!st.isSymbolicLink(),p);if(st.isDirectory())result.push(...walk(p));else{assert(st.isFile(),p);result.push(relative(root,p));}}return result;}
const manifest="app/package-inventory.json",paths=walk(root).filter(p=>p!==manifest),set=new Set(paths);
const missing=[],externalRuntime=[],navigation=[];
const base="https://vtrackstar.github.io/bfit/app-rehearsal/";
// Repair only inventoried links. Keep general learning references in the app;
// don't send readers to an older, independently writable planner. Hub and
// coaching links explicitly leave the app for their existing public destinations.
const navRules=new Map([
 ["guides/50-plus/plan/index.html|guides/mobility/index.html","guides/mobility/example-week.html"],
 ["guides/build-your-glutes/index.html|guides/foundation/index.html","guides/foundation/example-week.html"],
 ["guides/weekend-warrior/index.html|guides/foundation/index.html","guides/foundation/example-week.html"],
 ["guides/build-your-mobility/index.html|","https://vtrackstar.github.io/bfit/"],
 ["guides/gamer-fit/walkthrough.html|","https://vtrackstar.github.io/bfit/"],
 ["guides/understanding-macros/index.html|","https://vtrackstar.github.io/bfit/"],
 ["guides/foundation/example-week.html|coaching/index.html","https://vtrackstar.github.io/bfit/coaching/"]
]);
const repairedNavigation=[];
for(const path of paths.filter(x=>x.endsWith(".html")&&!x.startsWith("offline/"))){
 const html=get(path);
 const patched=html.replace(/<a\b[^>]*\bhref\s*=\s*(["'])([^"']+)\1[^>]*>/gi,(tag,quote,raw)=>{
  if(raw.startsWith("#")||/^(mailto:|tel:|data:)/i.test(raw))return tag;
  const u=new URL(raw,base+path);if(!u.href.startsWith(base))return tag;
  const target=u.pathname.slice(new URL(base).pathname.length).replace(/\/$/,"/index.html");
  if(set.has(target))return tag;
  const dest=navRules.get(path+"|"+target);if(!dest)return tag;
  assert(dest.startsWith("https://")||set.has(dest),"Missing reviewed replacement: "+dest);
  const next=(dest.startsWith("https://")?dest:posix.relative(posix.dirname(path),dest))+u.search+u.hash;
  repairedNavigation.push({path,from:raw,to:next});
  return tag.replace(/(\bhref\s*=\s*)(["'])([^"']+)\2/i,(_,prefix,q)=>prefix+q+next+q);
 });
 if(patched!==html)put(path,patched);
}
for(const path of paths.filter(x=>x.endsWith(".html"))){
 const html=get(path);
 for(const m of html.matchAll(/<(script|link)\b[^>]*>/gi)){
  const tag=m[0],script=m[1].toLowerCase()==="script";if(!script&&!/\brel\s*=\s*["']stylesheet["']/i.test(tag))continue;
  const value=tag.match(script?/\bsrc\s*=\s*["']([^"']+)["']/i:/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];if(!value||value.startsWith("data:"))continue;
  const u=new URL(value,base+path);if(!u.href.startsWith(base)){externalRuntime.push({path,value});continue;}
  const target=u.pathname.slice(new URL(base).pathname.length);if(!set.has(target))missing.push({path,target});
 }
 if(!path.startsWith("offline/"))for(const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)){
  const raw=m[1];if(raw.startsWith("#")||/^(mailto:|tel:|data:)/i.test(raw))continue;
  const u=new URL(raw,base+path);if(u.href.startsWith(base)){const target=u.pathname.slice(new URL(base).pathname.length).replace(/\/$/,"/index.html");if(!set.has(target))navigation.push({path,target});}
 }
}
assert.deepEqual(missing,[],"Missing direct runtime dependency");assert.deepEqual(externalRuntime,[],"External runtime dependency");
assert.deepEqual(navigation,[],"Unresolved internal navigation in consolidated package");
const entries=paths.map(path=>{assert(!/(^|\/)(technical|private|secrets|credentials|node_modules|\.git)(\/|$)/i.test(path),path);assert(!/\.(pem|key|env|sqlite|zip)$/i.test(path),path);const b=readFileSync(join(root,path));return {path,bytes:b.length,gzipBytes:gzipSync(b).length,sha256:createHash("sha256").update(b).digest("hex")};});
const stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),gzipBytesEstimate:entries.reduce((n,e)=>n+e.gzipBytes,0),unresolvedNavigation:navigation.length};
put(manifest,JSON.stringify({scope:"private consolidated audit package; not production admission",releaseAdmission:false,stats,entries},null,2));

// Expand the private exact-route overlay to every integrated training entry
// and every known educational page that can record safety events.
// Keep the overlay outside the sealed app directory; never deploy it here.
const overlayRoot="consolidated-route-handoff-rehearsal";
assert(!existsSync(overlayRoot));
const pin="d0f04ab0e23e159d1c8d6f4cfcfda71531b00cca";
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd:"main-source",encoding:"utf8"}).trim(),pin);
const titles=new Map([...routines.map(x=>[x[2],x[1]]),["guides/50-plus/index.html","Keep Moving 50+"],["guides/50-plus/plan/index.html","Keep Moving 50+ plan"],["guides/50-plus/progress/index.html","Keep Moving 50+ progress"],["milestones/first-push-up/index.html","Your First Push-Up"],["milestones/first-pull-up/index.html","Your First Pull-Up"],["milestones/first-pistol-squat/index.html","Your First Pistol Squat"],["milestones/first-5k/index.html","Your First 5K"],...educational.map(p=>[p,"BFit educational guide"])]);
const handoffEntries=[];
for(const [path,title] of titles){
 assert(set.has(path)&&existsSync(join("main-source",path)),path);
 const aliases=["/bfit/"+path];
 if(path.endsWith("/index.html"))aliases.push("/bfit/"+path.slice(0,-"index.html".length));
 const canonical="/bfit/app-rehearsal/"+path;
 const old=readFileSync(join("main-source",path));
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+title+' | BFit</title><main><h1>'+title+'</h1><p>Open the shared BFit resource. Keep your original records.</p><p><a href="'+canonical+'">Open shared resource</a></p><p><a href="/bfit/app-rehearsal/app/migration.html">Review existing training records</a></p><p><a href="/bfit/">Back to Training Hub</a></p></main></html>';
 const out=join(overlayRoot,path);mkdirSync(dirname(out),{recursive:true});writeFileSync(out,html);
 handoffEntries.push({path,aliases,canonical,kind:educational.includes(path)?"education-safety":"training",sourceSha256:createHash("sha256").update(old).digest("hex"),replacementSha256:createHash("sha256").update(html).digest("hex")});
}
assert.equal(handoffEntries.length,19);
assert.equal(new Set(handoffEntries.flatMap(e=>e.aliases)).size,31);
writeFileSync(join(overlayRoot,"transition.json"),JSON.stringify({source:pin,packageInventorySha256:createHash("sha256").update(readFileSync(join(root,manifest))).digest("hex"),entries:handoffEntries,legacyWriterExclusionProven:false,deploy:false,releaseAdmission:false},null,2));
console.log(JSON.stringify({scope:"complete known consolidated entry overlay; not old-code retirement",entries:handoffEntries.length,aliases:31,releaseAdmission:false}));
writeFileSync("consolidated-app-navigation-audit.json",JSON.stringify({missing,externalRuntime,navigation,repairedNavigation,stats,releaseAdmission:false},null,2));
console.log(JSON.stringify({scope:"consolidated exact-file inventory and direct runtime audit",...stats,releaseAdmission:false}));
console.log("REPAIRED NAVIGATION "+JSON.stringify(repairedNavigation));
console.log("UNRESOLVED NAVIGATION "+JSON.stringify(navigation.slice(0,50)));
