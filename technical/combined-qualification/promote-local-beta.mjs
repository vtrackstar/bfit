// Explicit owner-directed local-only beta promotion of the exact passing
// combined artifact. Account admission, training uploads, restore and
// broad catalogue admission remain closed. No automatic rollback.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join,dirname} from "node:path";
import {createHash} from "node:crypto";
import {buildMobileCohort} from "../mobile-offline/build-mobile-cohort.mjs";
import {mobileManager} from "../mobile-offline/mobile-installation-adapter.mjs";
const root="combined-nutrition-current-candidate",dir=root+"/candidate",manifest="app/package-inventory.json",raw=readFileSync(join(dir,manifest)),meta=JSON.parse(readFileSync(root+"/review.json")),hash=b=>createHash("sha256").update(b).digest("hex");
assert.equal(process.env.CI,"true");assert.equal(hash(raw),"5514b4c4e872c1f211b8c2c24357f7394db476145cc7570a717653d6e9f0d098");
assert.equal(meta.candidateSeal,hash(raw));assert.equal(meta.deploy,false);assert.equal(meta.releaseAdmission,false);assert.equal(meta.nutritionCloudSync,false);
const inventory=JSON.parse(raw),files=new Map();
for(const e of inventory.entries){assert(!files.has(e.path));const b=readFileSync(join(dir,e.path));assert.equal(hash(b),e.sha256,e.path);assert.equal(b.length,e.bytes);files.set(e.path,b);}
assert.equal(files.size,173);
const put=(p,t)=>files.set(p,Buffer.isBuffer(t)?t:Buffer.from(t));
const copy=(p,replacements)=>{let text=files.get(p).toString("utf8");for(const [a,b] of replacements){assert(text.includes(a),p+" missing copy: "+a);text=text.replaceAll(a,b);}put(p,text);};
const catalog=files.get("nutrition/reference-candidates.json"),regenerated=readFileSync(new URL("../nutrition/.usda-device-test-only.json",import.meta.url));
assert.deepEqual(catalog,regenerated,"selected USDA source bytes must match the independently reconstructed reviewed input");
const c=JSON.parse(catalog);assert.equal(c.foods.length,125);assert.equal(c.releaseAdmission,false);
assert(c.foods.every(f=>f.source.kind==="reference"&&!["usda-169985","usda-169308"].includes(f.id)));
copy("nutrition/full-session-preview.html",[
 ["BFit — Full nutrition rehearsal","BFit — Nutrition"],["Nutrition — full rehearsal","Nutrition"],
 ["Private test only. Use fictional records. Food and habit entries are saved on this device. No account sync.","Food and habit entries are saved on this device. No account sync."],
 ["This rehearsal is available only in local testing.","Nutrition is unavailable. Return to training and check your saved records."],
 ["Counts describe sample records, not everything you ate or did.","Counts describe your logged records, not everything you ate or did."],
 ["Sample food diary","Food diary"],["Sample habit coaching","Habit coaching"]]);
copy("nutrition/full-session-preview.mjs",[
 ["Fictional persistent diagnostic only. Sample records survive reload on this browser. No real personal information.","Food and habit records stay on this browser. They are not synced to an account."],
 ["bfit-fictional-nutrition.json","bfit-local-nutrition.json"]]);
copy("nutrition/diary-preview.html",[
 ["BFit Nutrition — sample diary","BFit Nutrition — food diary"],
 ["Test diary. Use fictional entries only. Records stay on this device.","Log food, portions or notes. Records stay on this device."],
 ["Find a sample food","Find a reference food"],["Use a sample nutrition label","Use a nutrition label"],
 ["Search sample foods","Search reference foods"],["All sample foods","All reference foods"],
 ["Sample habit coaching","Habit coaching"],["About food values and this private build","About food values"],
 ["Custom entries are fictional for testing.","Use the product label for custom entries."],
 ["Test records are stored locally, not synced to an account.","Records are stored locally, not synced to an account."],
 ["try the sample diary","use the food diary"]]);
copy("nutrition/diary-preview.mjs",[
 ["Fictional device-test records only. USDA Agricultural Research Service, FoodData Central reference estimates; match preparation and portion. Not a public catalog.","USDA Agricultural Research Service, FoodData Central reference estimates; match preparation and portion. The beta has a limited reference library. Use a label or food note if a food is missing."],
 ["Search all sample foods","Search all reference foods"],["Food saved in this sample.","Food saved."],["Meal saved for next time in this sample.","Meal saved for next time."]]);
copy("nutrition/habit-preview.html",[
 ["BFit — My habits sample","BFit — My habits"],["Private test only. Use fictional entries. Habits stay on this device. No reminders.","Habits stay on this device. No reminders are sent."],
 ["This sample does not send notifications.","BFit does not send notifications."],["Sample food diary","Food diary"],["try this sample","use your habits"]]);
copy("app/index.html",[["Start saving workouts on this device before opening the local nutrition test.","Start saving workouts on this device before opening nutrition."]]);
copy("app/shell.mjs",[["Test local food and habit records. No account upload.","Log food and habits on this device. No account upload."],["Account service is not activated in this private test.","Account sign-in is not available yet. Local records work without an account."]]);
copy("app/account.html",[["Account sign-in is not available in this private build.","Account sign-in is not available yet."]]);
// The training-only export cannot parse nutrition rows. Preserve older file
// inspection and storage-health controls; point its export to the combined archive.
let shell=files.get("app/shell.mjs").toString("utf8");
const lines=shell.split("\n"),targets=lines.map((l,i)=>({l,i})).filter(x=>x.l.includes("makeBackup(indexedDB)")&&x.l.includes("localOperation(data,"));
assert.equal(targets.length,1,"old export action changed; inspect before promotion");
lines[targets[0].i]='  external(data,"Download local workout and nutrition records","./combined-local-archive.html");';
put("app/shell.mjs",lines.join("\n"));
const entries=()=>[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,bytes:b.length,sha256:hash(b)}));
const staged=Buffer.from(JSON.stringify({releaseAdmission:false,entries:entries()})),inventorySha256=hash(staged);
const cohort=buildMobileCohort({inventory:staged,inventorySha256,review:{inventorySha256,releaseAdmission:false,paths:meta.cohort.entries.map(e=>e.path)},readBytes:p=>files.get(p)});
for(const [p,b] of mobileManager({origin:meta.origin,cohort}))put(p,b);
const finalEntries=entries(),stats={files:finalEntries.length,bytes:finalEntries.reduce((n,e)=>n+e.bytes,0)};
const next=Buffer.from(JSON.stringify({scope:"owner-authorized local-only beta; accounts, cloud sync and restore disabled",localBetaAdmission:true,releaseAdmission:false,stats,entries:finalEntries},null,2));
for(const [p,b] of files)writeFileSync(join(dir,p),b);
writeFileSync(join(dir,manifest),next);writeFileSync(root+"/review.json",JSON.stringify({...meta,parentSeal:meta.candidateSeal,candidateSeal:hash(next),localBetaAdmission:true,cohort,stats,releaseAdmission:false,deploy:false},null,2)+"\n");
console.log(JSON.stringify({localBetaAdmission:true,scope:"local-only beta; limited USDA source library; no accounts, sync, restore",seal:hash(next),files:files.size,cohort:cohort.entries.length}));
