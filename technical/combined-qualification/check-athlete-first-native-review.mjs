// Native milestone review checks against synthetic snapshots.
// No IndexedDB is opened; no workout, restore, timer or safety record is written.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";

const root=resolve("artifacts/athlete-first-package/candidate");
globalThis.isSecureContext=true;
globalThis.location={origin:"https://bfit-app.trainwithbfit.workers.dev",pathname:"/bfit/app/app/index.html"};
const require=createRequire(import.meta.url);
globalThis.BFitSafetyLedger=require(resolve(root,"shared/safety-ledger.js"));
globalThis.BFitRunningCalculator=require(resolve(root,"shared/running-calculator.js"));
globalThis.BFitPistolJournal=require(resolve(root,"milestones/first-pistol-squat/journal.js"));
const {reviewNativeSnapshot}=await import(pathToFileURL(resolve(root,"app/native-recovery-review.mjs")).href);
const empty={schema:1,revision:0,quarantined:false,rows:[]};
const seed=JSON.parse(readFileSync(resolve(root,"app/empty-records.json"),"utf8"));
let checks=0;const ck=(condition,message)=>{assert(condition,message);checks++;};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const reviewedEmpty=reviewNativeSnapshot(empty);
ck(reviewedEmpty.guides.length===4&&reviewedEmpty.guides.every(g=>g.status==="absent"&&g.safety==="no-recorded-hold"),"empty snapshot has no invented milestone records");
ck(reviewedEmpty.trainingAuthorized===false&&reviewedEmpty.restoreAuthorized===false&&reviewedEmpty.completeHistoryProven===false,"native review never authorizes training, restore or complete history");

const initialized=reviewNativeSnapshot({schema:1,revision:1,quarantined:false,rows:seed});
ck(initialized.guides.find(g=>g.guide==="first-push-up").status==="native-valid","empty Push-Up baseline validates");
ck(initialized.guides.find(g=>g.guide==="first-pull-up").status==="native-valid","empty Pull-Up baseline validates");
ck(initialized.guides.find(g=>g.guide==="first-push-up").historyCount===0&&initialized.guides.find(g=>g.guide==="first-pull-up").historyCount===0,"empty baseline has zero saved attempts");

const pull=JSON.parse(seed.find(([k])=>k==="bfit-first-pullup-v1")[1]);pull.paused=true;pull.pauseReason="manual";
const interrupted=reviewNativeSnapshot({schema:1,revision:2,quarantined:false,rows:seed.map(([k,v])=>[k,k==="bfit-first-pullup-v1"?JSON.stringify(pull):v])});
ck(interrupted.guides.find(g=>g.guide==="first-pull-up").status==="native-valid"&&interrupted.guides.find(g=>g.guide==="first-pull-up").interrupted===true,"paused Pull-Up record is retained as interrupted, not completed");

const malformedPush=reviewNativeSnapshot({schema:1,revision:2,quarantined:false,rows:[["bfit-first-pushup-v1","{broken"]]});
ck(malformedPush.guides.find(g=>g.guide==="first-push-up").status==="native-invalid"&&malformedPush.guides.find(g=>g.guide==="first-push-up").historyCount===null,"malformed Push-Up record fails closed");

const id="0123456789abcdef",day=today(),localHold={version:1,id,source:"first-push-up",scope:"local",day};
const local=reviewNativeSnapshot({schema:1,revision:3,quarantined:false,rows:[[ "bfit-safety-v1:hold:"+id,JSON.stringify(localHold) ]]});
ck(local.guides.find(g=>g.guide==="first-push-up").safety==="held","local safety hold blocks its originating milestone");
ck(local.guides.filter(g=>g.guide!=="first-push-up").every(g=>g.safety==="no-recorded-hold"),"local hold does not broaden without a broad scope");

const broadHold={...localHold,id:"fedcba9876543210",scope:"broad"};
const broad=reviewNativeSnapshot({schema:1,revision:4,quarantined:false,rows:[["bfit-safety-v1:hold:"+broadHold.id,JSON.stringify(broadHold)]]});
ck(broad.guides.every(g=>g.safety==="held"),"broad safety hold blocks every milestone");

const invalidHold=reviewNativeSnapshot({schema:1,revision:5,quarantined:false,rows:[["bfit-safety-v1:hold:"+id,JSON.stringify({version:1,id,source:"unknown-guide",scope:"local",day})]]});
ck(invalidHold.guides.every(g=>g.safety==="invalid"),"invalid safety ledger fails closed across milestones");

const sameDayReturn={version:1,id,day,advice:true,safeNow:true};
const sameDay=reviewNativeSnapshot({schema:1,revision:6,quarantined:false,rows:[["bfit-safety-v1:hold:"+id,JSON.stringify(localHold)],["bfit-safety-v1:return:"+id,JSON.stringify(sameDayReturn)]]});
ck(sameDay.guides.find(g=>g.guide==="first-push-up").safety==="invalid","same-day safety return cannot clear a hold");

const attempt=reviewNativeSnapshot({schema:1,revision:7,quarantined:false,rows:[["bfit-fixture-5k-attempt","{bad"],["bfit-first-5k-dev-v1","{bad"]]});
ck(attempt.attempt==="invalid"&&attempt.guides.find(g=>g.guide==="first-5k").status==="native-invalid","malformed 5K attempt/recovery evidence requires review");
console.log(JSON.stringify({checks,reviewedMilestones:4,trainingAuthorized:false,restoreAuthorized:false,scope:"synthetic native recovery and safety review only; no IndexedDB or production authority"}));
