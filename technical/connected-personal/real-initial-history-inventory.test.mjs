import assert from "node:assert/strict";
import {createInitialHistoryInventory} from "./initial-history-inventory.mjs";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
export async function qualifyInitialHistoryInventory({issuer,trialApprovalDigest,claims,account,otherSubject,sql}){
 const config={enabled:true,issuer,trialApprovalDigest,connectLane:connectRealFixtureLane},read=createInitialHistoryInventory(config);
 const b={subject:claims.sub,sessionId:claims.session_id,accountId:account,identityRevision:1};
 let count=0;const pass=n=>{count++;console.log("PASS "+n);};
 const expected={status:"candidate-history-empty",accountId:account,identityRevision:1,consentRevision:0,epoch:1,legacyInventoryVerified:true,legacySnapshotPresent:false,uploadAuthorized:false,releaseAdmission:false};
 assert.deepEqual(await read(b,claims),expected);pass("verified own account candidate history and legacy snapshot presence checked");
 const other=sql("SELECT account_id FROM bfit_account.identity WHERE auth_subject='"+otherSubject+"'::uuid");
 assert.equal(await read({...b,accountId:other},claims),null);assert.equal(await read({...b,identityRevision:2},claims),null);pass("wrong account and stale identity are not empty history");
 assert.equal(await createInitialHistoryInventory({...config,trialApprovalDigest:"b".repeat(64)})(b,claims),null);pass("wrong trial admission is not empty history");
 sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=false");
 try{assert.equal(await read(b,claims),null);}finally{sql("UPDATE bfit_account.customer_release_gate SET restricted_trial_enabled=true");}
 pass("closed release gate is not empty history");
 for(const t of ["head","anchor","event","initial_receipt","customer_journal","erasure_receipt","restore_review"]){
  sql("INSERT INTO bfit_training_candidate."+t+"(account_id) VALUES('"+account+"'::uuid)");
  try{assert.deepEqual(await read(b,claims),{...expected,status:"candidate-history-present"});}finally{sql("DELETE FROM bfit_training_candidate."+t+" WHERE account_id='"+account+"'::uuid");}
  pass("existing "+t+" blocks empty destination classification");
 }
 sql("INSERT INTO bfit_training_candidate.head(account_id) VALUES('"+other+"'::uuid)");
 try{assert.deepEqual(await read(b,claims),expected);}finally{sql("DELETE FROM bfit_training_candidate.head WHERE account_id='"+other+"'::uuid");}
 pass("other account history never affects own inventory");
 sql("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+claims.sub+"'::uuid)");
 try{assert.deepEqual(await read(b,claims),{...expected,status:"candidate-history-present",legacySnapshotPresent:true});}finally{sql("DELETE FROM public.bfit_account_sync_training_snapshot WHERE user_id='"+claims.sub+"'::uuid");}
 pass("legacy snapshot blocks initial migration even without new history");
 sql("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+otherSubject+"'::uuid)");
 try{assert.deepEqual(await read(b,claims),expected);}finally{sql("DELETE FROM public.bfit_account_sync_training_snapshot WHERE user_id='"+otherSubject+"'::uuid");}
 pass("other subject legacy snapshot is not exposed");
 sql("UPDATE bfit_training_candidate.consent SET enabled=true WHERE account_id='"+account+"'::uuid");
 try{assert.equal(await read(b,claims),null);}finally{sql("UPDATE bfit_training_candidate.consent SET enabled=false WHERE account_id='"+account+"'::uuid");}
 pass("enabled consent is not an initial empty destination");
 console.log("PASS "+count+" real Auth scoped initial history inventory scenarios; synthetic history projections, no payload or migration admission");
}
