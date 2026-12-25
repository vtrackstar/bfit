// Real disposable integration: no customer data upload, no hosted changes.
import assert from "node:assert/strict";
import {createControlLaneConsentMutation,controlReviewDigest} from "./control-lane-consent.mjs";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
const held=r=>assert.equal(r.status,"review-required");
export async function qualifyConsentTransaction({issuer,trialApprovalDigest,browserFence,confirmations,verifyProvider,vault,input,ref,account,sql,inspect}){
 const raw=await vault.get(ref),proof=await verifyProvider(raw.authorization.slice(7));assert(proof);
 const claims=Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,proof.claims[k]])));
 const snap=await browserFence.snapshot(input.browserToken,ref);assert(snap);
 const make=(operation,ir,cr,epoch)=>({account,operation,identityRevision:ir,consentRevision:cr,epoch,explicit:true});
 const grant=async review=>{const requestDigest=await controlReviewDigest(review);assert(requestDigest);const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:review.operation,requestDigest},{explicit:true,browserToken:input.browserToken});assert(token);return {...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:token};};
 const config={enabled:true,issuer,trialApprovalDigest,connectLane:connectRealFixtureLane},mutate=createControlLaneConsentMutation(config);
 const state=()=>sql("SELECT lifecycle||':'||revision||':'||(SELECT revision||':'||epoch||':'||enabled FROM bfit_training_candidate.consent WHERE account_id=i.account_id) FROM bfit_account.identity i WHERE account_id='"+account+"'::uuid");
 let count=0;const pass=n=>{count++;console.log("PASS "+n);};
 assert.equal(state(),"active:1:0:1:false");
 const pause=make("pause",1,0,1),p=await grant(pause);
 held(await mutate({...p,browserToken:"b".repeat(64)},claims,pause));held(await mutate({...p,generation:p.generation+1},claims,pause));
 assert.equal(state(),"active:1:0:1:false");pass("wrong browser or generation cannot consume control confirmation or modify consent");
 held(await mutate(p,claims,{...pause,operation:"resume"}));assert.equal(state(),"active:1:0:1:false");
 pass("confirmation bound to reviewed operation and exact revisions");
 const stale=make("pause",2,0,1),st=await grant(stale);held(await mutate(st,claims,stale));assert.equal(state(),"active:1:0:1:false");
 pass("stale identity revision rolls back control and token consumption");
 const denied=createControlLaneConsentMutation({...config,trialApprovalDigest:"b".repeat(64)});held(await denied(p,claims,pause));assert.equal(state(),"active:1:0:1:false");
 pass("wrong trial digest rolls back confirmation consumption");
 const a=await mutate(p,claims,pause);assert.equal(a.status,"control-applied");assert.equal(state(),"paused:2:1:2:false");
 held(await mutate(p,claims,pause));pass("pause commits exact control and token once, replay rejected");
 const resume=make("resume",2,1,2),r=await grant(resume);
 const results=await Promise.all([mutate(r,claims,resume),mutate(r,claims,resume)]);
 assert.equal(results.filter(v=>v.status==="control-applied").length,1);assert.equal(state(),"active:3:2:3:false");
 pass("concurrent resume consumes one confirmation and leaves sync disabled");
 const next=make("pause",3,2,3),n=await grant(next);
 const broken=createControlLaneConsentMutation({...config,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(s,a)=>{if(s.startsWith("SELECT bfit_account.customer_consent_control"))throw Error("injected before mutation");return db.query(s,a);},close:()=>db.close()};}});
 held(await broken(n,claims,next));assert.equal(state(),"active:3:2:3:false");
 const applied=await mutate(n,claims,next);assert.equal(applied.status,"control-applied");assert.equal(state(),"paused:4:3:4:false");
 pass("transport failure before mutation rolls back token and account transaction");
 const last=make("resume",4,3,4),l=await grant(last);
 const uncertain=createControlLaneConsentMutation({...config,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(s,a)=>{const rows=await db.query(s,a);if(s==="COMMIT")throw Error("injected acknowledgement loss");return rows;},close:()=>db.close()};}});
 assert.equal((await uncertain(l,claims,last)).status,"commit-review-required");assert.equal(state(),"active:5:4:5:false");held(await mutate(l,claims,last));
 pass("ambiguous commit requires readback; replay cannot duplicate mutation");
 const final=make("pause",5,4,5),pending=await grant(final);
 // Race: hold before the SQL admission; logout wins and invalidates both.
 let entered,release;const waiting=new Promise(r=>{entered=r}),resumeWait=new Promise(r=>{release=r});
 const delayed=createControlLaneConsentMutation({...config,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(s,a)=>{if(s.startsWith("SELECT bfit_customer_state.consume_control_confirmation")){entered();await resumeWait;}return db.query(s,a);},close:()=>db.close()};}});
 const attempt=delayed(pending,claims,final);await waiting;assert(await browserFence.logout(input.browserToken));release();held(await attempt);
 assert.equal(state(),"active:5:4:5:false");assert(await vault.verifyRetired(ref));assert.equal((await inspect(input)).status,"identity-review-required");
 pass("logout before transaction admission prevents account mutation");
 // Real Auth provider session is separately revoked by caller; test-only reset
 // of consent revisions after assertions keeps enrollment baseline fixtures independent.
 console.log("PASS "+count+" real transaction-bound account control scenarios; no upload or release admission");
 return count;
}
