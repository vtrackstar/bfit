import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex");
export async function qualifyScopedInitialWriter({claims,account,otherSubject,input,ref,browserFence,confirmations,sql,trialApprovalDigest}){
 const snap=await browserFence.snapshot(input.browserToken,ref);assert(snap);
 const make=async(domain,raw,request=randomUUID())=>{
  const source=sha("fixture-source"),checkpoint=sha("fixture-checkpoint"),digest=sha(raw);
  const requestDigest=sha(JSON.stringify(["bfit-scoped-initial-review-v1",account,request,1,0,1,source,digest,domain,checkpoint,true]));
  const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-initial-link",requestDigest},{explicit:true,browserToken:input.browserToken});assert(token);
  return {domain,raw,request,source,checkpoint,digest,token};
 };
 async function run(lane,statement,args,rollback=false){
  let db;try{
   db=connectRealFixtureLane(lane);await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE "+(lane==="writer"?"bfit_customer_native_write_gateway":"bfit_customer_receipt_gateway"),[]);
   await db.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);await db.query("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   const v=await db.query(statement,args);assert.equal(v.length,1);await db.query(rollback?"ROLLBACK":"COMMIT",[]);return v[0].result;
  }catch{return {status:"review-required"};}finally{if(db){try{await db.query("ROLLBACK",[]);}catch{}await db.close();}}
 }
 const write=(x,{browser=input.browserToken,raw=x.raw,domain=x.domain,explicit=true,rollback=false}={})=>run("writer","SELECT bfit_account.customer_scoped_initial_write($1,$2,$3,$4,$5::uuid,$6::uuid,$7,$8,$9,$10,$11,$12,$13,$14,"+(explicit?"true":"false")+") AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,x.request,1,0,1,sha(x.token),domain,x.source,x.checkpoint,raw],rollback);
 const receipt=(x,aid=account)=>run("receipt","SELECT bfit_account.customer_scoped_initial_receipt($1::uuid,$2,$3::uuid,$4,$5,$6) AS result",[aid,x.domain,x.request,x.source,x.checkpoint,x.digest]);
 const count=()=>sql("SELECT (SELECT count(*) FROM bfit_training_candidate.scoped_consent)||':'||(SELECT count(*) FROM bfit_training_candidate.scoped_initial)");
 let n=0;const pass=x=>{n++;console.log("PASS "+x);},held=v=>assert.equal(v.status,"review-required");
 const training=JSON.stringify([["bfit-personal-programs-v1",'{"schema":1,"programs":[]}'],["bfit-personal-session-history-v1",'{"schema":1,"attempts":[]}']]);
 const nutrition=JSON.stringify([["bfit-nutrition-v1:"+claims.sub,JSON.stringify({schema:1,owner:claims.sub,revision:0,nutrition:{schema:1,owner:claims.sub},habits:{}})]]);
 const a=await make("training",training),b=await make("nutrition",nutrition);
 try{
  assert.equal(count(),"0:0");held(await receipt(a));pass("missing scoped receipt never claims successful migration");
  held(await write(a,{explicit:false}));held(await write(a,{browser:"b".repeat(64)}));held(await write(a,{raw:training+" "}));held(await write(a,{domain:"nutrition"}));assert.equal(count(),"0:0");pass("explicit scoped consent, browser, domain and exact payload required");
  sql("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+claims.sub+"'::uuid)");
  try{held(await write(a));assert.equal(count(),"0:0");}finally{sql("DELETE FROM public.bfit_account_sync_training_snapshot WHERE user_id='"+claims.sub+"'::uuid");}
  pass("legacy destination holds scoped writer and confirmation rolls back");
  assert.equal((await write(a,{rollback:true})).status,"committed");assert.equal(count(),"0:0");held(await receipt(a));pass("rollback erases both scoped consent and record, retains confirmation");
  assert.equal((await write(a)).status,"committed");assert.equal(count(),"1:1");assert.equal(sql("SELECT domain FROM bfit_training_candidate.scoped_consent"),"training");assert.equal((await receipt(a)).status,"receipt-verified");pass("training-only initial consent and receipt commit without nutrition");
  held(await write(a));const dup=await make("training",training);held(await write(dup));assert.equal(count(),"1:1");pass("duplicate domain and replay never overwrite");
  const other=sql("SELECT account_id FROM bfit_account.identity WHERE auth_subject='"+otherSubject+"'::uuid");held(await receipt(a,other));held(await receipt({...a,checkpoint:sha("other")}));pass("independent receipt rejects wrong account and checkpoint");
  assert.equal((await write(b)).status,"committed");assert.equal(count(),"2:2");assert.equal((await receipt(b)).status,"receipt-verified");assert.equal((await receipt(a)).status,"receipt-verified");pass("nutrition can link separately without replacing training");
  assert.equal(sql("SELECT enabled FROM bfit_training_candidate.consent WHERE account_id='"+account+"'::uuid"),"f");pass("legacy global consent remains disabled");
 }finally{sql("DELETE FROM bfit_training_candidate.scoped_initial; DELETE FROM bfit_training_candidate.scoped_consent");}
 console.log("PASS "+n+" real scoped initial writer and receipt cases; structural SQL fixtures, no semantic or hosted admission");
}
