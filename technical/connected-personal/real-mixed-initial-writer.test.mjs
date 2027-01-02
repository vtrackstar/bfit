import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {createMixedInitialTransactions,mixedInitialReviewDigest} from "./mixed-initial-transactions.mjs";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex");
export async function qualifyMixedInitialWriter({issuer,trialApprovalDigest,claims,account,input,ref,browserFence,confirmations,sql}){
 const config={enabled:true,issuer,trialApprovalDigest,connectLane:connectRealFixtureLane},tx=createMixedInitialTransactions(config);
 const snap=await browserFence.snapshot(input.browserToken,ref);assert(snap);
 // Shape-only historical SQL fixture, not full semantic replay.
 const payload=JSON.stringify([["bfit-first-pushup-v1","{}"],["bfit-nutrition-v1:"+claims.sub,JSON.stringify({schema:1,owner:claims.sub,revision:0,nutrition:{schema:1,owner:claims.sub},habits:{}})]]);
 const review={account,request:randomUUID(),identityRevision:1,consentRevision:0,epoch:1,sourceDigest:sha("fixture-source"),nextDigest:sha(payload),explicitTraining:true,explicitNutrition:true};
 const confirmation=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"mixed-initial-link",requestDigest:await mixedInitialReviewDigest(review)},{explicit:true,browserToken:input.browserToken});assert(confirmation);
 const context={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:confirmation};
 const rows=()=>sql("SELECT (SELECT count(*) FROM bfit_training_candidate.head)||':'||(SELECT count(*) FROM bfit_training_candidate.anchor)||':'||(SELECT count(*) FROM bfit_training_candidate.initial_receipt)");
 let count=0;const pass=x=>{count++;console.log("PASS "+x);},held=r=>assert.equal(r.status,"review-required");
 assert.equal(rows(),"0:0:0");
 held(await tx.write(context,claims,{...review,explicitNutrition:false},payload));held(await tx.write(context,claims,review,payload+" "));pass("mixed writer rejects single scope and modified bytes");
 held(await tx.write(context,claims,review,payload));assert.equal(rows(),"0:0:0");pass("disabled consent blocks writer and rolls back confirmation");
 sql("UPDATE bfit_training_candidate.consent SET enabled=true WHERE account_id='"+account+"'::uuid");
 try{
  held(await tx.write({...context,browserToken:"b".repeat(64)},claims,review,payload));held(await tx.write(context,claims,{...review,request:randomUUID()},payload));pass("wrong browser and changed request cannot consume confirmation");
  sql("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+claims.sub+"'::uuid)");
  try{held(await tx.write(context,claims,review,payload));assert.equal(rows(),"0:0:0");}finally{sql("DELETE FROM public.bfit_account_sync_training_snapshot WHERE user_id='"+claims.sub+"'::uuid");}
  pass("existing legacy snapshot blocks writer");
  held(await tx.receipt(claims,review));pass("missing receipt cannot report successful migration");
  const broken=createMixedInitialTransactions({...config,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(s,a)=>{const v=await db.query(s,a);if(s.startsWith("SELECT bfit_account.customer_link_reviewed_mixed_initial"))throw Error("fixture interruption after inserts");return v;},close:()=>db.close()};}});
  held(await broken.write(context,claims,review,payload));assert.equal(rows(),"0:0:0");pass("interruption after inserts rolls back head anchor receipt and confirmation");
  const uncertain=createMixedInitialTransactions({...config,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(s,a)=>{const v=await db.query(s,a);if(s==="COMMIT")throw Error("lost acknowledgement");return v;},close:()=>db.close()};}});
  assert.equal((await uncertain.write(context,claims,review,payload)).status,"commit-review-required");assert.equal(rows(),"1:1:1");pass("actual mixed writer atomic commit with lost acknowledgement");
  const receipt=await tx.receipt(claims,review);assert.equal(receipt.status,"receipt-verified");assert.equal(receipt.request,review.request);assert.equal(receipt.digest,review.nextDigest);pass("independent restricted receipt lane verifies committed initial history");
  held(await tx.write(context,claims,review,payload));held(await tx.receipt(claims,{...review,sourceDigest:sha("wrong")}));assert.equal(rows(),"1:1:1");pass("no duplicate write or mismatched source receipt");
 }finally{sql("DELETE FROM bfit_training_candidate.initial_receipt; DELETE FROM bfit_training_candidate.anchor; DELETE FROM bfit_training_candidate.head; UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id='"+account+"'::uuid");}
 console.log("PASS "+count+" actual legacy mixed initial writer and receipt transaction scenarios; synthetic payload and manual fixture consent, no hosted admission");
}
