// Small no-network contract check for the restricted runtime configuration.
import assert from "node:assert/strict";
import {createRestrictedConnectedRuntime} from "./customer-restricted-connected-runtime-candidate.mjs";
const req=()=>new Request("https://example.invalid",{method:"POST"});
assert.equal((await createRestrictedConnectedRuntime()(req())).status,503);
assert.throws(()=>createRestrictedConnectedRuntime({enabled:true}));
const subject="11111111-1111-4111-8111-111111111111",account="22222222-2222-4222-8222-222222222222";
const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),flowKey=await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
let calls=0,admitted=false;
const never=async()=>{calls++;throw Error("unexpected external operation");};
const config={enabled:true,scope:{subject,account,email:"trial@example.invalid",disposable:true},admitTrial:async s=>{assert.equal(s.subject,subject);assert.equal(s.account,account);return admitted;},trialApprovalDigest:"b".repeat(64),secret:"a".repeat(64),connectLane:never,key,flowKey,publishableKey:"sb_publishable_fixture-only",fetcher:never,createRequestSnapshotReview:never,validateNutritionRow:never,transition:never,replayStrength:never,replayWorkspace:never};
assert.throws(()=>createRestrictedConnectedRuntime({...config,scope:{...config.scope,disposable:false}}));
assert.throws(()=>createRestrictedConnectedRuntime({...config,trialApprovalDigest:""}));
const run=createRestrictedConnectedRuntime(config);
assert.equal((await run(req())).status,503);
admitted=true;assert.equal((await run(req())).status,403);
admitted=false;assert.equal((await run(req())).status,503);
assert.equal(calls,0);
console.log("BFIT_RESTRICTED_CONNECTED_RUNTIME_CONTRACT_PASS; default-off, disposable scope, revoked admission, proxy denial; no provider access");
