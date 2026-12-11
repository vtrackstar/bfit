import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMixedReceiptReview} from "./hosted-mixed-receipt-candidate.mjs";
import {sha} from "./portable-mixed-codec-candidate.mjs";
const {inventory,signed}=JSON.parse(readFileSync(0,"utf8"));
const e=JSON.parse(signed.envelopeRaw),{account,subject,session}=inventory;
const BASE="https://plymigufepnnlzgybpuh.supabase.co",KEY="sb_publishable_fixture_123456789";
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const authorization="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:subject,session_id:session,iat:1000,exp:1300})+".fixture";
let enabled=true,active=true,epoch=inventory.consentEpoch,alter=null,afterLoad=false;
const response=v=>new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}});
const fetcher=async(url,o)=>{
 assert.equal(o.headers.authorization,authorization);
 if(url===BASE+"/auth/v1/user")return response({id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
 if(url.endsWith("/bfit_qa_session_active"))return response(active);
 if(url.endsWith("/bfit_account_control"))return response({status:"account-state",lifecycle:"active",identityRevision:inventory.identityRevision,consentRevision:inventory.consentRevision,epoch,enabled,uploadAuthorized:false,releaseAdmission:false});
 assert(url.endsWith("/bfit_fixture_mixed_inventory"));if(afterLoad)epoch++;
 return response(alter?{...inventory,...alter}:inventory);
};
const transition=e.purpose==="mixed-transition";
const get=createMixedReceiptReview({publishableKey:KEY,qaAccount:account,qaSubject:subject,fetcher,clock:()=>1001000,transition});
const input=Object.fromEntries(["batchId","baseRevision","baseDigest","finalRevision","finalDigest","bundleDigest"].map(k=>[k,e[k]]));
const expected={status:"fixture-receipt-verified",batchId:e.batchId,revision:e.finalRevision,digest:e.finalDigest,writeAuthorized:false,releaseAdmission:false};
const hold={status:"review-required",releaseAdmission:false};
assert.deepEqual(await get(authorization,input),expected);
for(const patch of [{bundleDigest:"0".repeat(64)},{baseDigest:"0".repeat(64)},{finalDigest:"0".repeat(64)},{batchId:"fixture-provider-unknown"},{baseRevision:e.baseRevision-1},{tag:signed.tag}]){
 assert.deepEqual(await get(authorization,{...input,...patch}),hold);
}
assert.deepEqual(await get(null,input),hold);
enabled=false;assert.deepEqual(await get(authorization,input),hold);enabled=true;
active=false;assert.deepEqual(await get(authorization,input),hold);active=true;
alter={events:inventory.events.slice(0,-1)};assert.deepEqual(await get(authorization,input),hold);alter=null;
afterLoad=true;assert.deepEqual(await get(authorization,input),hold);afterLoad=false;epoch=inventory.consentEpoch;
// Older committed advanced batch can be reconciled after later append.
if(!transition){
const older=inventory.events.map(v=>{try{return JSON.parse(v.body.raw).receipt;}catch{return null;}}).filter(v=>v&&v.finalRevision<e.finalRevision).at(-1);
assert(older);
const prior=inventory.events.filter(v=>v.revision>=older.firstRevision&&v.revision<=older.finalRevision);
assert(prior.every(v=>JSON.parse(v.body.raw).event.domain==="advanced-command"));
const bundle=prior.map(v=>({revision:v.revision,intent:v.intent,baseDigest:v.baseDigest,nextDigest:v.nextDigest,fingerprint:v.fingerprint,body:{format:v.body.format,raw:v.body.raw}}));
const oldInput={batchId:older.batchId,baseRevision:older.firstRevision-1,baseDigest:older.baseDigest,finalRevision:older.finalRevision,finalDigest:prior.at(-1).nextDigest,bundleDigest:await sha(JSON.stringify(bundle))};
assert.equal((await get(authorization,oldInput)).status,"fixture-receipt-verified");
}else{
 const wrong=createMixedReceiptReview({publishableKey:KEY,qaAccount:account,qaSubject:subject,fetcher,clock:()=>1001000});
 assert.deepEqual(await wrong(authorization,input),hold);
}
console.log("MIXED_RECEIPT_RECONCILIATION_PASS; fresh_session=true; exact_prior_receipt=true; no_write_ticket=true; writes=false");
