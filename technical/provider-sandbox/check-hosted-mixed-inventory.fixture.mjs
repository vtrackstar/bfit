import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMixedInventoryLoader} from "./hosted-mixed-inventory-candidate.mjs";
const {result,snapshot}=JSON.parse(readFileSync(0,"utf8"));
const {account,subject,session,identityRevision,consentRevision,consentEpoch}=result;
const context={account,subject,session,identityRevision,consentRevision,consentEpoch};
let response=result,calls=0;
const authorization="Bearer fixture-token",publishableKey="sb_publishable_fixture_123456789";
const fetcher=async(url,o)=>{
 calls++;assert(url.endsWith("/rest/v1/rpc/bfit_fixture_mixed_inventory"));assert.equal(o.headers.authorization,authorization);assert.equal(o.headers.apikey,publishableKey);
 assert.equal(o.redirect,"error");assert.equal(o.cache,"no-store");
 assert.deepEqual(JSON.parse(o.body),{p_account:account,p_identity_revision:identityRevision,p_consent_revision:consentRevision,p_epoch:consentEpoch});
 return new Response(JSON.stringify(response),{headers:{"content-type":"application/json"}});
};
const load=createMixedInventoryLoader({publishableKey,authorization,qaAccount:account,qaSubject:subject,fetcher});
assert.equal(await load({...context,account:subject}),null);assert.equal(calls,0);
assert.deepEqual(await load(context),snapshot);
for(const change of [{session:subject},{consentEpoch:consentEpoch+1},{releaseAdmission:true},{events:result.events.slice(0,-1)},{head:{...result.head,digest:"0".repeat(64)}}]){
 response={...result,...change};assert.equal(await load(context),null);
}
console.log("MIXED_INVENTORY_HTTP_CONTRACT_PASS; actual_sql_response=true; synthetic_http=true; writes=false");
