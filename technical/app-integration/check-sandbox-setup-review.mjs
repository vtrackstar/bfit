import assert from "node:assert/strict";
import {reviewSandboxSetup as review} from "./sandbox-setup-review.mjs";
const fixture={provider:"supabase",environment:"sandbox",projectRef:"abcdefghijklmnopqrst",origin:"http://127.0.0.1:8765",callback:"http://127.0.0.1:8765/account/callback",plan:"free",syntheticOnly:true};
const ok=review(fixture);assert.equal(ok.status,"configuration-review-ready");assert.equal(ok.deploy,false);assert.equal(ok.providerOwnershipVerified,false);assert.equal(ok.fingerprint,review({...fixture}).fingerprint);
for(const bad of [{environment:"production"},{plan:"pro"},{syntheticOnly:false},{projectRef:"wrong"},{origin:"https://example.com"},{callback:"http://127.0.0.1:8765/**"},{callback:"http://127.0.0.1:8765/account/callback?next=evil"},{secret:"fixture-not-a-real-secret"}])assert.equal(review({...fixture,...bad}).status,"blocked");
assert.notEqual(review({...fixture,projectRef:"bcdefghijklmnopqrstu"}).fingerprint,ok.fingerprint);
console.log(JSON.stringify({checks:13,scope:"offline configuration review only; no provider connection or credentials",releaseAdmission:false}));
