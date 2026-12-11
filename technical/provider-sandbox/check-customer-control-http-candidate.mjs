// No network or real user data. Exact injected provider and SQL boundaries.
import assert from "node:assert/strict";
import {createCustomerControlHttp} from "./customer-control-http-candidate.mjs";
const base="https://plymigufepnnlzgybpuh.supabase.co",url="https://fixture.invalid/private/customer-control",key="sb_publishable_fixture-only";
const subject="11111111-1111-4111-8111-111111111111",session="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333";
let now=1797010000,providerCalls=0,execCalls=0,providerStatus=200,wrongUser=false,override=null,observed=null;
const claims={sub:subject,session_id:session,iss:base+"/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:now-1,exp:now+300,user_metadata:{role:"administrator"}};
const part=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=(p=claims)=>"Bearer "+part({alg:"ES256"})+"."+part(p)+".fixture";
const state={status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:0,epoch:1,enabled:false,uploadAuthorized:false,releaseAdmission:false};
const enroll={status:"account-ready",accountId:account,revision:1,consent:state,uploadAuthorized:false,releaseAdmission:false};
const handler=createCustomerControlHttp({enabled:true,publishableKey:key,clock:()=>now,fetcher:async(u,o)=>{
 providerCalls++;assert.equal(u,base+"/auth/v1/user");assert.equal(o.redirect,"error");assert.equal(o.cache,"no-store");assert.equal(o.headers.apikey,key);assert.match(o.headers.authorization,/^Bearer /);
 return new Response(JSON.stringify({id:wrongUser?account:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"fixture"}),{status:providerStatus,headers:{"content-type":"application/json"}});
},execute:async c=>{execCalls++;observed=c;return override??(c.name==="enroll"?enroll:c.args[1]==="inspect"?state:{...state,status:"control-applied",lifecycle:c.args[1]==="pause"?"paused":c.args[1]==="request-deletion"?"deletion-review":"active",identityRevision:c.args[2]+1,consentRevision:c.args[3]+1,epoch:c.args[4]+1,enabled:c.args[1]==="enable-sync"});}});
let n=0;
async function check(v,status,{authorization=token(),headers={},target=url,method="POST",raw=null,h=handler,providerDelta,execDelta}={}){
 const p=providerCalls,e=execCalls;
 const r=await h(new Request(target,{method,headers:{authorization,"content-type":"application/json",...headers},...(method==="POST"?{body:raw??JSON.stringify(v)}:{})}));
 assert.equal(r.status,status);assert.equal(r.headers.get("cache-control"),"no-store");assert.equal(r.headers.get("access-control-allow-origin"),null);
 const b=await r.json();assert.equal(b.releaseAdmission,false);
 if(status!==200)assert.deepEqual(b,{status:"review-required",releaseAdmission:false});
 if(providerDelta!==undefined)assert.equal(providerCalls-p,providerDelta);
 if(execDelta!==undefined)assert.equal(execCalls-e,execDelta);
 n++;return b;
}
const e={operation:"enroll",explicit:true},i={operation:"inspect",account};
await check(e,503,{h:createCustomerControlHttp(),providerDelta:0,execDelta:0});
await check(e,200,{providerDelta:1,execDelta:1});
assert.deepEqual(observed.args,[true]);assert.equal(observed.name,"enroll");assert.deepEqual(Object.keys(observed.claims),["sub","session_id","iss","aud","role","is_anonymous","iat","exp"]);assert.equal(observed.claims.sub,subject);assert.ok(Object.isFrozen(observed.claims)&&Object.isFrozen(observed.args)&&Object.isFrozen(observed));
await check(i,200);assert.deepEqual(observed.args,[account,"inspect",null,null,null,false]);
for(const operation of ["enable-sync","pause","resume","request-deletion"])await check({operation,account,identityRevision:1,consentRevision:0,epoch:1,explicit:true},200);
for(const v of [{...e,subject},{...e,explicit:false},{...i,role:"postgres"},{...i,account:"foreign"},{operation:"append",account},{operation:"initialize",account},{operation:"enable-sync",account,identityRevision:1,consentRevision:0,epoch:1,explicit:"true"},{operation:"pause",account,identityRevision:0,consentRevision:0,epoch:1,explicit:true},null,[]])await check(v,400,{providerDelta:0,execDelta:0});
for(const o of [{headers:{origin:"https://fixture.invalid"}},{headers:{cookie:"session=fixture"}},{target:url+"?x=1"},{target:"https://fixture.invalid/other"}])await check(e,400,{...o,providerDelta:0,execDelta:0});
await check(e,405,{method:"GET",providerDelta:0,execDelta:0});
await check(e,401,{authorization:"Bearer invalid",providerDelta:0,execDelta:0});
for(const p of [{...claims,iat:now-301},{...claims,exp:now},{...claims,role:"service_role"},{...claims,is_anonymous:true},{...claims,iss:"https://foreign.invalid/auth/v1"}])await check(e,401,{authorization:token(p),providerDelta:0,execDelta:0});
await check(e,409,{raw:"x".repeat(2049),providerDelta:0,execDelta:0});
providerStatus=401;await check(e,401,{execDelta:0});providerStatus=503;await check(e,503,{execDelta:0});providerStatus=200;wrongUser=true;await check(e,401,{execDelta:0});wrongUser=false;
override={...enroll,uploadAuthorized:true};await check(e,409,{execDelta:1});override={...enroll,token:"fixture"};await check(e,409,{execDelta:1});override={status:"review-required",releaseAdmission:false};await check(i,409,{execDelta:1});override=null;
console.log("BFIT_PRIVATE_CUSTOMER_CONTROL_HTTP_PASS; cases="+n+"; provider=simulated; executor=simulated; deployed=false; releaseAdmission=false");
