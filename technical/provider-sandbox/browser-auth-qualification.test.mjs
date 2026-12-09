import assert from "node:assert/strict";
import {test} from "node:test";
import {qualify,issuer,checks} from "./browser-auth-qualification.mjs";
const input={key:"sb_publishable_fixture123456789",email:"fixture@example.invalid",password:"fixture-only",confirmed:true};
const access="fixture.access.token.123456",refresh="fixture_refresh_123456";
const login={access_token:access,refresh_token:refresh,token_type:"bearer",user:{id:"fixture"}};
const user={id:"fixture",is_anonymous:false,email_confirmed_at:"2026-12-09T00:00:00Z"};
const steps=[["/user",401],["/token?grant_type=password",200,login],["/user",200,user],["/logout?scope=local",204],["/token?grant_type=refresh_token",400]];
function fixture(sequence){
 const calls=[];const transport=async(url,options)=>{
 const expected=sequence[calls.length];calls.push({url,options});
 assert(expected,"unexpected extra request");assert.equal(url,issuer+expected[0]);
 assert.equal(options.credentials,"omit");assert.equal(options.cache,"no-store");assert.equal(options.redirect,"error");
 assert.equal(options.referrerPolicy,"no-referrer");
 const r=new Response(expected[2]===undefined?null:JSON.stringify(expected[2]),{status:expected[1],headers:{"content-type":"application/json"}});
 Object.defineProperty(r,"url",{value:url});return r;
 };return {calls,transport};
}
test("successful single-account smoke and exact request scope",async()=>{
 const f=fixture(steps);const result=await qualify(input,f.transport);
 assert(checks.every(k=>result[k]===true));assert.equal(result.cleanupUncertain,false);assert.equal(result.trainingWrites,false);assert.equal(result.releaseAdmission,false);
 assert.equal(f.calls.length,5);assert.equal(f.calls[0].options.headers.Authorization,undefined);
 assert.equal(f.calls[2].options.headers.Authorization,"Bearer "+access);assert.equal(f.calls[3].options.headers.Authorization,"Bearer "+access);
 assert.deepEqual(JSON.parse(f.calls[4].options.body),{refresh_token:refresh});
 assert(!JSON.stringify(result).includes(access));
});
test("reject secret key and unconfirmed request without network",async()=>{
 for(const change of [{key:"sb_secret_fixture123456789"},{confirmed:false},{password:""},{email:"bad"}]){
 const f=fixture([]);const r=await qualify({...input,...change},f.transport);assert.equal(f.calls.length,0);assert(checks.every(k=>!r[k]));}
});
test("unexpected anonymous access stops before password",async()=>{
 const f=fixture([["/user",200,user]]);const r=await qualify(input,f.transport);assert.equal(f.calls.length,1);assert.equal(r.passwordSignIn,false);
});
test("foreign verified user refuses identity but cleans session",async()=>{
 const f=fixture([steps[0],steps[1],["/user",200,{...user,id:"foreign"}],steps[3],steps[4]]);
 const r=await qualify(input,f.transport);assert.equal(r.verifiedUser,false);assert.equal(r.localLogout,true);assert.equal(r.refreshRejectedAfterLogout,true);
});
test("anonymous or unconfirmed identity rejected",async()=>{
 for(const change of [{is_anonymous:true},{email_confirmed_at:null}]){
 const f=fixture([steps[0],steps[1],["/user",200,{...user,...change}],steps[3],steps[4]]);
 const r=await qualify(input,f.transport);assert.equal(r.verifiedUser,false);assert.equal(r.localLogout,true);}
});
test("logout failure does not try refresh",async()=>{
 const f=fixture([...steps.slice(0,3),["/logout?scope=local",503]]);const r=await qualify(input,f.transport);
 assert.equal(f.calls.length,4);assert.equal(r.cleanupUncertain,true);assert.equal(r.refreshRejectedAfterLogout,false);
});
test("unexpected refresh attempts cleanup and remains held",async()=>{
 const f=fixture([...steps.slice(0,4),["/token?grant_type=refresh_token",200,login],steps[3]]);
 const r=await qualify(input,f.transport);assert.equal(f.calls.length,6);assert.equal(r.refreshRejectedAfterLogout,false);assert.equal(r.cleanupUncertain,true);
});
test("network failure during sign-in remains uncertain",async()=>{
 const f=fixture([steps[0]]);const r=await qualify(input,async(...args)=>{if(f.calls.length)throw Error("network");return f.transport(...args);});
 assert.equal(r.cleanupUncertain,true);assert.equal(r.passwordSignIn,false);
});
test("unexpected response origin held",async()=>{
 const r=await qualify(input,async()=>new Response(null,{status:401}));assert.equal(r.unauthenticatedRejected,false);
});
