// Build a loopback-only, fictional assembled app. Never write to the source checkout or deploy this tree.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {buildReading} from "./assembled-reading-builder.mjs";
import {buildNativeRecoveryReview} from "./assembled-native-recovery-builder.mjs";
import {packageLocalRuntime,inventoryLocalPackage} from "./local-first-package.mjs";
import {buildOfflineReading} from "./assembled-reading-offline.mjs";
import {transformStrengthReassessmentUI} from "./native-strength-reassessment-transform.mjs";
import {transformSnapshotAutosaveUI} from "./native-snapshot-autosave-transform.mjs";
import {transformRecoveryUI} from "./pistol-recovery-ui-transform.mjs";
import {transform5KTransactionUI} from "./native-5k-transaction-ui-transform.mjs";
const main="main-source",paid="paid-source",run="5k-source",out="app-assembled",dir="technical/native-reliability";
const lean=process.env.BFIT_LOCAL_FIRST==="1";
const git=(root,...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const pins={ [main]:"3e362b0f249f19289d5961ad3470bce748d1e4c9",[paid]:"d7a55643a0b75eaac5685b8ae6ece1a5fbcaed63",[run]:"04660120a742fec25543dc5a8e0d53f3d0926110"};
for(const [root,sha] of Object.entries(pins))assert.equal(git(root,"rev-parse","HEAD"),sha);
const files={
 "milestones/first-push-up/index.html":"dc8ed026b9191034f28d6eaa20ffa62e96c96071",
 "milestones/first-pull-up/index.html":"782eed8f2415d09ad2e2a54d98227e1733bc9561",
 "milestones/first-pistol-squat/index.html":"05c7b4a70b7bff9f1c68c36d3fd22f046f5767ed",
 "milestones/first-pistol-squat/guide-preview.js":"2b8e305251c4e87698cc955b1baa0b2d66a10074",
 "milestones/first-5k/index.html":"defe9bddc936f0b6a59f3ccdefa6566462f8a47d",
 "milestones/first-5k/workout.js":"85de9f5035ce7b5990439f45c0ce6d9a5242cb07",
 "shared/guide-navigation.js":"87ac0a58c091b62f49e558962757194b93d5001e",
 "shared/safety-ledger.js":"c248702c351b7c883d5daea35eed4e2417f894e4"
};
for(const [path,sha] of Object.entries(files))assert.equal(git(main,"hash-object",path),sha,path);
assert.equal(git(paid,"hash-object","shared/safety-ledger.js"),"d057eff304eadd830d0c6828a9632b778447e73f");
assert.equal(git(run,"hash-object","milestones/first-5k/workout.js"),"daf6b3b6d2384020c418ef046276575fc399b500");
assert(!existsSync(out),"Refuse to replace an existing generated tree");
mkdirSync(out);
// Do not package unconverted training guides alongside the new authority.
if(lean){
 // The four native entry pages are generated below. Reading builder supplies its own pinned
 // dependencies and offline builder supplies the reviewed workbook. Copy only the remaining
 // native runtime dependencies explicitly observed in the pinned sources.
 const support={
 "milestones/first-pistol-squat/engine.js":"d767f270ab2d55462d60f1517b3656f98d24e06c",
 "milestones/first-pistol-squat/adaptive-state.js":"9c0b5eee445713c0c4dbdec50d8d7c8dde261537",
 "milestones/first-pistol-squat/journal.js":"36b8278688925f416a2b2921b560ffcebabdf285",
 "milestones/first-pistol-squat/reference-preview.js":"02572a3545d1c2b7d3462339852a7caa8521ef3c",
 "milestones/first-5k/browser-engine.js":"a3a4cd354b71dfc71aa1ea3bb0df2bff1db9322e",
 "milestones/first-5k/workout.css":"224c82b350867b2054f8d261bb6e6393dc5483c8",
 "shared/running-calculator.js":"52da41ce5d9066f5916b3e0d6d0b601c819ca03c",
 "shared/free-guide-book.css":"dafad13d899546a4ad800a15db8958f6e9181186"
 };
 for(const [path,sha] of Object.entries(support)){
  assert.equal(git(main,"hash-object",path),sha,path);
  mkdirSync(dirname(out+"/"+path),{recursive:true});
  writeFileSync(out+"/"+path,readFileSync(main+"/"+path));
 }
}else{
 for(const path of ["shared","assets","exercise-library","milestones/first-push-up","milestones/first-pull-up","milestones/first-pistol-squat","milestones/first-5k"]){if(existsSync(main+"/"+path)){mkdirSync(dirname(out+"/"+path),{recursive:true});cpSync(main+"/"+path,out+"/"+path,{recursive:true,errorOnExist:true});}}
}
const put=(path,text)=>{mkdirSync(dirname(out+"/"+path),{recursive:true});writeFileSync(out+"/"+path,text);};
const addNav=html=>{assert(html.includes("<body"));return html.replace(/<body[^>]*>/,m=>m+'<nav aria-label="Fictional app navigation" style="padding:12px;border-bottom:1px solid currentColor"><a data-diagnostic="true" href="../../app/index.html">Back to BFit app</a> · Local fictional diagnostic only</nav>');};
const rows=[];
for(const [guide,key] of [["first-push-up","bfit-first-pushup-v1"],["first-pull-up","bfit-first-pullup-v1"]]){
 const path="milestones/"+guide+"/index.html",raw=readFileSync(main+"/"+path,"utf8"),push=guide==="first-push-up";
 const line=raw.split("\n").find(s=>s.startsWith(push?"function fresh(){":"const fresh=()=>"));
 assert(line,"Exact native empty state declaration");
 const fresh=new Function(line+"\nreturn fresh();")();
 assert.equal(fresh.profile,null);assert.equal(fresh.history.length,0);
 rows.push([key,JSON.stringify(fresh)]);
 const t=transformSnapshotAutosaveUI(raw,guide,{base:transformStrengthReassessmentUI});
 const anchor="if(x.dataset.diagnostic==='true')return;";
 assert.equal(t.controller.split(anchor).length,2);
 const controller=t.controller.replace(anchor,"if(x.dataset.diagnostic==='true'||x.dataset.bfitLocalBack==='true'&&x.getAttribute('href')==='#')return;");
 new Function(controller);
 put(path,addNav(t.html));put("milestones/"+guide+"/native-transaction-controller.js",controller);
}
const pistol="milestones/first-pistol-squat/";
const pistolController=transformRecoveryUI(readFileSync(main+"/"+pistol+"guide-preview.js","utf8"),{calendar:true});new Function(pistolController);
put(pistol+"guide-preview.js",pistolController);put(pistol+"index.html",addNav(readFileSync(main+"/"+pistol+"index.html","utf8")));
const runPath="milestones/first-5k/";
// PR121 released all nine save/restore safeguard groups from the candidate to main.
// The only admitted source difference is the existing optional preview formatting.
const publishedRun=readFileSync(main+"/"+runPath+"workout.js","utf8"),candidateRun=readFileSync(run+"/"+runPath+"workout.js","utf8");
const previewStart=candidateRun.indexOf("// Presentation only: collapse consecutive"),previewEnd=candidateRun.indexOf("function paintTimer(){",previewStart);
assert(previewStart>=0&&previewEnd>previewStart,"Expected presentation-only helper");
const previewHelper=candidateRun.slice(previewStart,previewEnd);
assert.equal(candidateRun.split(previewHelper).length,2);
const previewCall='$("workoutPreview").textContent=describeWorkoutPreview(a)';
assert.equal(candidateRun.split(previewCall).length,2);
assert.equal(candidateRun.replace(previewHelper,"").replace(previewCall,'$("workoutPreview").textContent=describeWorkout(a)'),publishedRun,"Published and app 5K source must match outside pinned preview helper");
const runController=transform5KTransactionUI(candidateRun,{enableMeasurement:true,enableOwnerReview:true,enableReturn:true});new Function(runController);
put(runPath+"workout.js",runController);put(runPath+"index.html",addNav(readFileSync(main+"/"+runPath+"index.html","utf8")));
put("shared/safety-ledger.js",readFileSync(paid+"/shared/safety-ledger.js","utf8"));
put("app/empty-records.json",JSON.stringify(rows));
const shell=readFileSync(dir+"/assembled-app-shell.html.txt","utf8");
put("app/index.html",lean?shell.replace('<html lang="en">','<html lang="en" data-bfit-launch="local-first">').replace("Local fictional integration · not a customer application","Local-first launch candidate · fictional diagnostic only"):shell);
put("app/shell.mjs",readFileSync(dir+"/assembled-app-shell.mjs","utf8"));
const sharedAppStyle=readFileSync(dir+"/assembled-app-shell.html.txt","utf8").match(/<style>[\s\S]*?<\/style>/)?.[0];assert(sharedAppStyle);
if(!lean){
put("app/personalized.html",readFileSync(dir+"/assembled-app-personalized.html.txt","utf8").replace("<!-- SHARED_APP_STYLE -->",sharedAppStyle));
put("app/personalized.mjs",readFileSync(dir+"/assembled-app-personalized.mjs","utf8"));
put("app/video-review.html",readFileSync(dir+"/assembled-app-video.html.txt","utf8").replace("<!-- SHARED_APP_STYLE -->",sharedAppStyle));
put("app/video-review.mjs",readFileSync(dir+"/assembled-app-video.mjs","utf8"));
put("app/coaching.html",readFileSync(dir+"/assembled-app-coaching.html.txt","utf8").replace("<!-- SHARED_APP_STYLE -->",sharedAppStyle));
put("app/coaching.mjs",readFileSync(dir+"/assembled-app-coaching.mjs","utf8"));
}
put("app/reading-boundary.js",readFileSync(dir+"/assembled-reading-boundary.js","utf8"));
buildReading(main,out);
buildOfflineReading(main,out);
put("app/source-manifest.json",JSON.stringify({pins,files,scope:lean?"fictional local-first candidate only":"fictional local integration only",releaseAdmission:false},null,2));
if(lean){packageLocalRuntime(out,dir);buildNativeRecoveryReview(main,out);inventoryLocalPackage(out);}
console.log(JSON.stringify({assembled:resolve(out),guides:4,initialRows:rows.length,localFirst:lean,releaseAdmission:false}));
