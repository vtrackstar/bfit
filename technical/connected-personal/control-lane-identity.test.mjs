import assert from "node:assert/strict";
import {createControlLaneIdentityInspection} from "./control-lane-identity.mjs";
import {inspectConnectedIdentity} from "./identity-inspection.mjs";
const issuer="https://fictional.supabase.co/auth/v1",now=1800000000,digest="a".repeat(64);
const subject="11111111-1111-4111-8111-111111111111",sessionId="22222222-2222-4222-8222-222222222222",account="33333333-3333-4333-8333-333333333333";
const c={sub:subject,session_id:sessionId,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,iat:now-10,exp:now+200};
const binding={subject,sessionId},LOGIN="bfit_customer_control_login",ROLE="bfit_customer_control_gateway";
const validState={status:"account-state",lifecycle:"active",identityRevision:1,consentRevision:0,epoch:1,enabled:false,uploadAuthorized:false,releaseAdmission:false};
let count=0;
function setup(o={}){
 let role=LOGIN,closed=0,connect=0,trialCalls=0,cleanCalls=0,time=now;
 const values={},queries=[];
 const db={async query(sql,args){
  queries.push(sql);assert(Array.isArray(args));
  if(o.errorAt&&sql.includes(o.errorAt))throw Error("private exception");
  if(sql==="BEGIN"||sql.startsWith("SET LOCAL statement_timeout")||sql.startsWith("SET LOCAL lock_timeout")||sql==="ROLLBACK"||sql==="COMMIT")return [];
  if(sql.startsWith("SELECT current_user=session_user"))return [{original:role===LOGIN,role,login:o.login??LOGIN}];
  if(sql.startsWith("SELECT rolcanlogin"))return [{restricted:o.restricted??true}];
  if(sql.startsWith("SELECT rolname::text"))return (o.memberships??[ROLE]).map(role=>({role}));
  if(sql.startsWith("SELECT pg_has_role"))return [{inherited:o.inherited??false}];
  if(sql.startsWith("SELECT pg_catalog.current_setting")){cleanCalls++;return [Object.fromEntries(Array.from({length:12},(_,i)=>["g"+i,cleanCalls===o.dirtyAt&&(o.dirtyIndex===undefined||o.dirtyIndex===i)?"poison":null]))];}
  if(sql==="SET LOCAL ROLE "+ROLE){role=ROLE;return [];}
  if(sql==="RESET ROLE"){role=LOGIN;return [];}
  if(sql.startsWith("SELECT set_config")){if(args.length)values[sql]=args[0];return [];}
  if(sql.includes("customer_trial_scope_matches")){trialCalls++;assert.equal(args[0],subject);assert.equal(args[1],trialCalls===1?null:account);return [{result:trialCalls!==o.denyTrialAt}]}
  if(sql.includes("customer_own_account"))return [{result:o.own??{status:"own-account-verified",accountId:account,releaseAdmission:false}}];
  if(sql.includes("customer_consent_control")){assert.equal(args[0],account);if(o.expire)time=now+201;return [{result:{...validState,...o.state}}]}
  throw Error("unexpected query");
 },async close(){closed++}};
 const inspect=createControlLaneIdentityInspection({enabled:o.enabled??true,issuer,trialApprovalDigest:digest,connectLane:async lane=>{assert.equal(lane,"control");connect++;return db;},clock:()=>time});
 return {inspect,queries,values,stats:()=>({closed,connect,trialCalls})};
}
async function check(name,o={},claims=c,success=false){
 const f=setup(o),result=await f.inspect(binding,claims);
 if(success){assert.deepEqual(result,{subject,sessionId,active:true,restrictedTrial:true,accountId:account,identityRevision:1,lifecycle:o.state?.lifecycle??"active"});assert(f.queries.includes("COMMIT"));assert(!f.queries.includes("ROLLBACK"));assert.equal(f.stats().trialCalls,3);assert.equal(f.stats().closed,1);assert.equal(f.values["SELECT set_config('bfit.restricted_trial_approval',$1,true)"],digest);assert.deepEqual(JSON.parse(f.values["SELECT set_config('request.jwt.claims',$1,true)"]),c);}
 else{assert.equal(result,null);assert(!f.queries.includes("COMMIT"));if(f.stats().connect){assert(f.queries.includes("ROLLBACK"));assert.equal(f.stats().closed,1);}}
 assert(!f.queries.some(q=>/qa_native_subject|auth\.users|auth\.sessions|INSERT|UPDATE|DELETE/.test(q)));
 count++;console.log("PASS "+name);
}
await check("existing trusted control transaction",{},c,true);
await check("paused account identity-only",{state:{lifecycle:"paused"}},c,true);
await check("disabled",{enabled:false});
await check("missing claims",{},null);
await check("untrusted extra claim",{}, {...c,user_metadata:{admin:true}});
await check("wrong subject",{}, {...c,sub:account});
await check("expired claim",{}, {...c,exp:now});
for(const [name,o] of Object.entries({"wrong login":{login:"other"},"privileged login":{restricted:false},"extra membership":{memberships:[ROLE,"other"]},"inherited gateway":{inherited:true},"dirty initial context":{dirtyAt:1},"dirty role context":{dirtyAt:2},"trial off":{denyTrialAt:1},"account mismatch":{denyTrialAt:2},"trial closes":{denyTrialAt:3},"QA or revoked session":{own:{status:"review-required",releaseAdmission:false}},"consent held":{state:{status:"review-required"}},"deletion held":{state:{lifecycle:"deletion-review"}},"paused but enabled":{state:{lifecycle:"paused",enabled:true}},"upload authority":{state:{uploadAuthorized:true}},"release admission":{state:{releaseAdmission:true}},"zero revision":{state:{identityRevision:0}},"expiry during transaction":{expire:true},"dirty before commit":{dirtyAt:3},"missing narrow grant":{errorAt:"customer_trial_scope_matches"},"database error":{errorAt:"customer_consent_control"}}))await check(name,o);
for(const [name,index] of [["legacy singular JWT",1],["legacy subject",2],["legacy role",3]])for(const phase of [1,2,3,4])await check(name+" poisoned at clean phase "+phase,{dirtyAt:phase,dirtyIndex:index});
const integrated=setup();
const result=await inspectConnectedIdentity("fixture.header.signature",{isolatedEnabled:true,issuer,now:()=>now,verifyProvider:async()=>({claims:{...c,user_metadata:{ignore:true}},user:{id:subject,role:"authenticated",is_anonymous:false,email_confirmed_at:"2026-01-01T00:00:00Z"}}),inspectSession:integrated.inspect});
assert.equal(result.status,"identity-inspected");assert.equal(result.uploadAuthorized,false);assert.deepEqual(JSON.parse(integrated.values["SELECT set_config('request.jwt.claims',$1,true)"]),c);count++;
console.log("PASS "+count+" existing control-lane identity cases; transaction-driver doubles; no hosted permissions changed");
