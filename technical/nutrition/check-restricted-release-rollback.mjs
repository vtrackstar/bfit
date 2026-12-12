// Exercise switching reviewed artifacts without granting writes or deployment.
import assert from "node:assert/strict";
import {reviewRestrictedNutrition,requiredGates} from "./restricted-device-admission.mjs";
const old="a".repeat(64),next="b".repeat(64),owner="fictional-owner",now=1000;
const candidate=artifact=>({scope:"owner-device-test",artifact,owner,cloudSync:false,coachShare:false,push:false,publicCatalog:false});
const identity={subject:owner,serverVerified:true,role:"owner",revoked:false,expiresAt:2000};
const evidence=artifact=>requiredGates.map(gate=>({gate,artifact,status:"pass",verified:true}));
const review=(artifact,rows,actor=identity)=>reviewRestrictedNutrition({candidate:candidate(artifact),identity:actor,evidence:rows,now});
assert.equal(review(old,evidence(old)).status,"ready-for-server-admission-review");
assert.equal(review(next,evidence(old)).status,"blocked");
assert.equal(review(next,evidence(next).filter(e=>e.gate!=="rollback")).status,"blocked");
assert.equal(review(next,evidence(next)).status,"ready-for-server-admission-review");
assert.equal(review(old,evidence(next)).status,"blocked");
assert.equal(review(old,evidence(old),{...identity,revoked:true}).status,"blocked");
for(const artifact of [old,next]){const r=review(artifact,evidence(artifact));assert.equal(r.deploy,false);assert.equal(r.writeAuthorized,false);}
console.log("PASS exact artifact rollback admission review; no deployment or data rollback performed");
