import {test} from "node:test";
import assert from "node:assert/strict";
import {handler} from "./edge-auth-boundary-candidate.mjs";
const now=1700000000,sub="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",sid="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const proof={verified:true,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",alg:"ES256",sub,session_id:sid,iat:now-1,exp:now+300};
const session={subject:sub,sessionId:sid,active:true,checkedAt:now,expires:now+120};
const url="https://fixture.invalid/auth-review";
const request=(options={})=>new Request(options.url??url,{method:options.method??"POST",headers:options.headers??{authorization:"Bearer a.b.c"},body:options.body});
function fixture(overrides={}){
 let verified=0,checked=0;
 const run=handler({fictional:true,clock:()=>now,verifyToken:async token=>{verified++;assert.equal(token,"a.b.c");return proof;},checkSession:async(p,t)=>{checked++;assert.deepEqual(p,proof);assert.equal(t,now);return session;},...overrides});
 return {run,counts:()=>[verified,checked]};
}
async function expectResponse(response,status,success=false){
 assert.equal(response.status,status);
 assert.equal(response.headers.get("cache-control"),"no-store");
 assert.equal(response.headers.get("x-content-type-options"),"nosniff");
 assert.equal(response.headers.get("referrer-policy"),"no-referrer");
 assert.equal(response.headers.has("access-control-allow-origin"),false);
 assert.equal(response.headers.has("set-cookie"),false);
 assert.deepEqual(await response.json(),{status:success?"fictional-session-reviewed":"review-required",releaseAdmission:false,trainingWrites:false});
}
test("valid fictional proof and session return minimal response",async()=>{
 const f=fixture();await expectResponse(await f.run(request()),200,true);assert.deepEqual(f.counts(),[1,1]);
});
test("deployment gate fails closed",async()=>{
 const f=fixture({fictional:false});await expectResponse(await f.run(request()),503);assert.deepEqual(f.counts(),[0,0]);
 await expectResponse(await handler()(request()),503);
});
test("disallowed HTTP methods never reach adapters",async()=>{
 const f=fixture();for(const method of ["GET","HEAD","PUT","DELETE","OPTIONS","PATCH"]){await expectResponse(await f.run(request({method})),405);}
 assert.deepEqual(f.counts(),[0,0]);
});
test("query, body, cookies and browser origin denied before adapters",async()=>{
 const f=fixture();
 for(const opts of [{url:url+"?subject=other"},{url:url+"#other"},{body:"{}"},{body:""},{headers:{authorization:"Bearer a.b.c",cookie:"session=fixture"}},{headers:{authorization:"Bearer a.b.c",origin:"https://fixture.invalid"}},{headers:{authorization:"Bearer a.b.c",origin:"null"}}]){
 await expectResponse(await f.run(request(opts)),opts.headers?.origin?403:400);
 }
 assert.deepEqual(f.counts(),[0,0]);
});
test("malformed authorization never reaches adapters",async()=>{
 const f=fixture();
 for(const auth of ["","Basic a.b.c","Bearer a.b","Bearer a.b.c.d","Bearer a..c","Bearer a.b.c, Bearer d.e.f","Bearer "+"a".repeat(8200)+".b.c","Bearer a.b.c="]){
 await expectResponse(await f.run(request({headers:{authorization:auth}})),401);
 }
 assert.deepEqual(f.counts(),[0,0]);
});
test("invalid provider proof never reaches session adapter",async()=>{
 for(const p of [null,{...proof,verified:false},{...proof,iss:"https://wrong.invalid"},{...proof,aud:"anon"},{...proof,alg:"HS256"},{...proof,sub:"invalid"},{...proof,session_id:"invalid"},{...proof,iat:now-301},{...proof,iat:now+1},{...proof,exp:now},{...proof,exp:now+3601},{...proof,iat:"1700000000"}]){
 const f=fixture({verifyToken:async()=>p});await expectResponse(await f.run(request()),401);assert.deepEqual(f.counts(),[0,0]);
 }
});
test("foreign, stale, revoked and expired sessions rejected",async()=>{
 for(const s of [null,{...session,subject:sid},{...session,sessionId:sub},{...session,active:false},{...session,checkedAt:now-1},{...session,expires:now},{...session,expires:proof.exp+1},{...session,expires:String(now+1)}]){
 const f=fixture({checkSession:async()=>s});await expectResponse(await f.run(request()),401);
 }
});
test("adapter exceptions and invalid clock return sanitized hold",async()=>{
 for(const overrides of [{clock:()=>NaN},{verifyToken:async()=>{throw Error("fictional-sensitive-value");}},{checkSession:async()=>{throw Error("fictional-sensitive-value");}}]){
 await expectResponse(await fixture(overrides).run(request()),503);
 }
});
