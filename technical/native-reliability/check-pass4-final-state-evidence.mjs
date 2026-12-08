import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const r=JSON.parse(readFileSync("pass4-workout-state-evidence/report.json","utf8"));
assert.equal(r.releaseAdmission,false);assert.equal(r.results.length,45);
const engines=["chromium","firefox","webkit"];
const keys=["Glutes entered weight and repetitions","Weekend Warrior session before completion","Mobility saved practice","Keep Moving saved weekly review","Conditioning timer ready","Conditioning interrupted timer","first-push-up workout ready","first-push-up saved progress","first-pull-up workout ready","first-pull-up saved progress","Pistol Squat active sets","5K workout ready","5K paused timer","5K recovery pending","Conditioning shared safety hold"];
for(const engine of engines)for(const label of keys){
 const matches=r.results.filter(x=>x.engine===engine&&x.label===label);assert.equal(matches.length,1,engine+" "+label);const row=matches[0];assert(!row.overflow,engine+" "+label+" baseline reflow");assert(row.controls.length>0,engine+" "+label+" missing controls");
}
console.log("PASS4-FINAL-STATES "+JSON.stringify({screens:r.results.length,engines,overflow:0,releaseAdmission:false}));
