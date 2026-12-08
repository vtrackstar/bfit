import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const base="pass10-production-boundary-review",report=JSON.parse(readFileSync(base+"/review.json","utf8"));
const load=path=>import(pathToFileURL(resolve(base,"candidate",path)).href);
assert.equal(report.training.length,9);assert.equal(report.routes.length,19);assert.equal(new Set(report.routes.flatMap(e=>e.aliases)).size,31);
for(const k of ["productionWrites","releaseAdmission","deploy","legacyWriterExclusionProven","activeRestoreProven"])assert.equal(report[k],false);
assert.equal(report.host,null);
let opens=0,locks=0,checks=0;
const idb={open(){opens++;throw Error("Unexpected database access");}};
const lock={request(){locks++;throw Error("Unexpected lock access");}};
const a=await load("runtime/common-transaction.fixture.mjs");
const draft=await load("runtime/pistol-action-recovery.fixture.mjs");
const timer=await load("runtime/5k-page-lock.fixture.mjs");
const routine=await load("runtime/routine-transaction-runtime.mjs");
const rejected=async fn=>{await assert.rejects(fn);assert.equal(opens,0);checks++;};
const empty={schema:1,revision:0,quarantined:true,rows:[]};
// Initialization/guarded mutations can inspect localStorage before connection.
// A fake isolated empty source permits reaching the central denial; no real browser records.
globalThis.localStorage={length:0,key:()=>null,getItem:()=>null};
globalThis.addEventListener=()=>{};
await rejected(()=>a.initializeFixture(idb,true));
await rejected(()=>a.mutateFixture(idb,{expectedRevision:0,decide:()=>({ok:true})}));
await rejected(()=>a.stageQuarantinedFixture(idb,empty,{confirmed:true}));
await rejected(()=>a.stageProtectedArchive(idb,empty,{confirmed:true}));
await rejected(()=>a.exportFixture(idb,true));
for(const inspect of [a.inspectFixture,a.inspectShellFixture]){assert.notEqual((await inspect(idb)).status,"ready");assert.equal(opens,0);checks++;}
for(const key of ["pistol","first-push-up","first-pull-up","first-5k"]){const r=draft.createRecoveryFixture(idb,key);await rejected(()=>r.read());await rejected(()=>r.prepare({},0));await rejected(()=>r.acknowledge({},null,true));}
assert.equal(await timer.acquireTimerPageLock(lock),null);assert.equal(locks,0);checks++;
assert.equal(typeof routine.startRoutine,"function");
assert.equal(opens,0);assert.equal(locks,0);
console.log(JSON.stringify({checks,opens,locks,scope:"private runtime boundary smoke; no real browser or host",releaseAdmission:false}));
