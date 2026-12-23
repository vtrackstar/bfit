import assert from 'node:assert/strict';
import {inspectConnectedIdentity} from './identity-inspection.mjs';
async function runIdentityTests(inspect, assert) {
  const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222",sid="33333333-3333-4333-8333-333333333333",account="44444444-4444-4444-8444-444444444444";
  const issuer="https://fictional.supabase.co/auth/v1",clock=1800000000,token="synthetic.header.signature";
  const claims={iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,sub:a,session_id:sid,iat:clock-1,exp:clock+100};
  const user={id:a,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-01-01T00:00:00.000Z"};
  const session={subject:a,sessionId:sid,active:true,restrictedTrial:true,accountId:account,identityRevision:1,lifecycle:"active"};
  let checks=0;
  const setup=(over={})=>{
    const calls=[];
    const opts={isolatedEnabled:true,issuer,now:()=>clock,
      verifyProvider:async t=>{assert(t===token,"token mismatch");calls.push("provider");return over.claimError||over.userError?null:{claims:{...claims,...over.claims},user:{...user,...over.user}}},
      inspectSession:async p=>{calls.push("db");assert(p.subject===a&&p.sessionId===sid,"wrong trusted binding");if(over.dbThrow)throw Error("sensitive");return {...session,...over.session}},
      ...over.opts};
    return {opts,calls};
  };
  const check=async (name,over={},expected="identity-review-required",input=token)=>{
    const {opts,calls}=setup(over);
    const r=await inspect(input,opts);
    assert(r.status===expected,name+": "+JSON.stringify(r));assert(r.uploadAuthorized===false&&r.releaseAdmission===false,name+" authority");
    if(expected==="identity-review-required")assert(Object.keys(r).sort().join(",")==="releaseAdmission,status,uploadAuthorized",name+" leaks details");
    checks++;return {r,calls};
  };
  const ok=await check("valid",{},"identity-inspected");
  assert(ok.r.accountId===account&&ok.calls.join(",")==="provider,db","successful chain");
  await check("paused",{session:{lifecycle:"paused"}},"identity-inspected");
  const off=await check("default off",{opts:{isolatedEnabled:false}});
  assert(off.calls.length===0,"disabled must be inert");
  await check("unconfigured",{opts:{issuer:"https://attacker.example/auth/v1"}});
  await check("not JWT",{},undefined,"garbage");
  await check("oversize",{},undefined,"a".repeat(8193));
  for(const [key,value] of Object.entries({iss:"https://other.supabase.co/auth/v1",aud:"anon",role:"service_role",is_anonymous:true,sub:"bad",session_id:"bad",iat:clock+1,exp:clock})) await check("bad claim "+key,{claims:{[key]:value}});
  await check("stale",{claims:{iat:clock-301}});
  await check("long lived",{claims:{exp:clock+3600}});
  await check("verification failed",{claimError:{message:"bad signature"}});
  await check("provider unavailable",{userError:{message:"private"}});
  for(const [key,value] of Object.entries({id:b,role:"anon",is_anonymous:true,email_confirmed_at:null}))await check("bad user "+key,{user:{[key]:value}});
  await check("confirmation within current UTC second",{user:{email_confirmed_at:new Date(clock*1000+789).toISOString()}},"identity-inspected");
  await check("confirmation next UTC second",{user:{email_confirmed_at:new Date((clock+1)*1000).toISOString()}});
  await check("future confirmation",{user:{email_confirmed_at:"2099-01-01T00:00:00Z"}});
  for(const [key,value] of Object.entries({subject:b,sessionId:b,active:false,restrictedTrial:false,accountId:"bad",identityRevision:-1,lifecycle:"deletion-review"}))await check("bad db "+key,{session:{[key]:value}});
  await check("db unavailable",{dbThrow:true});
  let ticks=0;await check("expiry during lookup",{opts:{now:()=>ticks++===0?clock:clock+101}});
  await check("provider exception",{opts:{verifyProvider:()=>{throw Error("private")}}});
  const [x,y]=await Promise.all([check("concurrent good",{},"identity-inspected"),check("concurrent bad",{user:{id:b}})]);
  assert(x.calls.join(",")==="provider,db"&&y.calls.join(",")==="provider","isolated requests");
  return checks;
}
const passed=await runIdentityTests(inspectConnectedIdentity,(ok,msg)=>assert.ok(ok,msg));
console.log(`PASS ${passed} isolated identity scenarios (provider doubles; no hosted Auth or device evidence)`);
