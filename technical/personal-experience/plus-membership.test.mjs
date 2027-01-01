import assert from "node:assert/strict";
import {projectMembership,estimateMemberSavings,FREE_FEATURES,PLUS_FEATURES} from "./plus-membership.mjs";
const identity={status:"verified",ownerId:"synthetic-a"};
const entitlement={ownerId:"synthetic-a",verified:true,state:"active-plus",checkedAtMs:10,validUntilMs:100};
const ctx={identity,entitlement,nowMs:50,commercialReady:true};
const active=projectMembership(ctx);
assert.deepEqual(active.plus,PLUS_FEATURES);assert.equal(active.cloud,"consent-required");assert.equal(active.releaseAdmission,false);
for(const state of ["active-coaching","free","expired","cancelled","pending"]){
 const result=projectMembership({...ctx,entitlement:{...entitlement,state}});
 assert.deepEqual(result.free,FREE_FEATURES);assert.equal(result.plus.length,state==="active-coaching"?PLUS_FEATURES.length:0);
}
for(const changed of [{commercialReady:false},{offline:true},{nowMs:100},{nowMs:0},{identity:{status:"guest"}},{identity:{...identity,ownerId:"other"}},{identity:{status:"unverified"}},{entitlement:{...entitlement,verified:false}},{entitlement:undefined},{entitlement:{...entitlement,state:"unknown"}}]){
 const result=projectMembership({...ctx,...changed});assert.deepEqual(result.free,FREE_FEATURES);assert.equal(result.plus.length,0);assert.equal(result.cloud,"off");assert.equal(result.releaseAdmission,false);
}
const price={membership:active,priceCents:4990,eligible:true,marginApproved:true};
assert.equal(estimateMemberSavings(price).discountCents,499);
assert.equal(estimateMemberSavings({...price,priceCents:9999}).estimatedPriceCents,8999);
for(const changed of [{eligible:false},{marginApproved:false},{promotionApplied:true},{recurringCoaching:true},{priceCents:-1},{priceCents:2.5},{membership:projectMembership({...ctx,offline:true})}])assert.equal(estimateMemberSavings({...price,...changed}),null);
console.log("Plus presentation membership, free parity, unknown/expired entitlement and discount boundaries passed");
