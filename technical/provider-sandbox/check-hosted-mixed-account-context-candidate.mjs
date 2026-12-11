import assert from "node:assert/strict";
import {createHostedMixedAccountContext} from "./hosted-mixed-account-context-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co",KEY="sb_publishable_fixture_123456789";
const A="11111111-1111-4111-8111-111111111111",S="44444444-4444-4444-8444-444444444444",X="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const enc=v=>Buffer.from(JSON.stringify(v)).toString("base64url");
const auth="Bearer "+enc({alg:"ES256"})+"."+enc({iss:BASE+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,sub:A,session_id:S,iat:1000,exp:1300})+".fixture";
const state={status:"account-state",lifecycle:"active",identityRevision:2,consentRevision:1,epoch:2,enabled:true,uploadAuthorized:false,releaseAdmission:false};
let t=1001000,active=true,current=state,advance=0,denyAccount=false,revokedDuringInspect=false,changedAfterInspect=false,inspections=0,calls=0;
const response=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{"content-type":"application/json"}});
const fetcher=async(url,o)=>{
 calls++;assert.equal(o.headers.authorization,auth);assert.equal(o.headers.apikey,KEY);assert.equal(o.redirect,"error");
 if(url===BASE+"/auth/v1/user")return response({id:A,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"});
 if(url.endsWith("/bfit_qa_session_active"))return response(active);
 assert.equal(url,BASE+"/rest/v1/rpc/bfit_account_control");assert.equal(o.method,"POST");
 const b=JSON.parse(o.body);assert.deepEqual(b,{p_account:b.p_account,p_operation:"inspect",p_identity_revision:null,p_consent_revision:null,p_epoch:null,p_explicit:false});
 inspections++;t+=advance;
 if(revokedDuringInspect)active=false;
 return b.p_account===X&&!denyAccount?response(changedAfterInspect&&inspections%2===0?{...current,epoch:3}:current):response({status:"review-required",releaseAdmission:false});
};
const get=createHostedMixedAccountContext({publishableKey:KEY,fetcher,clock:()=>t});
let n=0;const deny=async fn=>{assert.equal(await fn(),null);n++;};
await deny(()=>get(auth,"bad"));assert.equal(calls,0);
await deny(()=>get(null,X));assert.equal(calls,0);
const a=await get(auth,X);assert.deepEqual(a.context,{account:X,identityRevision:2,consentRevision:1,consentEpoch:2,subject:A,session:S,issuedAt:t,expiresAt:t+30000,qaSessionVerified:true,writeAuthorized:false,releaseAdmission:false});
assert.deepEqual(await a.recheck(),a.context);
await deny(()=>get(auth,A));
for(const patch of [{enabled:false},{lifecycle:"paused"},{releaseAdmission:true},{uploadAuthorized:true},{epoch:0},{identityRevision:0},{extra:true}]){
 current={...state,...patch};await deny(()=>get(auth,X));
}
current={...state,epoch:3};await deny(()=>a.recheck());current=state;
active=false;await deny(()=>a.recheck());active=true;
denyAccount=true;await deny(()=>a.recheck());denyAccount=false;
revokedDuringInspect=true;await deny(()=>get(auth,X));revokedDuringInspect=false;active=true;
inspections=0;changedAfterInspect=true;await deny(()=>get(auth,X));changedAfterInspect=false;
advance=31000;await deny(()=>a.recheck());advance=0;
t=1300000;await deny(()=>a.recheck());
assert.equal(n,17);
console.log("HOSTED_MIXED_ACCOUNT_CONTEXT_MOCK_PASS; denials="+n+"; existing_provider_rpc=true; write_authorized=false; release_admission=false");
