import assert from "node:assert/strict";
import {createCoachTeamAccountGateway} from "./coach-team-account-gateway.mjs";

const ORIGIN="https://bfit.example";
const calls=[];
let sessionActive=true, membershipActive=true, serviceActive=true, membershipEpoch=2, writeCount=0, sessionExpiryOffset=60, authorityOverride={};
const tx={marker:"one-transaction"};
const gateway=createCoachTeamAccountGateway({
 origin:ORIGIN,
 withTransaction:async fn=>fn(tx),
 resolveTrustedSession:async(req,transaction,now)=>{
  assert.equal(transaction,tx);
  return sessionActive?{
   accountSubject:"auth-user-1",accountId:"account-1",sessionId:"session-1",
   active:true,expiresAt:now+sessionExpiryOffset
  }:null;
 },
 authorizeWorkspaceAction:async(transaction,request)=>{
  assert.equal(transaction,tx);calls.push({...request});
  return membershipActive?{
   allowed:true,tenant:"tenant-1",actor:request.accountSubject,accountId:request.accountId,
   workspace:request.workspace,occurrence:request.occurrence,
   subject:request.subject,action:request.action,mode:"team",
   serviceActive, membershipEpoch,subjectEpoch:request.subject===null?null:4,
   serverScope:{groupOnly:true,athletes:["athlete-1"]},...authorityOverride
  }:null;
 },
 readCanonicalProjection:async(transaction,{scope})=>{
  assert.equal(transaction,tx);return {view:"attendance",actor:scope.actor,athletes:["athlete-1"]};
 },
 writeCanonicalCommand:async(transaction,{scope,command})=>{
  assert.equal(transaction,tx);writeCount++;return {receipt:command.id,scope:scope.action};
 },
 now:()=>1000
});
const request=(body,headers={})=>new Request(ORIGIN+"/bfit/api/coach-team",{
 method:"POST",headers:{
  origin:ORIGIN,"sec-fetch-site":"same-origin","content-type":"application/json",
  "content-length":String(new TextEncoder().encode(JSON.stringify(body)).length),
  ...headers
 },body:JSON.stringify(body)
});
const read={operation:"read-assignment",workspace:"workspace-1",occurrence:"practice-1",subject:"athlete-1"};
let response=await gateway(request(read));
assert.equal(response.status,200);
assert.deepEqual(await response.json(),{status:"ok",result:{view:"attendance",actor:"auth-user-1",athletes:["athlete-1"]}});
assert.equal(calls.at(-1).accountSubject,"auth-user-1");
assert.equal(calls.at(-1).action,"view-assignment");

response=await gateway(request({...read,actor:"attacker"}));
assert.equal(response.status,403,"caller-selected actor is rejected");
response=await gateway(request({...read,tenant:"tenant-attacker"}));
assert.equal(response.status,403,"caller-selected tenant is rejected");
response=await gateway(request({...read,role:"head-coach"}));
assert.equal(response.status,403,"caller-selected role is rejected");
response=await gateway(request({...read,grants:["attendance"]}));
assert.equal(response.status,403,"caller-selected grants are rejected");

membershipActive=false;
response=await gateway(request(read));
assert.equal(response.status,403,"revoked membership is denied on next request");
membershipActive=true;serviceActive=false;
response=await gateway(request(read));
assert.equal(response.status,403,"inactive service lifecycle is denied");
serviceActive=true;membershipEpoch=0;
response=await gateway(request(read));
assert.equal(response.status,403,"stale membership epoch is denied");
membershipEpoch=2;sessionActive=false;
response=await gateway(request(read));
assert.equal(response.status,403,"inactive trusted session is denied");
sessionActive=true;

// Current-session expiry and each authorization binding are independently fail-closed.
sessionExpiryOffset=0;
response=await gateway(request(read));
assert.equal(response.status,403,"expired session is denied at request time");
sessionExpiryOffset=60;
for (const [field,value,label] of [
 ["actor","other-user","actor mismatch"],
 ["accountId","other-account","account-to-session mismatch"],
 ["workspace","other-workspace","workspace mismatch"],
 ["occurrence","other-occurrence","occurrence mismatch"],
 ["subject","other-athlete","subject mismatch"],
 ["action","attendance","action mismatch"],
 ["subjectEpoch",0,"stale subject epoch"]
]) {
 authorityOverride={ [field]:value };
 response=await gateway(request(read));
 assert.equal(response.status,403,label+" is denied");
}
authorityOverride={subjectEpoch:1};
response=await gateway(request({...read,subject:null}));
assert.equal(response.status,403,"subjectless authority cannot carry an athlete epoch");
authorityOverride={};

const write={operation:"record-attendance",workspace:"workspace-1",occurrence:"practice-1",
 subject:"athlete-1",command:{id:"attendance-op-1",state:"present"}};
response=await gateway(request(write));
assert.equal(response.status,200);assert.equal(writeCount,1);
assert.equal(calls.at(-1).action,"attendance");
assert.equal(response.headers.get("cache-control"),"private, no-store");
response=await gateway(request({...write,actor:"spoofed"}));
assert.equal(response.status,403);assert.equal(writeCount,1,"spoofed retry never reaches canonical writer");

response=await gateway(request(read,{origin:"https://attacker.example"}));
assert.equal(response.status,403,"cross-origin request denied");
response=await gateway(request(read,{"sec-fetch-site":"cross-site"}));
assert.equal(response.status,403,"cross-site fetch denied");
response=await gateway(request(read,{"content-type":"text/plain"}));
assert.equal(response.status,403,"non-JSON request denied");

const oversized=JSON.stringify({...read,workspace:"x".repeat(140000)});
response=await gateway(new Request(ORIGIN+"/bfit/api/coach-team",{method:"POST",headers:{
 origin:ORIGIN,"sec-fetch-site":"same-origin","content-type":"application/json"
 },body:oversized}));
assert.equal(response.status,403,"oversized body denied");

assert.throws(()=>createCoachTeamAccountGateway({origin:ORIGIN}), /requires existing trusted host dependencies/);
console.log(JSON.stringify({checks:26,scope:"injected host-contract qualification; no real session provider, membership DB, or canonical store attached",releaseAdmission:false}));
