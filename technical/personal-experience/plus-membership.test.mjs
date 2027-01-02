import assert from "node:assert/strict";
import {projectMembership,estimateMemberSavings,FREE_FEATURES,PLUS_FEATURES} from "./plus-membership.mjs";
// Fictional identities and clock values test the projection without granting real membership.
const identity={status:"verified",ownerId:"synthetic-a"};
const entitlement={ownerId:"synthetic-a",verified:true,state:"active-plus",checkedAtMs:10,validUntilMs:100};
const ctx={identity,entitlement,nowMs:50,commercialReady:true};
const active=projectMembership(ctx);
// Even verified membership leaves cloud consent and release admission separate.
assert.deepEqual(active.plus,PLUS_FEATURES);assert.equal(active.cloud,"consent-required");assert.equal(active.releaseAdmission,false);
for(const state of ["active-coaching","free","expired","cancelled","pending"]){
 const result=projectMembership({...ctx,entitlement:{...entitlement,state}});
 assert.deepEqual(result.free,FREE_FEATURES);assert.equal(result.plus.length,state==="active-coaching"?PLUS_FEATURES.length:0);
}
// Exercise expired, offline, foreign and unverified states while preserving Free access.
for(const changed of [{commercialReady:false},{offline:true},{nowMs:100},{nowMs:0},{identity:{status:"guest"}},{identity:{...identity,ownerId:"other"}},{identity:{status:"unverified"}},{entitlement:{...entitlement,verified:false}},{entitlement:undefined},{entitlement:{...entitlement,state:"unknown"}}]){
 const result=projectMembership({...ctx,...changed});assert.deepEqual(result.free,FREE_FEATURES);assert.equal(result.plus.length,0);assert.equal(result.cloud,"off");assert.equal(result.releaseAdmission,false);
}
const price={membership:active,priceCents:4990,eligible:true,marginApproved:true};
assert.equal(estimateMemberSavings(price).discountCents,499);
// Protect integer-cent rounding at a price that does not divide evenly by ten.
assert.equal(estimateMemberSavings({...price,priceCents:9999}).estimatedPriceCents,8999);
// Ineligible services, stacking and unverified membership must not produce an estimate.
for(const changed of [{eligible:false},{marginApproved:false},{promotionApplied:true},{recurringCoaching:true},{priceCents:-1},{priceCents:2.5},{membership:projectMembership({...ctx,offline:true})}])assert.equal(estimateMemberSavings({...price,...changed}),null);
console.log("Plus presentation membership, free parity, unknown/expired entitlement and discount boundaries passed");
