import assert from "node:assert/strict";
import {gates,reviewConnected,capacityReview} from "./connected-release-gates.mjs";
const c={commit:"a".repeat(40),artifact:"b".repeat(64),configurationDigest:"c".repeat(64),provider:"supabase",environment:"provider-sandbox",scope:"optional-account"};
const all=gates.map(gate=>({gate,commit:c.commit,artifact:c.artifact,configurationDigest:c.configurationDigest,environment:c.environment,status:"pass",verified:true,reference:"fictional test evidence"}));
assert.equal(reviewConnected(c,all).status,"ready-for-owner-review");assert.equal(reviewConnected(c,all).deploy,false);
for(const g of gates){assert.deepEqual(reviewConnected(c,all.filter(e=>e.gate!==g)).outstanding,[g]);}
for(const patch of [{configurationDigest:"d".repeat(64)},{environment:"production"},{verified:false},{status:"pending"}])assert.equal(reviewConnected(c,[{...all[0],...patch},...all.slice(1)]).status,"blocked");
assert.equal(reviewConnected(c,[all[0],all[0]]).status,"blocked");
const keys=["storageBytes","monthlyEgressBytes","monthlyActiveUsers","monthlyComputeMs"],nums=n=>Object.fromEntries(keys.map(k=>[k,n]));
const cfg={limits:nums(1000),warningRatio:.7,holdRatio:.85};
const m={used:nums(100),forecastIncrement:nums(100),verified:true,fresh:true};
assert.equal(capacityReview(cfg,m).status,"within-review-budget");
assert.equal(capacityReview(cfg,{...m,used:nums(650)}).status,"capacity-warning");
assert.equal(capacityReview(cfg,{...m,used:nums(750)}).status,"cloud-write-hold");
for(const x of [{...m,fresh:false},{...m,verified:false},{...m,used:nums(-1)},{...m,used:nums(Number.MAX_SAFE_INTEGER)}]){const q=capacityReview(cfg,x);assert.equal(q.status,"cloud-write-hold");assert.equal(q.guestTrainingBlocked,false);assert.equal(q.paidUpgrade,false);}
console.log(JSON.stringify({releaseGates:gates.length,scope:"synthetic release evidence and quota boundaries",releaseAdmission:false}));
