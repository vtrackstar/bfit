// Join the qualified nutrition UI to the content-synchronized current guest
// package, not to an older diagnostic workout engine. CI-only sealed candidate.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {mobileManager} from "../mobile-offline/mobile-installation-adapter.mjs";
const parent="combined-reading-upgrade-preview",source=parent+"/candidate",nutrition="consolidated-nutrition-rehearsal",out="combined-nutrition-current-candidate",dest=out+"/candidate",manifest="app/package-inventory.json";
const hash=b=>createHash("sha256").update(b).digest("hex");
const load=dir=>{const raw=readFileSync(join(dir,manifest)),inv=JSON.parse(raw);assert.equal(inv.releaseAdmission,false);const files=new Map();for(const e of inv.entries){assert(!files.has(e.path)&&e.path.split("/").every(p=>p&&p!=="."&&p!==".."));const b=readFileSync(join(dir,e.path));assert.equal(b.length,e.bytes);assert.equal(hash(b),e.sha256,e.path);files.set(e.path,b);}return {raw,files};};
assert.equal(process.env.CI,"true");assert(!existsSync(out));
const {raw,files}=load(source),review=JSON.parse(readFileSync(parent+"/review.json")),n=load(nutrition);
assert.equal(hash(raw),review.candidateSeal);assert.equal(review.releaseAdmission,false);assert.equal(review.deploy,false);assert.equal(review.basePath,"/bfit/app/");
const original=new Map(files),added=[],changed=new Set();
const put=(p,b)=>{files.set(p,Buffer.isBuffer(b)?b:Buffer.from(b));changed.add(p);};
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,"Current runtime anchor: "+a);return s.replace(a,()=>b);};
for(const [p,b] of n.files){
 if(!p.startsWith("nutrition/")&&p!=="assets/bfit-design.css"&&!["app/account.html","account/connected-account-client.mjs","account/connected-account-ui.mjs"].includes(p))continue;
 if(files.has(p)){assert.deepEqual(files.get(p),b,p);continue;}
 const text=/\.(?:html|m?js)$/.test(p)?b.toString("utf8").replaceAll("https://vtrackstar.github.io/bfit/app-rehearsal/",review.origin+review.basePath).replaceAll("/bfit/app-rehearsal/",review.basePath).replaceAll("https://vtrackstar.github.io",review.origin):b;
 put(p,text);added.push(p);
}
assert(added.includes("nutrition/full-session-preview.mjs")&&added.includes("app/account.html"));
 for(const name of ["combined-local-archive.html","combined-local-archive.mjs","combined-local-archive-ui.mjs"]){
  const p="app/"+name;assert(!files.has(p));put(p,readFileSync(new URL(name,import.meta.url)));added.push(p);
 }

 // A private diagnostic must never submit real email addresses or invoke an
 // account service that has not been admitted on this host.
 let account=files.get("app/account.html").toString("utf8");
 account=once(account,'Use your email to sign in or create an account. Saving workouts and nutrition on this device does not require an account.','Account sign-in is not available in this private build. Local training and nutrition do not require an account.');
 account=once(account,'Checking account availability…','Account service is not activated. Your local records are unchanged.');
 account=once(account,'<form id="auth">','<form id="auth" hidden inert>');
 account=once(account,'<script type="module" src="../account/connected-account-ui.mjs"></script>','');
 put("app/account.html",account);
 // Missing, held or damaged authority must leave a usable escape route,
 // not an uncaught module error or an automatically initialized database.
 let nutritionUI=files.get("nutrition/full-session-preview.mjs").toString("utf8");
 nutritionUI=once(nutritionUI,'else{\n const date=','else nutritionWorkspace:{\n const date=');
 nutritionUI=once(nutritionUI,'}catch{$("unavailable").hidden=false;throw Error("Persistent diagnostic unavailable");}','}catch{$("unavailable").textContent="Nutrition records are unavailable. Return to training and check local storage before retrying. No records were automatically reset.";$("unavailable").hidden=false;break nutritionWorkspace;}');
 const identityPath="nutrition/local-device-namespace.mjs";
 assert(!files.has(identityPath));put(identityPath,readFileSync(new URL("local-device-namespace.mjs",import.meta.url)));added.push(identityPath);
 nutritionUI='import {localNutritionOwner} from "./local-device-namespace.mjs";\n'+nutritionUI;
 // Bind the chosen local namespace to the one existing valid authority.
 // Never adopt old fictional records or create a second row after conflict.
 const start=nutritionUI.indexOf('const owner="full-fictional-session",ctx='),end=nutritionUI.indexOf('const store=openPersistentSession',start);
 assert(start>=0&&end>start);
 nutritionUI=nutritionUI.slice(0,start)+`const inspect=()=>authority.inspectFixture(indexedDB);
   const current=await inspect(),identity=localNutritionOwner(current,{create:true}),owner=identity.owner;
   let initialized=identity.existing;
   const ctx=async()=>{const observed=localNutritionOwner(await inspect());
    if(observed?observed.owner!==owner:initialized)throw Error("Local nutrition namespace changed");
    return {owner,actor:owner,verified:true,fresh:true,nutritionEnabled:true,namespaceAdmitted:true,deletionPending:false,favoriteSchemaAdmitted:true,today:date(),catalog:data.habits,foodRefs:referenceFoods?referenceFoods.map(({id,version})=>({id,version})):[ "sample-rice","sample-chicken","sample-drink","sample-beans"].map(id=>({id,version:"v1"}))};};
   `+nutritionUI.slice(end);
 nutritionUI=once(nutritionUI,'if(!existing.bundle){const result=await store.apply({initialize:true,expectedRevision:existing.sharedRevision,expectedBundleRevision:0});if(!result.ok)throw Error("initialize");}','if(!existing.bundle){if(identity.existing||existing.sharedRevision!==identity.revision)throw Error("Namespace initialization needs review");const result=await store.apply({initialize:true,expectedRevision:existing.sharedRevision,expectedBundleRevision:0});if(!result.ok)throw Error("initialize");}initialized=true;');
 nutritionUI=once(nutritionUI,'const lifecycle=()=>({...ctx(),tenant:"fictional-local",sessionEpoch:0,accessGeneration:0,ownerExportAdmitted:true,accountFenced:false,localDeleteAdmitted:true,localOnly:true});','const lifecycle=async()=>({...await ctx(),tenant:"local-device",sessionEpoch:0,accessGeneration:0,ownerExportAdmitted:true,accountFenced:false,localDeleteAdmitted:true,localOnly:true});');
 nutritionUI=once(nutritionUI,'reviewLocalNutritionDeletion(before.snapshot,lifecycle())','reviewLocalNutritionDeletion(before.snapshot,await lifecycle())');
 nutritionUI=once(nutritionUI,'prepareLocalNutritionDeletion(fresh.snapshot,lifecycle(),','prepareLocalNutritionDeletion(fresh.snapshot,await lifecycle(),');
 put("nutrition/full-session-preview.mjs",nutritionUI);
 // These pages are frames of the existing authority-backed nutrition workspace,
 // not standalone samples. Never accept a food log into transient state.
 for(const domain of ["diary","habit"]){
  const p="nutrition/"+domain+"-preview.mjs";
  let ui=files.get(p).toString("utf8");
  const boundary=ui.indexOf("const $=id=>");assert(boundary>0);
  if(domain==="diary"){
   ui=once(ui,'const shared=connectPreview("diary");','');
   ui=once(ui,'let sharedVersion=await shared?.read()??null;','');
  }else ui=once(ui,'const shared=connectPreview("habit");let sharedVersion=await shared?.read()??null;','');
  ui=ui.slice(0,boundary)+`const shared=connectPreview(${JSON.stringify(domain)});
let sharedVersion=null;
try{if(shared?.persistent===true&&shared.referenceFoods!==null||shared?.persistent===true&&${JSON.stringify(domain)}==="habit")sharedVersion=await shared.read();}catch{}
if(!sharedVersion?.bundle){
 const main=document.querySelector("main"),h=document.createElement("h1"),p=document.createElement("p"),a=document.createElement("a");
 h.textContent="Nutrition records unavailable";p.setAttribute("role","status");p.textContent="Open nutrition from BFit to use your saved records. Nothing has been changed.";
 a.href="./full-session-preview.html";a.target="_top";a.textContent="Open nutrition workspace";main.replaceChildren(h,p,a);
}else{
`+ui.slice(boundary)+"\n}\n";
  put(p,ui);
 }
 // Explicit visible attribution, separate from a decision to release the app.
 const diaryHTML="nutrition/diary-preview.html";
 let diary=files.get(diaryHTML).toString("utf8");
 diary=once(diary,"<summary>About this sample</summary>","<summary>About food values and this private build</summary>");
 diary=once(diary,"Reference food values are USDA estimates; custom entries are fictional for testing.","Reference values: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central. Public-domain CC0 1.0 data, source checked December 11, 2026. Values are estimates; match food preparation and serving size. Custom entries are fictional for testing. <a href=\"https://fdc.nal.usda.gov/\">FoodData Central</a>.");
 put(diaryHTML,diary);


const path="runtime/common-transaction.fixture.mjs",old=files.get(path).toString("utf8");
assert(old.includes("export async function")&&old.includes("bfit-fixture-receipt:"));
let authority=once(old,'/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])','/^(bfit-nutrition-v1:|bfit-safety-v1:|bfit-fixture-receipt:)/.test(pair[0])');
authority=once(authority,'||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);','||seen.has(pair[0]))fail("Invalid diagnostic row");seen.add(pair[0]);if(pair[0].startsWith("bfit-nutrition-v1:"))validateNutritionRow(pair[0],pair[1]);');
put(path,'import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";\n'+authority);
// No new database, no new seed, no modification of any existing native guide.
const shellPath="app/shell.mjs";let shell=files.get(shellPath).toString("utf8");
shell=once(shell,'if(lean&&selected==="More"){','if(lean&&selected==="More"){const n=card("Nutrition records","Test local food and habit records. No account upload.");external(n,"Manage nutrition records","../nutrition/full-session-preview.html");const combinedArchive=card("Local records archive","Download training and nutrition records together. This is not a restore file.");external(combinedArchive,"Download combined local records","./combined-local-archive.html");const a=card("Account access","Account service is not activated in this private test.");external(a,"Account settings","./account.html");');
// Beginner homepage presentation only. Exact Release 2 home anchors are
// intentionally fail-closed; review any later shell drift instead of guessing.
shell=once(shell,"Find your starting point, build your routine and make progress at your own pace.","Choose workouts, log meals and habits, and track your progress at your own pace. No account needed to start.");
shell=once(shell,'q.append(el("p","Opens the Training Hub. You can also explore training or learn right here."));','q.append(el("p","Opens the Training Hub."));action(q,"Browse workouts in BFit",()=>navigate("Train"),true);');
shell=once(shell,'const progress=homeCard("My progress",','const nutrition=homeCard("Nutrition","Log food and habits. Start saving workouts on this device first.");external(nutrition,"Open nutrition","../nutrition/full-session-preview.html");\n const progress=homeCard("My progress",');
shell=once(shell,'const paid=homeCard(','const install=el("a","Install BFit or prepare for offline training");install.href="../install/download.html";install.className="home-feature action home-secondary";group.append(install);\n const paid=homeCard(');
shell=once(shell,'help.append(steps,','help.append(el("p","Coming from Twitch, Discord or another social app? For installation, open BFit in Safari on iPhone or Chrome on Android."),steps,');
put(shellPath,shell);
const indexPath="app/index.html";let index=files.get(indexPath).toString("utf8");
index=once(index,"</head>",'<style id="bfit-home-entry">.bfit-nutrition-shortcut{width:100%;max-width:760px;margin:0 auto;padding:0 16px 12px;overflow-wrap:anywhere}.bfit-nutrition-shortcut p{margin:.5rem 0}.bfit-nutrition-shortcut a{min-height:48px;text-align:center}.bfit-nutrition-shortcut a:focus-visible{outline:3px solid #f9cd80;outline-offset:3px}body:has(#screen .home-cards) .bfit-nutrition-shortcut{display:none}</style></head>');
index=once(index,'<nav class="navigation"','<aside class="bfit-nutrition-shortcut" aria-label="Nutrition"><a class="action secondary-action" href="../nutrition/full-session-preview.html">Open nutrition</a><p>Start saving workouts on this device before opening the local nutrition test.</p></aside><nav class="navigation"');
put(indexPath,index);
const cohortPaths=[...review.cohort.entries.map(e=>e.path),...added.filter(p=>p.startsWith("nutrition/")||p.startsWith("app/combined-local-archive")||p==="assets/bfit-design.css")];
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:[...files].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}))})),inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:cohortPaths},readBytes:p=>files.get(p)});
for(const [p,b] of mobileManager({origin:review.origin,cohort}))put(p,b);
for(const [p,b] of original){if(!changed.has(p)||p.startsWith("offline/")||p.startsWith("guides/")||p.startsWith("milestones/")||(p.startsWith("runtime/")&&p!==path))assert.deepEqual(files.get(p),b,p);}
for(const [p,b] of files){const f=join(dest,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b,{flag:"wx"});if(changed.has(p)&&/\.m?js$/.test(p))execFileSync(process.execPath,["--check",f]);}
const entries=[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)})),stats={files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0)};
writeFileSync(join(dest,manifest),JSON.stringify({scope:"private current guest + nutrition + reading candidate; not approved for deployment",releaseAdmission:false,stats,entries},null,2),{flag:"wx"});
execFileSync(process.execPath,["technical/native-reliability/check-local-package-seal.mjs",dest],{stdio:"inherit"});
writeFileSync(out+"/review.json",JSON.stringify({...review,parentSeal:review.candidateSeal,nutritionSourceSeal:hash(n.raw),candidateSeal:hash(readFileSync(join(dest,manifest))),cohort,stats,nutritionCloudSync:false,releaseAdmission:false,deploy:false,physicalInstallationVerified:false},null,2),{flag:"wx"});
console.log(JSON.stringify({scope:"joined current app candidate",stats,added,cohortFiles:cohort.entries.length,releaseAdmission:false}));
