import assert from "node:assert/strict";
import {idleAuthorityEvidence,foregroundEligibility,readSoleWindowEvidence} from "./welcome-idle-evidence.mjs";
const seed=[["bfit-first-pushup-v1","seed1"],["bfit-first-pullup-v1","seed2"]];
const rows=[...seed,["bfit-personal-programs-v1","validated"],["bfit-personal-session-history-v1","validated"]];
const observed={status:"ready",snapshot:{revision:3,quarantined:false,rows}};
const personal={status:"ready",revision:3,attempts:[{status:"completed"}]};
const valid={observed,personal,emptyNativeRows:seed};
assert.equal(idleAuthorityEvidence(valid),true);
for(const patch of [{personal:{...personal,revision:4}},{personal:{...personal,attempts:[{status:"active"}]}},{observed:{...observed,status:"unavailable"}},{observed:{...observed,snapshot:{...observed.snapshot,quarantined:true}}},{emptyNativeRows:[]}]){
 assert.equal(idleAuthorityEvidence({...valid,...patch}),false);
}
for(const changed of [rows.slice(1),rows.filter(([k])=>k!=="bfit-first-pullup-v1"),[...rows,["bfit-nutrition-v1:test","unreviewed"]],[...rows,["bfit-first-5k-v1","active"]],[...rows,["bfit-safety-v1:test","paused"]],[...rows,["unknown","value"]],[...rows,rows[0]],rows.map(([k,v])=>[k,k===seed[0][0]?"draft":v])]){
 assert.equal(idleAuthorityEvidence({...valid,observed:{...observed,snapshot:{...observed.snapshot,rows:changed}}}),false);
}
const ctx={event:{event:"foreground",firstVisit:false,nowMs:3600000,lastExitMs:0,localDay:"2026-12-23",lastExitDay:"2026-12-23"},location:{href:"https://bfit-app.trainwithbfit.workers.dev/bfit/app/app/index.html"},visible:true,ready:true,enabled:true,soleWindow:true,canonicalToday:true,unchangedEpoch:true,quietSurface:true,authorityIdle:true,timerCheckpointAbsent:true};
assert.equal(foregroundEligibility(ctx),true);
for(const k of ["visible","ready","enabled","soleWindow","canonicalToday","unchangedEpoch","quietSurface","authorityIdle","timerCheckpointAbsent"])for(const value of [false,undefined,null])assert.equal(foregroundEligibility({...ctx,[k]:value}),false);
assert.equal(foregroundEligibility({...ctx,event:{...ctx.event,nowMs:3599999}}),false);
assert.equal(foregroundEligibility({...ctx,event:{...ctx.event,localDay:"2026-02-30"}}),false);
assert.equal(foregroundEligibility({...ctx,location:{href:ctx.location.href+"#train"}}),false);
assert.equal(await readSoleWindowEvidence(null),false);
assert.equal(await readSoleWindowEvidence({controller:{postMessage(){throw Error("denied")}}}),false);
assert.equal(await readSoleWindowEvidence({controller:{postMessage(){}}},{timeoutMs:5}),false);
const worker={controller:{postMessage(_data,[port]){port.postMessage({kind:"bfit-entry-window-evidence-v1",soleWindow:true});port.close();}}};
assert.equal(await readSoleWindowEvidence(worker),true);
const replaced={controller:{postMessage(_data,[port]){replaced.controller={};port.postMessage({kind:"bfit-entry-window-evidence-v1",soleWindow:true});port.close();}}};
assert.equal(await readSoleWindowEvidence(replaced),false);
console.log("Idle entry evidence: authority, threshold, explicit guards and worker response tests passed");
