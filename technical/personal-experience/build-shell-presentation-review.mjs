// Deterministic non-admitting successor for private presentation review.
// Only explicitly reviewed shell/workflow presentation seams and derived cache metadata may change.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync,lstatSync,readdirSync} from "node:fs";
import {resolve,join,dirname,sep} from "node:path";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {presentWorkouts,presentImport,presentRunner,presentNutritionDiary} from "./workflow-presentation.mjs";
import {presentEntryWorker} from "./welcome-worker-evidence.mjs";
const [parentArg,outArg]=process.argv.slice(2);assert(parentArg&&outArg);
const parent=resolve(parentArg),out=resolve(outArg);
assert(parent!==out&&!out.startsWith(parent+sep)&&!parent.startsWith(out+sep)&&!existsSync(out));
const hash=b=>createHash("sha256").update(b).digest("hex");
const INV="app/package-inventory.json",INDEX="app/index.html",WORKER="install-worker.js",INFO="install/download-info.json";
const parentSeal="059a0aa5387757deaaba33940a3e387dd977111fa4aeb6ff17544665ac91a782";
const cohortId="cb78c99c4bdd98458596b6f6db85c9c2463a0561e772f0ed1614f1bfe9a78467";
const raw=read(join(parent,INV));assert.equal(hash(raw),parentSeal);
const manifest=JSON.parse(raw);assert.equal(manifest.releaseAdmission,false);assert.equal(manifest.localBetaAdmission,true);
assert.equal(manifest.entries.length,241);
const safe=p=>typeof p==="string"&&p.split("/").every(part=>/^[A-Za-z0-9_.-]+$/.test(part)&&part!=="."&&part!=="..");
const files=new Map(),prior=new Map();
for(const row of manifest.entries){
 assert(safe(row.path)&&!files.has(row.path)&&row.path!==INV);
 const p=join(parent,row.path),st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink());
 const bytes=read(p);assert.equal(bytes.length,row.bytes);assert.equal(hash(bytes),row.sha256);
 files.set(row.path,bytes);prior.set(row.path,row);
}
const walk=(root,relative="")=>readdirSync(join(root,relative),{withFileTypes:true}).flatMap(e=>{const p=relative?relative+"/"+e.name:e.name;assert(safe(p)&&!e.isSymbolicLink());return e.isDirectory()?walk(root,p):(assert(e.isFile()),[p]);});
assert.deepEqual(new Set(walk(parent)),new Set([...files.keys(),INV]));
assert.deepEqual(manifest.stats,{files:241,bytes:[...files.values()].reduce((n,b)=>n+b.length,0)});
const worker=files.get(WORKER).toString(),line=worker.split("\n")[0];assert(line.startsWith("const COHORT=")&&line.endsWith(";"));
const cohort=JSON.parse(line.slice("const COHORT=".length,-1));assert.equal(cohort.id,cohortId);assert.equal(hash(JSON.stringify(cohort.entries)),cohortId);
assert.equal(cohort.entries.length,186);assert.equal(new Set(cohort.entries.map(e=>e.path)).size,186);
for(const e of cohort.entries)assert.deepEqual(e,prior.get(e.path));
assert.deepEqual(JSON.parse(files.get(INFO)),{files:186,bytes:4597649,releaseAdmission:false});
const index=files.get(INDEX).toString();assert.equal(index.split("</head>").length,2);assert(index.includes("data-athlete-primary"));assert(!index.includes("bfit-personal-presentation-review"));
const css=read(new URL("./shell-presentation.css",import.meta.url),"utf8")+"\n"+read(new URL("./welcome-dialog.css",import.meta.url),"utf8");assert(!/<\/style/i.test(css));assert(css.length<16000);
const insertion='<style id="bfit-personal-presentation-review">'+css+'</style>';
let nextIndex=index.replace("</head>",insertion+"</head>");assert.equal(nextIndex.replace(insertion,""),index);
// Accessible icon+label navigation; the original four button identities and
// existing click/selected-state logic stay unchanged.
const navIcons={
 Today:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 Train:'<path d="M6 7v10m12-10v10M3 10v4m18-4v4M6 12h12"/>',
 Progress:'<path d="M3 3v18h18M7 16l4-5 4 3 5-7"/>',
 More:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
for(const [label,icon] of Object.entries(navIcons)){
 const original='<button data-tab="'+label+'">'+label+'</button>';
 assert.equal(nextIndex.split(original).length,2);
 nextIndex=nextIndex.replace(original,'<button data-tab="'+label+'"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg><span>'+label+'</span></button>');
}
// Match DOM and visual order, so keyboard traversal follows the visible utility rows.
const offlineAside='<aside aria-label="Offline downloads"><p><a href="/bfit/app/install/download.html">Prepare for offline training</a></p></aside>';
const nutritionAside='<aside aria-label="Nutrition"><p><a href="../nutrition/full-session-preview.html">Open nutrition</a></p></aside>';
assert.equal(nextIndex.split(offlineAside+nutritionAside).length,2);
nextIndex=nextIndex.replace(offlineAside+nutritionAside,nutritionAside+offlineAside);
files.set(INDEX,Buffer.from(nextIndex));
const presentationPaths=[INDEX,"app/shell.mjs","app/programs.html","app/import.html","app/programs.mjs","nutrition/diary-preview.html","nutrition/full-session-preview.html","app/training-dashboard.mjs"];
for(const [p,source,transform] of [["app/programs.html",".github/bfit-private-app/programs.html",presentWorkouts],["app/import.html",".github/bfit-private-app/import.html",presentImport],["app/programs.mjs",".github/bfit-private-app/programs.mjs",presentRunner]]){
 const original=files.get(p);assert(original.equals(read(source)),"Exact retained workflow differs from repository source: "+p);
 const updated=transform(original.toString());assert.notEqual(updated,original.toString());files.set(p,Buffer.from(updated));
}
// The retained diary is assembled from a source template with reviewed production copy changes.
// Exact pinned parent seal and per-file bytes were verified above; transform only unique known markup seams.
const diaryPath="nutrition/diary-preview.html";
const diary=files.get(diaryPath).toString();
const diaryPresented=presentNutritionDiary(diary);
// Exact captured shell seams authenticated above. Only manual, explicit entry.
const shell=files.get("app/shell.mjs").toString();
const once=(source,anchor,replacement)=>{assert.equal(source.split(anchor).length,2,"Missing unique shell seam: "+anchor);return source.replace(anchor,()=>replacement);};
// The diary is an authenticated child of the nutrition workspace. Its own
// Back to Nutrition and Habit coaching links reload into the iframe instead
// of using the parent's tab controls. The standalone fallback still supplies
// its own working recovery link in the unchanged diary controller.
let nextDiary=once(diaryPresented,'<a href="./full-session-preview.html">Back to Nutrition</a>',"");
nextDiary=once(nextDiary,'<a href="./habit-preview.html">Habit coaching</a>',"");
files.set(diaryPath,Buffer.from(nextDiary));
const nutritionPath="nutrition/full-session-preview.html";
let nutrition=files.get(nutritionPath).toString();
nutrition=once(nutrition,'<a href="../app/index.html#today">Back to Nutrition</a>','<a href="../app/index.html#today">← Back to Today</a>');
nutrition=once(nutrition,"</head>",'<style id="bfit-nutrition-workspace-presentation">main>h1{font-size:clamp(30px,6vw,40px);letter-spacing:-.025em;margin:8px 0}#workspace nav[aria-label="Nutrition tasks"]{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#workspace nav button{min-height:48px;padding:8px 5px}#workspace iframe{border:0;background:transparent;border-radius:0;margin-top:8px}</style></head>');
files.set(nutritionPath,Buffer.from(nutrition));
// Use the actual Progress renderer, not the old non-existent page marker.
const dashboardPath="app/training-dashboard.mjs";
let dashboard=files.get(dashboardPath).toString();
dashboard=once(dashboard,' if(tab==="Progress")button(host,"Refresh progress",()=>controls.refresh());',"");
dashboard=once(dashboard,'count.textContent=select.value==="all"?"Showing all training guides.":"Showing "+filtered.progress[0].title+".";}select.onchange=range.onchange=draw;draw();});return;', 'count.textContent=select.value==="all"?"Showing all training guides.":"Showing "+filtered.progress[0].title+".";}select.onchange=range.onchange=draw;draw();});const refreshProgress=button(host,"Refresh progress",()=>controls.refresh());refreshProgress.classList.add("bfit-progress-refresh");return;');
dashboard=once(dashboard,'if(o.main){const s=section(host,copy.main,o.main.title);','if(o.main){const s=section(host,copy.main,o.main.title);s.dataset.bfitNextWorkout="true";');
files.set(dashboardPath,Buffer.from(dashboard));
const reviewedSeed=JSON.parse(files.get("app/empty-records.json").toString());assert.equal(reviewedSeed.length,2);
const prefix='import {mountManualWelcome} from "./welcome-host.mjs";\nlet manualEntryCleanup=()=>{},freshWelcomePending=false;\n';
let nextShell=prefix+once(shell,' const epoch=++viewEpoch,tab=selected;',' manualEntryCleanup();manualEntryCleanup=()=>{};\n const freshEntry=freshWelcomePending;freshWelcomePending=false;\n const epoch=++viewEpoch,tab=selected;');
nextShell=once(nextShell,'screen.removeAttribute("aria-busy");draw();if(focus)', 'screen.removeAttribute("aria-busy");draw();if(lean&&selected==="Today"&&storageState==="ready"&&!busy&&!unavailable){manualEntryCleanup=mountManualWelcome({document,screen,eligible:()=>lean&&selected==="Today"&&storageState==="ready"&&!busy&&!unavailable&&!screen.hasAttribute("aria-busy"),readEpoch:()=>viewEpoch,navigate,notify:message=>{status.textContent=message;},openAfterSetup:freshEntry,emptyNativeRows:'+JSON.stringify(reviewedSeed)+',foregroundReady:()=>dashboard?.data?.view?.status==="ready"&&!["review-records","review-safety","review-next-step"].includes(dashboard?.data?.view?.priority)});}if(focus)');
// Identify the current rendered tab without changing the route registry.
nextShell=once(nextShell,'function draw(){','function draw(){screen.dataset.bfitPresentationTab=selected;');
// Explicit markers for the existing More groups; leave all control handlers,
// confirmation dialogs, backup/safety warnings and other groups unchanged.
for(const [title,description,variable] of [
 ["Backup and records","Download a private copy of your training records.","resources"],
 ["Learn & resources","Visit the BFIT Hub for free guides, milestones and training education.","learning"],
 ["Nutrition records","Log food and habits on this device. No account upload.","n"]
]){
 const statement='const '+variable+'=card('+JSON.stringify(title)+','+JSON.stringify(description)+');';
 nextShell=once(nextShell,statement,statement+variable+'.dataset.bfitQuietGroup="true";');
}
// The captured shell contains two identical Train branches. Change only
// the first reachable branch, retaining the historical fallback byte for byte.
const trainEnd='external(train,"Import a workout","./import.html");return;}';
assert.equal(nextShell.split(trainEnd).length,3,"Unexpected captured Train gateway count");
nextShell=nextShell.replace(trainEnd,'external(train,"Import a workout","./import.html");external(train,"Quick Timer","./programs.html#quick-timer");return;}');
// Admit welcome only after the real explicit fresh admission succeeds.
nextShell=once(nextShell,'await admitFreshFixture(indexedDB,{confirmed:true,initialRows:seed});if(epoch===viewEpoch)status.textContent="Your BFit training records are ready on this device.";',
 'const admission=await admitFreshFixture(indexedDB,{confirmed:true,initialRows:seed});if(epoch===viewEpoch){freshWelcomePending=admission?.status==="fresh-guest-ready"&&selected==="Today";status.textContent="Your BFit training records are ready on this device.";}');
files.set("app/shell.mjs",Buffer.from(nextShell));
const additions=["welcome-host.mjs","welcome-dialog.mjs","welcome-policy.mjs","welcome-activity.mjs","welcome-idle-evidence.mjs","welcome-foreground.mjs","welcome-foreground-host.mjs"].map(name=>{
 const p="app/"+name;assert(!files.has(p));files.set(p,read(new URL("./"+name,import.meta.url)));return p;
});
const row=p=>{const b=files.get(p);return {path:p,bytes:b.length,sha256:hash(b)};};
const roots=[...presentationPaths,...additions,"app/empty-records.json","runtime/common-transaction.fixture.mjs"];
const partial=Buffer.from(JSON.stringify({releaseAdmission:false,entries:roots.map(row)}));
const checked=buildMobileCohort({inventory:partial,inventorySha256:hash(partial),review:{inventorySha256:hash(partial),releaseAdmission:false,paths:roots},readBytes:p=>files.get(p)});
const replacements=new Map(checked.entries.filter(e=>[...presentationPaths,...additions].includes(e.path)).map(e=>[e.path,e]));
for(const p of presentationPaths){assert(replacements.has(p));assert(cohort.entries.some(e=>e.path===p));}
const entries=[...cohort.entries.map(e=>replacements.get(e.path)||e),...additions.map(p=>replacements.get(p))].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);assert.equal(entries.length,186+additions.length);
for(const e of entries)assert.deepEqual(e,row(e.path));
const nextCohort={id:hash(JSON.stringify(entries)),entries},offlineBytes=entries.reduce((n,e)=>n+e.bytes,0);assert(offlineBytes<=5_000_000);
files.set(WORKER,Buffer.from(presentEntryWorker("const COHORT="+JSON.stringify(nextCohort)+";"+worker.slice(line.length))));
files.set(INFO,Buffer.from(JSON.stringify({files:entries.length,bytes:offlineBytes,releaseAdmission:false})));
const all=[...files.keys()].sort().map(row),changed=all.filter(e=>e.sha256!==prior.get(e.path)?.sha256).map(e=>e.path);
assert.deepEqual(new Set(changed),new Set([...presentationPaths,...additions,WORKER,INFO]));
const next=Buffer.from(JSON.stringify({...manifest,stats:{files:all.length,bytes:all.reduce((n,e)=>n+e.bytes,0)},entries:all,releaseAdmission:false},null,2));
for(const [p,b] of [...files,[INV,next]]){const target=join(out,"normal",p);mkdirSync(dirname(target),{recursive:true});write(target,b,{flag:"wx"});}
const report={kind:"private-shell-presentation-review",parentSeal,candidateSeal:hash(next),cohort:nextCohort.id,files:all.length,offlineFiles:entries.length,offlineBytes,changed,releaseAdmission:false,deploy:false,automaticWelcome:true,foregroundOnly:true,freshSetupWelcome:true,manualWelcome:true,windowEvidence:true};
write(join(out,"review.json"),JSON.stringify(report,null,2)+"\n",{flag:"wx"});
console.log("BFIT_PERSONAL_PRESENTATION_ASSEMBLED "+JSON.stringify(report));
