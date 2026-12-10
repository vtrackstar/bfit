// Existing disposable QA login only; auth sessions created and revoked.
// No enrollment, consent, workout operations or provider credential output.
import assert from "node:assert/strict";
import {createHostedSessionContext} from "./hosted-session-context-candidate.mjs";
const BASE="https://plymigufepnnlzgybpuh.supabase.co";
const KEY="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA";
async function main(){
 assert.equal(process.env.CI,"true");assert.equal(process.env.BFIT_HOSTED_SESSION_CONTEXT,"1");
 const email=process.env.BFIT_SANDBOX_TEST_EMAIL,password=process.env.BFIT_SANDBOX_TEST_PASSWORD;
 delete process.env.BFIT_SANDBOX_TEST_EMAIL;delete process.env.BFIT_SANDBOX_TEST_PASSWORD;
 assert(email==="bfit-qa-test@example.com"&&password?.length>=16);
 const active=new Set();
 const login=async()=>{
  const r=await fetch(BASE+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:KEY,"content-type":"application/json"},body:JSON.stringify({email,password}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  assert(r.ok);const q=await r.json();assert(typeof q.access_token==="string"&&q.access_token.length<=8192);
  const a="Bearer "+q.access_token;active.add(a);return a;
 };
 const logout=async a=>{
  const r=await fetch(BASE+"/auth/v1/logout?scope=local",{method:"POST",headers:{apikey:KEY,authorization:a},redirect:"error",signal:AbortSignal.timeout(10000)});
  assert(r.status===200||r.status===204);active.delete(a);
 };
 const get=createHostedSessionContext({publishableKey:KEY});
 // Probe API schema exposure without returning any identity or training row.
 // 406/PGRST106 specifically proves the requested schema is not exposed.
 const hidden=async(schema,table,authorization)=>{
  const res=await fetch(BASE+"/rest/v1/"+table+"?select=account_id&limit=0",{method:"GET",headers:{apikey:KEY,authorization,"accept-profile":schema},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(res.status!==406){await res.body?.cancel();throw Error("schema isolation not established");}
  const text=await res.text();assert(text.length<=8192);const value=JSON.parse(text);assert.equal(value.code,"PGRST106");
 };

 try{
  assert.equal(await get(null),null);assert.equal(await get("Bearer a.b.c"),null);
  const a=await login(),one=await get(a);assert(one?.context.qaSessionVerified===true);
  await hidden('bfit_account','identity',a);await hidden('bfit_training_candidate','head',a);
  const b=await login(),two=await get(b);assert(two?.context.qaSessionVerified===true);
  assert(one.context.subject===two.context.subject&&one.context.session!==two.context.session);
  assert((await one.recheck())?.qaSessionVerified===true);
  await logout(a);
  assert.equal(await one.recheck(),null);assert.equal(await get(a),null);
  assert((await two.recheck())?.qaSessionVerified===true);
  await logout(b);assert.equal(await two.recheck(),null);
  assert.equal(active.size,0);
  console.log("HOSTED_PRIVATE_SCHEMA_EXPOSURE_PASS; two_schemas_denied=true; limit_zero=true; training_writes=false; release_admission=false");
  console.log("HOSTED_SAME_BEARER_SESSION_CONTEXT_PASS; independent_sessions=true; revoked_context_denied=true; training_writes=false; release_admission=false");
 }finally{for(const a of [...active])await logout(a);}
}
try{await main();}catch{console.error("HOSTED_SESSION_CONTEXT_HOLD");process.exitCode=1;}
