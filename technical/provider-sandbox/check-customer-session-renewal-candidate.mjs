import assert from "node:assert/strict";
import {createCustomerRenewal} from "./customer-session-renewal-candidate.mjs";
const base="https://plymigufepnnlzgybpuh.supabase.co",key="sb_publishable_fixture-only";
const subject="11111111-1111-4111-8111-111111111111",session="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333";
const start=1797010000,old="fixture-old-refresh-token",fresh="fixture-new-refresh-token";
const binding={ref:"a".repeat(64),account,subject,session,generation:1,issuedAt:start-250,expiresAt:start+300,localUntil:start+600};
const claims={sub:subject,session_id:session,iss:base+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:start,exp:start+600,user_metadata:{admin:true}};
const enc=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt=p=>enc({alg:"ES256"})+"."+enc(p)+".fixture";
const ok={foreground:true,online:true};
let cases=0;
function fixture({patch={},responsePatch={},providerStatus=200,live=true,throwFetch=false,throwCommit=false,logout=false,oversized=false}={}){
 let now=start,current=structuredClone(binding),status="ready",calls=0,checks=0,reservations=0,retirements=0,pair=null;
 const matches=b=>current&&JSON.stringify(b)===JSON.stringify(current);
 const vault={
  async reserve(b){reservations++;if(status!=="ready"||!matches(b))return null;status="pending";return {binding:structuredClone(current),refreshToken:old};},
  async commit(b,next){if(throwCommit)throw Error("fixture");if(status!=="pending"||!matches(b)||now>=b.localUntil)return false;current=next.binding;pair=next;status="ready";return true;},
  async retire(b){retirements++;if(status==="pending"&&matches(b)){status="retired";current=null;}return true;}
 };
 const renew=createCustomerRenewal({enabled:true,publishableKey:key,vault,clock:()=>now,verifyLive:async(b,p)=>{
  checks++;assert.deepEqual(b,binding);assert.equal(p.sub,subject);assert.equal(p.session_id,session);assert.equal(Object.hasOwn(p,"user_metadata"),false);
  if(logout){status="retired";current=null;}return live;
 },fetcher:async(url,o)=>{
  assert.equal(o.redirect,"error");assert.equal(o.cache,"no-store");assert.equal(o.headers.apikey,key);
  if(url===base+"/auth/v1/token?grant_type=refresh_token"){
   calls++;assert.deepEqual(JSON.parse(o.body),{refresh_token:old});assert.equal(o.headers.authorization,undefined);
   if(throwFetch)throw Error("lost response");
   const body={access_token:jwt({...claims,...patch}),refresh_token:fresh,token_type:"bearer",user:{id:subject,email:"fictional@example.invalid"},...responsePatch};
   return new Response(oversized?"x".repeat(65537):JSON.stringify(body),{headers:{"content-type":"application/json"}});
  }
  assert.equal(url,base+"/auth/v1/user");
  return new Response(JSON.stringify({id:claims.sub,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{status:providerStatus,headers:{"content-type":"application/json"}});
 }});
 return {renew,stats:()=>({status,calls,checks,reservations,retirements,pair,current}),setNow:t=>{now=t;},setBinding:b=>{current=b;}};
}
async function check(f,status,b=binding,opts=ok){
 const r=await f.renew(b,opts);assert.deepEqual(r,{status,releaseAdmission:false,trainingAuthorized:false});cases++;return f.stats();
}
let f=fixture();await check(f,"local-only",binding,{foreground:false,online:true});await check(f,"local-only",binding,{foreground:true,online:false});assert.equal(f.stats().reservations,0);
let young={...binding,issuedAt:start-20};f.setBinding(young);await check(f,"renewal-not-needed",young);assert.equal(f.stats().calls,0);
f=fixture();await check(f,"review-required",{...binding,localUntil:start});assert.equal(f.stats().reservations,0);
f=fixture();let s=await check(f,"renewed");assert.equal(s.calls,1);assert.equal(s.checks,1);assert.equal(s.current.generation,2);assert.equal(s.pair.refreshToken,fresh);assert.equal(s.retirements,0);await check(f,"review-required");assert.equal(f.stats().calls,1);
f=fixture();const parallel=await Promise.all([f.renew(binding,ok),f.renew(binding,ok)]);assert.deepEqual(parallel.map(x=>x.status).sort(),["renewed","review-required"]);assert.equal(f.stats().calls,1);cases++;
for(const config of [{throwFetch:true},{throwCommit:true},{live:false},{logout:true},{oversized:true},{providerStatus:401},{providerStatus:503},{patch:{session_id:account}},{patch:{sub:account}},{patch:{iss:"https://foreign.invalid/auth/v1"}},{patch:{iat:start-100}},{patch:{iat:start+1}},{patch:{exp:start}},{patch:{is_anonymous:true}},{responsePatch:{refresh_token:old}},{responsePatch:{refresh_token:null}},{responsePatch:{user:{id:subject,email:"bfit-qa-test@example.com"}}},{responsePatch:{access_token:"invalid"}}]){
 f=fixture(config);s=await check(f,"review-required");assert.equal(s.calls,1);assert.equal(s.status,"retired");assert.equal(s.pair,null);await check(f,"review-required");assert.equal(f.stats().calls,1);
}
const disabled=createCustomerRenewal();assert.equal((await disabled(binding,ok)).status,"review-required");cases++;
console.log("BFIT_CUSTOMER_SESSION_RENEWAL_CANDIDATE_PASS; cases="+cases+"; provider=simulated; vault=simulated; hosted=false; releaseAdmission=false");
