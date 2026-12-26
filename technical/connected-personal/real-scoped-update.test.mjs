import assert from "node:assert/strict";
import {createConnectedPersonalRuntime} from "./connected-personal-runtime.mjs";
import {createConnectedSyncRoute} from "./connected-sync-route.mjs";
import {createRestoredLocalEvidence} from "./restored-local-evidence.mjs";
import {createDisposableImportedHistoryAuthority} from "./imported-history-authority.mjs";
import {composeHistoricalAuthority} from "./unified-candidate.mjs";
import {exportHistoricalCheckpoint,beginHistoricalImport,previewHistoricalImportAction,confirmHistoricalImportAction} from "../workout-import/history-import-workflow.mjs";
import {readFileSync} from "node:fs";
import {createBoundedLaneConnector} from "./bounded-lane-connector.mjs";
import {createBoundedHistoryReader} from "./bounded-history-reader.mjs";
import {performance} from "node:perf_hooks";
import {benchmarkScopedStorage} from "./fixtures/scoped-storage-benchmark.mjs";
import {reviewScopedDeltaStorage,replayScopedDeltaHistory} from "./scoped-delta-storage.mjs";
import {measureScopedHistoryCapacity} from "./scoped-history-capacity.mjs";
import {reviewMatchingRecoveryHead} from "./scoped-recovery-match.mjs";
import {createControlLaneConsentMutation,controlReviewDigest} from "./control-lane-consent.mjs";
import {transition,encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {note} from "../nutrition/nutrition-core.mjs";
import {createScopedUpdateTransactions} from "./scoped-update-transactions.mjs";
import {createScopedHistoryReader} from "./scoped-history-reader.mjs";
import {createScopedHistoryAtConsentReader} from "./scoped-history-at-consent.mjs";
import {createScopedUpdateAtConsentTransactions} from "./scoped-update-at-consent.mjs";
import {reviewVerifiedScopedHistory,reviewConflictFromVerifiedHistory} from "./scoped-history-review.mjs";
import {randomUUID,createHash} from "node:crypto";
import {connectRealFixtureLane} from "./fixtures/state-psql-driver.mjs";
const sha=v=>createHash("sha256").update(v).digest("hex");
export async function qualifyScopedUpdate({claims,account,input,ref,browserFence,confirmations,sql,trialApprovalDigest,connectedRequest,billing}){
 const snap=await browserFence.snapshot(input.browserToken,ref);assert(snap);
 const baseRaw=sql("SELECT raw FROM bfit_training_candidate.scoped_initial WHERE domain='training'"),base=sha(baseRaw),nutrition=sql("SELECT digest FROM bfit_training_candidate.scoped_initial WHERE domain='nutrition'");
 const nextRaw=(id,reps,from=baseRaw)=>{const rows=JSON.parse(from);const row=rows.find(r=>r[0]==="bfit-personal-session-history-v1");const a=JSON.parse(row[1]);a.attempts.push({...a.attempts[0],id,entries:a.attempts[0].entries.map(e=>({...e,reps,aboveTarget:reps>5}) )});row[1]=JSON.stringify(a);return JSON.stringify(rows);};
 async function make(raw,baseDigest=base,revision=1,request=randomUUID()){
  const source=sha("fixture-update-source"),digest=sha(raw),domain="training";
  const requestDigest=sha(JSON.stringify(["bfit-scoped-update-review-v1",account,request,1,0,1,source,digest,domain,baseDigest,revision,true]));
  const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-update",requestDigest},{explicit:true,browserToken:input.browserToken});assert(token);
  return {raw,baseDigest,revision,request,source,digest,domain,token};
 }
 async function run(lane,statement,args,rollback=false){
  let db;try{db=connectRealFixtureLane(lane);await db.query("BEGIN",[]);await db.query("SET LOCAL ROLE "+(lane==="writer"?"bfit_customer_native_write_gateway":lane==="control"?"bfit_customer_control_gateway":lane==="history"?"bfit_customer_history_gateway":"bfit_customer_receipt_gateway"),[]);
   await db.query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(claims)]);await db.query("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   const v=await db.query(statement,args);assert.equal(v.length,1);await db.query(rollback?"ROLLBACK":"COMMIT",[]);return v[0].result;
  }catch{return {status:"review-required"};}finally{if(db){try{await db.query("ROLLBACK",[]);}catch{}await db.close();}}
 }
 const write=(x,{browser=input.browserToken,rollback=false}={})=>run("writer","SELECT bfit_account.customer_scoped_update($1,$2,$3,$4,$5::uuid,$6::uuid,$7,$8,$9,$10,$11,$12,$13,$14,$15,true) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,x.request,1,0,1,sha(x.token),x.domain,x.source,x.baseDigest,x.revision,x.raw],rollback);
 const receipt=x=>run("receipt","SELECT bfit_account.customer_scoped_update_receipt($1::uuid,$2,$3::uuid,$4,$5,$6,$7) AS result",[account,x.domain,x.request,x.revision+1,x.source,x.baseDigest,x.digest]);
 const count=()=>sql("SELECT count(*) FROM bfit_training_candidate.scoped_event");
 let n=0;const pass=x=>{n++;console.log("PASS "+x);},held=v=>assert.equal(v.status,"review-required");
 const a=await make(nextRaw("attempt_02",6)),b=await make(nextRaw("attempt_03",7));
 try{
  held(await receipt(a));held(await write(a,{browser:"b".repeat(64)}));assert.equal(count(),"0");pass("scoped update requires correct browser and committed receipt");
  sql("UPDATE bfit_account.identity SET lifecycle='paused' WHERE account_id='"+account+"'::uuid");
  try{held(await write(a));assert.equal(count(),"0");}finally{sql("UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='"+account+"'::uuid");}
  pass("paused account cannot append update");
  assert.equal((await write(a,{rollback:true})).status,"committed");assert.equal(count(),"0");held(await receipt(a));pass("rolled back sync retains prior snapshot and no receipt");
  const results=await Promise.all([write(a),write(b)]);assert.equal(results.filter(v=>v.status==="committed").length,1);assert.equal(count(),"1");
  const winner=results[0].status==="committed"?a:b,loser=winner===a?b:a;assert.equal((await receipt(winner)).status,"receipt-verified");held(await receipt(loser));pass("parallel devices on same revision admit exactly one update");
  held(await write(loser));held(await write(winner));assert.equal(count(),"1");pass("stale base and replay cannot overwrite committed history");
  const c=await make(nextRaw("attempt_04",8,winner.raw),winner.digest,2);assert.equal((await write(c)).status,"committed");assert.equal((await receipt(c)).status,"receipt-verified");assert.equal((await receipt(winner)).status,"receipt-verified");const newest=JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_event WHERE revision=3"));assert.equal(JSON.parse(newest.find(r=>r[0]==="bfit-personal-session-history-v1")[1]).attempts.length,3);pass("next revision preserves winning workout and prior receipt independently verified");
  held(await receipt({...c,baseDigest:base}));held(await receipt({...c,digest:sha("wrong")}));pass("wrong base or next digest cannot verify receipt");
  assert.equal(sql("SELECT raw FROM bfit_training_candidate.scoped_initial WHERE domain='training'"),baseRaw);assert.equal(sql("SELECT digest FROM bfit_training_candidate.scoped_initial WHERE domain='nutrition'"),nutrition);assert.equal(count(),"2");pass("initial training and independent nutrition remain unchanged");
  const read=createScopedHistoryReader({enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane});
  const binding={subject:claims.sub,sessionId:claims.session_id,accountId:account,identityRevision:1};
  const head=await read(binding,claims,"training","head");assert.equal(head?.revision,3);assert.equal(head.digest,c.digest);assert(!Object.hasOwn(head,"history"));
  const food=await read(binding,claims,"nutrition","head");assert.equal(food?.revision,1);assert.equal(food.digest,nutrition);
  pass("restricted database reader returns separate domain heads without payload");
  // Independent restricted connections through the same actual history adapter.
  // Keep the burst bounded to fit the fixture's 60-second Auth lifetime.
  let reached=0;const limited=createBoundedHistoryReader({enabled:true,maxConcurrent:4,maxPerSubject:2,readHistory:async(...args)=>{reached++;return read(...args);}});
  const started=performance.now(),burst=await Promise.all(Array.from({length:8},(_,i)=>limited(binding,claims,i%2?"nutrition":"training","head")));
  assert.equal(reached,2);assert.equal(burst.filter(Boolean).length,2);
  assert.equal(burst[0].digest,c.digest);assert.equal(burst[1].digest,nutrition);assert(burst.slice(2).every(v=>v===null));
  const afterBurst=await limited(binding,claims,"training","head");assert.equal(afterBurst.digest,c.digest);assert.equal(reached,3);
  console.log("MEASURE restricted history burst "+JSON.stringify({requests:8,admitted:2,held:6,elapsedMs:Math.round(performance.now()-started)}));
  pass("bounded concurrent restricted history requests hold excess work and recover admission");
  // Hold the account lock with an independent fixture connection. The
  // existing real reader's lock timeout must release its admission slot.
  const blocker=connectRealFixtureLane("control");
  try{
   await blocker.query("BEGIN",[]);await blocker.query("SELECT pg_advisory_xact_lock(hashtextextended($1,58241029))",[account]);
   assert.equal(await limited(binding,claims,"training","head"),null);
  }finally{await blocker.query("ROLLBACK",[]);await blocker.close();}
  assert.equal((await limited(binding,claims,"nutrition","head")).digest,nutrition);
  assert.equal(count(),"2");
  pass("history lock timeout releases bounded slot without changing stored revisions");
  const shared=createBoundedLaneConnector({enabled:true,connectLane:connectRealFixtureLane,maxConnections:3,reservedControl:1,laneLimits:{state:1,control:1,history:2,writer:1,receipt:1}});
  const sharedRead=createScopedHistoryReader({enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:shared});
  const writerLease=await shared("writer"),receiptLease=await shared("receipt");
  try{
   assert.equal((await writerLease.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_native_write_login");
   assert.equal((await receiptLease.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_receipt_login");
   assert.equal(await sharedRead(binding,claims,"training","head"),null);
   const controlLease=await shared("control");try{
    assert.equal((await controlLease.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_control_login");
    await assert.rejects(()=>shared("state"));
   }finally{await controlLease.close();}
  }finally{await writerLease.close();await receiptLease.close();}
  assert.equal((await sharedRead(binding,claims,"training","head")).digest,c.digest);assert.equal(count(),"2");
  pass("shared restricted connection budget reserves control capacity while data lanes saturated");
  const stateLease=await shared("state");try{
   assert.equal((await stateLease.query("SELECT current_user::text AS role"))[0].role,"bfit_customer_state_login");
   await assert.rejects(()=>shared("state"));
   const reads=await Promise.all([sharedRead(binding,claims,"training","head"),sharedRead(binding,claims,"nutrition","head")]);
   assert.equal(reads[0]?.digest,c.digest);assert.equal(reads[1]?.digest,nutrition);
  }finally{await stateLease.close();}
  assert.equal((await sharedRead(binding,claims,"nutrition","head")).digest,nutrition);assert.equal(count(),"2");
  pass("shared state and history lanes coexist within fixed database connection budget");


  const checkpoint={accountId:account,subject:claims.sub,domain:"training",revision:1,digest:base};
  const config={enabled:true,domain:"training",readScope:async()=>({status:"scope-verified",accountId:account,subject:claims.sub,identityRevision:1,releaseAdmission:false}),readHead:()=>read(binding,claims,"training","head"),readHistory:async()=> (await read(binding,claims,"training","chain"))?.history,readCheckpoint:async()=>checkpoint};
  const proof=await reviewVerifiedScopedHistory(config);assert.equal(proof.status,"history-reviewed");assert.equal(proof.headDigest,c.digest);assert.equal(proof.baseDigest,base);
  pass("actual stored chain passes independent head and semantic checkpoint validation");
  const proposedBytes=new TextEncoder().encode(c.raw).byteLength;
  const measured=await measureScopedHistoryCapacity({...config,proposedSnapshotBytes:proposedBytes});
  assert.equal(measured.status,"capacity-measured");assert.equal(measured.historyRevision,3);
  assert.equal(measured.historyBytes,Number(sql("SELECT (SELECT sum(octet_length(raw)) FROM bfit_training_candidate.scoped_initial WHERE domain='training')+(SELECT sum(octet_length(raw)) FROM bfit_training_candidate.scoped_event WHERE domain='training')")));
  assert.equal(measured.latestBytes,proposedBytes);assert.equal(measured.remainingBytes,16777216-measured.historyBytes);assert.equal(measured.remainingRevisions,61);
  assert.equal(measured.possibleAdditionalSnapshots,Math.min(61,Math.floor(measured.remainingBytes/proposedBytes)));assert.equal(measured.physicalStorageMeasured,false);assert.equal(measured.uploadAuthorized,false);
  pass("verified history logical capacity matches actual PostgreSQL byte counts");
  assert.equal((await measureScopedHistoryCapacity({...config,enabled:false,readHistory:()=>{throw Error("read");},proposedSnapshotBytes:proposedBytes})).status,"review-required");
  assert.equal((await measureScopedHistoryCapacity({...config,proposedSnapshotBytes:8000001})).status,"review-required");
  const large=await measureScopedHistoryCapacity({...config,proposedSnapshotBytes:8000000});assert.equal(large.status,"capacity-measured");assert(large.possibleAdditionalSnapshots<=2);
  let capacityReads=0;const changedChain=await config.readHistory();assert.equal((await measureScopedHistoryCapacity({...config,proposedSnapshotBytes:proposedBytes,readHistory:async()=>++capacityReads===1?changedChain:changedChain.slice(0,-1)})).status,"review-required");
  pass("capacity review holds changed history and oversize proposal without granting writes");
  const compact=await reviewScopedDeltaStorage({...config,includePrivateRecords:true});assert.equal(compact.status,"delta-storage-reviewed");assert.equal(compact.revisions,3);assert(compact.savedBytes>0);assert(compact.deltaCount>=1);assert.equal(compact.headDigest,c.digest);
  const replayed=await replayScopedDeltaHistory({scope:await config.readScope(),domain:"training",records:compact.privateRecords});
  assert.deepEqual(replayed,await config.readHistory());assert.equal(compact.storageWriteAuthorized,false);assert.equal(compact.physicalStorageMeasured,false);
  console.log("MEASURE training logical encoded history bytes "+compact.fullEncodedBytes+" -> "+compact.candidateEncodedBytes);
  pass("lossless training delta storage preserves every actual database revision and digest");
  const broken=structuredClone(compact.privateRecords);broken[1].digest=sha("changed");
  const scopeForReplay=await config.readScope();await assert.rejects(()=>replayScopedDeltaHistory({scope:scopeForReplay,domain:"training",records:broken}));
  const publicSize=await reviewScopedDeltaStorage(config);assert.equal(publicSize.status,"delta-storage-reviewed");assert(!Object.hasOwn(publicSize,"privateRecords"));
  let deltaReads=0;const oldChain=await config.readHistory();held(await reviewScopedDeltaStorage({...config,readHistory:async()=>++deltaReads===1?oldChain:oldChain.slice(0,-1)}));
  pass("delta replay rejects corrupt history and changed source without exposing payload by default");


  const localRaw=nextRaw("attempt_05",9);
  const merge=await reviewConflictFromVerifiedHistory({...config,readLocal:async()=>({...checkpoint,digest:sha(localRaw),raw:localRaw})});
  assert.equal(merge.status,"merge-preview-reviewed");assert.equal(merge.baseRevision,3);assert.equal(merge.counts.attemptsAdded,1);assert.equal(merge.uploadAuthorized,false);
  pass("actual database history feeds read-only conflict preview");
  assert.equal(await read({...binding,accountId:"22222222-2222-4222-8222-222222222222"},claims,"training","chain"),null);
  assert.equal(await read({...binding,identityRevision:2},claims,"training","head"),null);
  sql("UPDATE bfit_account.identity SET lifecycle='paused' WHERE account_id='"+account+"'::uuid");
  try{assert.equal(await read(binding,claims,"training","chain"),null);}finally{sql("UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='"+account+"'::uuid");}
  pass("wrong account stale identity and paused lifecycle cannot read history");
  sql("UPDATE bfit_training_candidate.scoped_event SET base_digest=repeat('0',64) WHERE revision=3");
  try{assert.equal(await read(binding,claims,"training","head"),null);assert.equal((await reviewVerifiedScopedHistory(config)).status,"review-required");}finally{sql("UPDATE bfit_training_candidate.scoped_event SET base_digest='"+winner.digest+"' WHERE revision=3");}
  pass("corrupted stored predecessor denies head and history proof");
  // Use actual independently restricted head/chain reads inside the new
  // transaction adapter. Local and checkpoint authority remain fixture readers.
  let local={...checkpoint,digest:sha(localRaw),raw:localRaw};
  const txConfig={enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane,readLocal:async()=>local,readCheckpoint:async()=>checkpoint};
  const tx=createScopedUpdateTransactions(txConfig),plan=await tx.prepare(binding,claims,"training",randomUUID());
  assert.equal(plan.status,"scoped-update-reviewed");assert.equal(plan.intent.baseRevision,3);assert.equal(plan.counts.attemptsAdded,1);assert(!Object.hasOwn(plan,"privateRaw"));
  pass("verified database chain and local fixture produce a private sync intent");
  const grant=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-update",requestDigest:plan.confirmationDigest},{explicit:true,browserToken:input.browserToken});assert(grant);
  const ctx={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:grant};
  const oldLocal=local,changed=nextRaw("attempt_06",10);local={...checkpoint,digest:sha(changed),raw:changed};
  held(await tx.write(ctx,claims,plan.intent));local=oldLocal;assert.equal(count(),"2");
  held(await tx.write(ctx,claims,{...plan.intent,historyProofDigest:sha("wrong")}));held(await tx.write({...ctx,browserToken:"b".repeat(64)},claims,plan.intent));assert.equal(count(),"2");
  pass("changed local source substituted proof and wrong browser cannot append");
  const interrupted=createScopedUpdateTransactions({...txConfig,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(q,args)=>{const v=await db.query(q,args);if(lane==="writer"&&q==="COMMIT")throw Error("fixture lost acknowledgement");return v;},close:()=>db.close()};}});
  const {origin:syncOrigin,cookie:syncCookie,resolveSession:syncSession,auth:syncAuth}=connectedRequest;
  const syncConfig={enabled:true,origin:syncOrigin,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane,confirmations,readScopeEpoch:async()=>1};
  const syncRoute=createConnectedSyncRoute(syncConfig);
  let revokeAt=0,transactionFenceCalls=0,denyTransactionFenceAt=0,grantRevision=billing.revision;
  const runtime=createConnectedPersonalRuntime({enabled:true,origin:syncOrigin,catalog:{},auth:syncAuth,resolveSession:syncSession,openHistory:async()=>null,
   deviceTransactionFence:async(one,g)=>{
    assert.equal(g.ownerId,account);assert.equal(g.subject,claims.sub);assert.equal(g.sessionBinding,claims.session_id);assert.equal(g.feature,"cross-device-sync");assert.equal(g.entitlementRevision,grantRevision);
    assert.equal((await one("SELECT current_user::text AS role")).role,"bfit_customer_native_write_gateway");
    const call=++transactionFenceCalls;
    return billing.fence(one,call===denyTransactionFenceAt?{...g,entitlementRevision:g.entitlementRevision+1}:g);
   },
   fixtureMode:true,readDeviceGrant:(s,feature)=>revokeAt>0&&--revokeAt===0?null:({status:"authorized",feature,synthetic:true,
    ownerId:s.identity.accountId,sessionBinding:s.claims.session_id,entitlementRevision:grantRevision,checkedAtMs:Date.now(),validUntilMs:Date.now()+60000}),
   openSync:syncRoute});
  const syncCall=(action,args,headers={})=>runtime(new Request(syncOrigin+"/bfit/api/connected-sync",{method:"POST",headers:{origin:syncOrigin,"content-type":"application/json",cookie:syncCookie,...headers},body:JSON.stringify({action,args})}));
  const trainingHead=await (await syncCall("head",{domain:"training"})).json();assert.equal(trainingHead.revision,3);
  assert.equal((await syncCall("head",{domain:"training"},{cookie:""})).status,401);
  assert.equal((await syncCall("head",{domain:"training"},{origin:"https://foreign.example"})).status,403);
  const proposed={domain:"training",request:plan.intent.request,checkpoint,local};
  const reviewed=await (await syncCall("prepare",proposed)).json();assert.deepEqual(reviewed.intent,plan.intent);
  assert.equal((await syncCall("commit",{...proposed,intent:reviewed.intent,confirmed:false})).status,409);
  // Keep the original lost-ack regression using the established transaction
  // adapter, then prove the same committed receipt via authenticated HTTP.
  assert.equal((await interrupted.write(ctx,claims,plan.intent)).status,"commit-review-required");assert.equal(count(),"3");
  const viaReceipt=await (await syncCall("receipt",{domain:"training",intent:reviewed.intent})).json();assert.equal(viaReceipt.status,"receipt-verified");
  const viaCloud=await (await syncCall("cloud",{domain:"training",revision:viaReceipt.revision,digest:viaReceipt.digest,scopeEpoch:1})).json();assert.equal(viaCloud.digest,plan.intent.nextDigest);
  pass("authenticated training sync prepares review and independently recovers committed receipt and cloud snapshot");
  assert.equal((await tx.receipt(claims,plan.intent)).status,"receipt-verified");
  pass("semantic merge commits atomically and receipt-only recovery handles lost acknowledgement");
  const synced=JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_event WHERE revision=4"));
  assert.equal(JSON.parse(synced.find(r=>r[0]==="bfit-personal-session-history-v1")[1]).attempts.length,4);
  assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);assert.equal(JSON.stringify(local),JSON.stringify(oldLocal));
  pass("verified merged history retains both devices and unchanged local source");
  const frozen=statement=>assert.throws(()=>sql(statement),e=>String(e.stderr??e.message).includes("legacy snapshot frozen"));
  const legacyCount=()=>sql("SELECT count(*) FROM public.bfit_account_sync_training_snapshot");
  assert.equal(legacyCount(),"1");
  frozen("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+claims.sub+"'::uuid)");
  frozen("UPDATE public.bfit_account_sync_training_snapshot SET user_id=user_id");
  assert.equal(legacyCount(),"1");assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);
  pass("legacy freeze denies insert and update while independent scoped history works");
  frozen("SET session_replication_role=replica; UPDATE public.bfit_account_sync_training_snapshot SET user_id=user_id");
  frozen("DELETE FROM public.bfit_account_sync_training_snapshot");frozen("TRUNCATE public.bfit_account_sync_training_snapshot");
  assert.equal(legacyCount(),"1");pass("always-enabled statement fence preserves historical rows even under privileged data writes");
  for(const role of ["anon","authenticated","service_role"])for(const privilege of ["INSERT","UPDATE","DELETE","TRUNCATE"])assert.equal(sql("SELECT has_table_privilege('"+role+"','public.bfit_account_sync_training_snapshot','"+privilege+"')"),"f");
  pass("public and service roles have no legacy snapshot mutation grant");
  held(await tx.write(ctx,claims,plan.intent));held(await tx.receipt(claims,{...plan.intent,nextDigest:sha("wrong")}));assert.equal(count(),"3");
  held(await tx.prepare(binding,claims,"training",randomUUID()));
  pass("duplicate request and already-matching history cannot write another revision");
  // Actual disposable nutrition history, native diary transition and the
  // existing independently restricted semantic transaction adapter.
  const foodKey="bfit-nutrition-v1:"+claims.sub,foodRaw=sql("SELECT raw FROM bfit_training_candidate.scoped_initial WHERE domain='nutrition'");
  const baseFood=validateNutritionRow(foodKey,JSON.parse(foodRaw)[0][1]);
  const foodCheckpoint={accountId:account,subject:claims.sub,domain:"nutrition",revision:1,digest:sha(foodRaw)};
  const append=id=>transition(baseFood,claims.sub,baseFood.revision,{type:"diary",action:{type:"add",entry:{id,date:"2026-12-23",meal:"Dinner",item:note("Fixture meal")}}},{today:"2026-12-23"});
  const wrap=b=>{const raw=JSON.stringify([[foodKey,encodeBundle(b,claims.sub)]]);return {...foodCheckpoint,digest:sha(raw),raw};};
  const expectedFood=append("nutrition_sync_1");let foodLocal=wrap(expectedFood);
  const foodConfig={...txConfig,readLocal:async()=>foodLocal,readCheckpoint:async()=>foodCheckpoint};
  const foodTx=createScopedUpdateTransactions(foodConfig),fp=await foodTx.prepare(binding,claims,"nutrition",randomUUID());
  assert.equal(fp.status,"scoped-update-reviewed");assert.equal(fp.intent.baseRevision,1);assert.equal(fp.counts.diaryEntriesAdded,1);assert(!Object.hasOwn(fp,"privateRaw"));
  pass("stored nutrition chain derives separate diary append intent");
  const fg=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-update",requestDigest:fp.confirmationDigest},{explicit:true,browserToken:input.browserToken});assert(fg);
  const fc={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:fg};
  const savedFood=foodLocal;foodLocal=wrap(append("nutrition_sync_2"));held(await foodTx.write(fc,claims,fp.intent));foodLocal=savedFood;assert.equal(count(),"3");
  pass("nutrition source change requires fresh reviewed intent");
  const uncertainFood=createScopedUpdateTransactions({...foodConfig,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(q,args)=>{const v=await db.query(q,args);if(lane==="writer"&&q==="COMMIT")throw Error("fixture lost acknowledgement");return v;},close:()=>db.close()};}});
  const foodProposal={domain:"nutrition",request:fp.intent.request,checkpoint:foodCheckpoint,local:foodLocal};
  const foodReviewed=await (await syncCall("prepare",foodProposal)).json();assert.deepEqual(foodReviewed.intent,fp.intent);
  revokeAt=2;
  assert.equal((await syncCall("commit",{...foodProposal,intent:foodReviewed.intent,confirmed:true})).status,409);
  assert.equal(count(),"3");
  pass("revocation during sync review blocks a previously confirmed nutrition write");
  // Deliberately replay the old synthetic grant after a real membership CAS.
  billing.advance(false);
  const staleCalls=transactionFenceCalls;
  const stale=await (await syncCall("commit",{...foodProposal,intent:foodReviewed.intent,confirmed:true})).json();
  assert.equal(stale.status,"review-required");assert.equal(transactionFenceCalls,staleCalls+1);assert.equal(count(),"3");
  pass("actual cancellation revision rejects stale grant before writing nutrition history");
  grantRevision=billing.advance(true);
  denyTransactionFenceAt=transactionFenceCalls+2;
  const deniedSync=await (await syncCall("commit",{...foodProposal,intent:foodReviewed.intent,confirmed:true})).json();
  assert.equal(deniedSync.status,"review-required");assert.equal(transactionFenceCalls,denyTransactionFenceAt);assert.equal(count(),"3");
  pass("same-transaction sync fence denial rolls back actual nutrition history and confirmation");
  const foodCommit=await (await syncCall("commit",{...foodProposal,intent:foodReviewed.intent,confirmed:true})).json();
  assert.equal(transactionFenceCalls,denyTransactionFenceAt+2);
  assert.equal(foodCommit.status,"commit-acknowledged");
  const foodReceipt=await (await syncCall("receipt",{domain:"nutrition",intent:foodReviewed.intent})).json();assert.equal(foodReceipt.status,"receipt-verified");
  pass("authenticated nutrition sync reviews and commits actual diary append through connected runtime");
  await billing.checkRefund();
  assert.equal((await foodTx.receipt(claims,fp.intent)).status,"receipt-verified");
  const storedFood=JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_event WHERE domain='nutrition' AND revision=2"));
  assert.deepEqual(validateNutritionRow(foodKey,storedFood[0][1]),expectedFood);
  assert.equal((await read(binding,claims,"nutrition","head")).digest,fp.intent.nextDigest);
  assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);assert.equal(count(),"4");
  pass("nutrition commit receipt recovery retains independent training history");
  const foodDeltaConfig={...config,domain:"nutrition",readCheckpoint:async()=>foodCheckpoint,readHead:()=>read(binding,claims,"nutrition","head"),readHistory:async()=>(await read(binding,claims,"nutrition","chain"))?.history};
  const foodDelta=await reviewScopedDeltaStorage({...foodDeltaConfig,includePrivateRecords:true});assert.equal(foodDelta.status,"delta-storage-reviewed");assert.equal(foodDelta.headDigest,fp.intent.nextDigest);assert(foodDelta.savedBytes>0);
  assert.deepEqual(await replayScopedDeltaHistory({scope:await foodDeltaConfig.readScope(),domain:"nutrition",records:foodDelta.privateRecords}),await foodDeltaConfig.readHistory());
  assert.equal(count(),"4");console.log("MEASURE nutrition logical encoded history bytes "+foodDelta.fullEncodedBytes+" -> "+foodDelta.candidateEncodedBytes);
  pass("lossless nutrition delta storage preserves real diary history and separate training");
  const trainingBenchmark=await reviewScopedDeltaStorage({...config,includePrivateRecords:true});
  assert.equal(trainingBenchmark.status,"delta-storage-reviewed");
  const physical=await benchmarkScopedStorage({sql,datasets:[
   {scope:await config.readScope(),domain:"training",chain:await config.readHistory(),records:trainingBenchmark.privateRecords},
   {scope:await foodDeltaConfig.readScope(),domain:"nutrition",chain:await foodDeltaConfig.readHistory(),records:foodDelta.privateRecords}
  ]});
  assert.equal(physical.accounts,256);assert.equal(physical.baseline.rows,1536);assert.equal(physical.candidate.rows,1536);
  assert(physical.candidate.logicalBytes<physical.baseline.logicalBytes);
  assert.equal(count(),"4");
  console.log("MEASURE disposable replicated account PostgreSQL storage "+JSON.stringify(physical));
  pass("physical PostgreSQL benchmark measures indexed and TOAST-inclusive storage with exact sample replay");


  held(await foodTx.write(fc,claims,fp.intent));held(await foodTx.prepare(binding,claims,"nutrition",randomUUID()));
  foodLocal=wrap(append("nutrition_sync_2"));held(await foodTx.prepare(binding,claims,"nutrition",randomUUID()));
  assert.equal(count(),"4");pass("nutrition duplicate and divergent device changes remain held");
  const revokeToken=async domain=>{const requestDigest=sha(JSON.stringify(["bfit-scoped-revoke-v1",account,domain,1,1,1,true]));const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-revoke",requestDigest},{explicit:true,browserToken:input.browserToken});assert(token);return token;};
  const revoke=(token,domain="nutrition",browser=input.browserToken,rollback=false)=>run("control","SELECT bfit_account.customer_scoped_revoke($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,$10,true) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,domain,1,1,1,sha(token)],rollback);
  const rt=await revokeToken("nutrition");held(await revoke(rt,"training"));held(await revoke(rt,"nutrition","b".repeat(64)));
  assert.equal((await read(binding,claims,"nutrition","head")).revision,2);pass("scope revocation requires matching browser and domain");
  assert.equal((await revoke(rt,"nutrition",input.browserToken,true)).status,"scope-revoked");assert.equal((await read(binding,claims,"nutrition","head")).revision,2);
  pass("rolled back scoped revocation preserves prior consent and history");
  const rv=await revoke(rt);assert.equal(rv.status,"scope-revoked");assert.equal(rv.enabled,false);assert.equal(rv.scopeEpoch,2);
  assert.equal(await read(binding,claims,"nutrition","head"),null);held(await foodTx.receipt(claims,fp.intent));held(await foodTx.prepare(binding,claims,"nutrition",randomUUID()));
  assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);assert.equal(count(),"4");
  pass("revoked nutrition denies history receipt and update without altering training or stored records");
  held(await revoke(rt));held(await revoke(await revokeToken("nutrition")));assert.equal(count(),"4");
  pass("revoked scope cannot be replayed or re-enabled through revocation");
  // Verify Boolean parameters reach PostgreSQL before counting negative cases.
  const booleanProbe=await run("history","SELECT jsonb_build_object('trueValue',$1::boolean,'falseValue',$2::boolean) AS result",[true,false]);
  assert.deepEqual(booleanProbe,{trueValue:true,falseValue:false});pass("fixture transport preserves explicit Boolean confirmation values");
  const recoveryToken=async(domain="nutrition",ir=1)=>{const requestDigest=sha(JSON.stringify(["bfit-scoped-recovery-head-v1",account,domain,ir,2,2,true]));const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-recovery-head",requestDigest},{explicit:true,browserToken:input.browserToken});assert(token);return token;};
  const recoveryHead=(token,{domain="nutrition",browser=input.browserToken,ir=1,explicit=true,lane="history",rollback=false}={})=>run(lane,"SELECT bfit_account.customer_scoped_recovery_head($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,domain,ir,sha(token),explicit],rollback);
  const rh=await recoveryToken();held(await recoveryHead(rh,{domain:"training"}));held(await recoveryHead(rh,{browser:"b".repeat(64)}));held(await recoveryHead(rh,{explicit:false}));held(await recoveryHead(rh,{lane:"control"}));
  pass("recovery head requires exact explicit browser domain and restricted lane");
  const wrongRevision=await recoveryToken("nutrition",2);held(await recoveryHead(wrongRevision,{ir:2}));
  const activeToken=await recoveryToken("training");held(await recoveryHead(activeToken,{domain:"training"}));
  pass("recovery head rejects stale identity and non-revoked scope");
  const rolledHead=await recoveryHead(rh,{rollback:true});assert.equal(rolledHead.status,"recovery-head-reviewed");
  const recoveredHead=await recoveryHead(rh);assert.equal(recoveredHead.status,"recovery-head-reviewed");assert.equal(recoveredHead.digest,fp.intent.nextDigest);assert.equal(recoveredHead.revision,2);assert.equal(recoveredHead.scopeRevision,2);
  assert.equal(recoveredHead.consentAuthorized,false);assert.equal(recoveredHead.uploadAuthorized,false);assert(!Object.hasOwn(recoveredHead,"history"));assert(!Object.hasOwn(recoveredHead,"raw"));held(await recoveryHead(rh));
  assert.equal(await read(binding,claims,"nutrition","head"),null);assert.equal(count(),"4");
  pass("one-use recovery summary survives rollback without reactivating sync or exposing payload");
  const recoveryScope={status:"scope-verified",accountId:account,subject:claims.sub,identityRevision:1,releaseAdmission:false};
  const recoveryBound={accountId:account,subject:claims.sub,domain:"nutrition"};
  const recoveryConsent={status:"scope-consent-verified",...recoveryBound,identityRevision:1,revision:2,epoch:2,enabled:false,lifecycle:"active",releaseAdmission:false};
  const recoveryAttachment={status:"recovery-attachment-verified",...recoveryBound,identityRevision:1,attachmentDigest:sha("fixture attachment proof"),backupVerified:true,releaseAdmission:false};
  const recoveryBackup={status:"recovery-backup-verified",...recoveryBound,localDigest:recoveredHead.digest,backupDigest:sha("fixture backup proof"),releaseAdmission:false};
  const recoveryCheckpoint={...recoveryBound,revision:recoveredHead.revision,digest:recoveredHead.digest};
  const recoveryLocal={...recoveryCheckpoint,raw:sql("SELECT raw FROM bfit_training_candidate.scoped_event WHERE domain='nutrition' AND revision=2")};
  const match=(extra={})=>reviewMatchingRecoveryHead({enabled:true,explicit:true,domain:"nutrition",readScope:async()=>recoveryScope,readConsent:async()=>recoveryConsent,readRecoveryHead:async()=>recoveredHead,readAttachment:async()=>recoveryAttachment,readBackup:async()=>recoveryBackup,readCheckpoint:async()=>recoveryCheckpoint,readLocal:async()=>recoveryLocal,...extra});
  const matching=await match();assert.equal(matching.status,"matching-recovery-reviewed");assert.equal(matching.baseDigest,recoveredHead.digest);assert.equal(matching.consentAuthorized,false);assert.equal(matching.uploadAuthorized,false);assert.equal(matching.localWriteAuthorized,false);assert(!Object.hasOwn(matching,"raw"));pass("real revoked recovery head feeds matching local review without reconsent");
  held(await match({readBackup:async()=>({...recoveryBackup,localDigest:sha("wrong")})}));held(await match({readCheckpoint:async()=>({...recoveryCheckpoint,revision:1})}));held(await match({readLocal:async()=>({...recoveryLocal,raw:"[]"})}));held(await match({explicit:false}));
  let matchReads=0;held(await match({readConsent:async()=>++matchReads===1?recoveryConsent:{...recoveryConsent,enabled:true}}));
  assert.equal(await read(binding,claims,"nutrition","head"),null);assert.equal(count(),"4");pass("matching recovery holds changed backup checkpoint local data or consent");


  {
  // Disposable reconsent feasibility using actual stored history and the
  // matching recovery review (backup and attachment evidence are injected).
  assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
  const role="bfit_fixture_reconsent_owner";
  for(const v of [account,claims.sub])assert.match(v,/^[a-f0-9-]{36}$/);
  for(const v of [matching.reviewDigest,matching.baseDigest])assert.match(v,/^[a-f0-9]{64}$/);
  assert.equal(matching.scopeRevision,2);assert.equal(matching.scopeEpoch,2);assert.equal(matching.baseRevision,2);
  const call=(domain="nutrition",ir=1,revision=2,epoch=2,head=matching.baseDigest,review=matching.reviewDigest,explicit=true)=>"bfit_account.fixture_reconsent('"+account+"','"+domain+"',"+ir+","+revision+","+epoch+",2,'"+head+"','"+review+"',"+explicit+")";
  const deny=(expr)=>"DO $check$ BEGIN IF "+expr+" IS DISTINCT FROM 'held' THEN RAISE EXCEPTION 'invalid reconsent admitted'; END IF; END $check$;";
  const output=sql(`BEGIN;
  CREATE ROLE ${role} NOLOGIN NOINHERIT NOBYPASSRLS NOSUPERUSER NOCREATEROLE;
  GRANT USAGE ON SCHEMA bfit_account,bfit_training_candidate TO ${role};
  GRANT SELECT(account_id,auth_subject,lifecycle,revision) ON bfit_account.identity TO ${role};
  CREATE POLICY fixture_reconsent_identity ON bfit_account.identity FOR SELECT TO ${role} USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND auth_subject=NULLIF(current_setting('bfit.training_subject',true),'')::uuid AND lifecycle='active');
  GRANT SELECT(account_id,domain,revision,epoch,enabled),UPDATE(revision,epoch,enabled) ON bfit_training_candidate.scoped_consent TO ${role};
  GRANT SELECT(account_id,domain,revision,digest) ON bfit_training_candidate.scoped_event TO ${role};
  CREATE POLICY fixture_reconsent_read ON bfit_training_candidate.scoped_consent FOR SELECT TO ${role} USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.lifecycle='active'));
  CREATE POLICY fixture_reconsent_head ON bfit_training_candidate.scoped_event FOR SELECT TO ${role} USING(account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_event.account_id AND i.lifecycle='active'));
  CREATE POLICY fixture_reconsent_update ON bfit_training_candidate.scoped_consent FOR UPDATE TO ${role} USING(domain='nutrition' AND NOT enabled AND revision=2 AND epoch=2 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.lifecycle='active')) WITH CHECK(domain='nutrition' AND enabled AND revision=3 AND epoch=3 AND account_id=NULLIF(current_setting('bfit.training_account',true),'')::uuid AND EXISTS(SELECT 1 FROM bfit_account.identity i WHERE i.account_id=scoped_consent.account_id AND i.lifecycle='active'));
  ALTER TABLE bfit_training_candidate.scoped_consent DROP CONSTRAINT scoped_consent_lifecycle;
  ALTER TABLE bfit_training_candidate.scoped_consent ADD CONSTRAINT scoped_consent_lifecycle CHECK((enabled AND revision=1 AND epoch=1) OR (NOT enabled AND revision=2 AND epoch=2) OR (enabled AND revision=3 AND epoch=3));
  CREATE FUNCTION bfit_account.fixture_reconsent(p_account uuid,p_domain text,p_ir bigint,p_revision bigint,p_epoch bigint,p_head_revision bigint,p_head_digest text,p_review_digest text,p_explicit boolean) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog AS $fn$
  DECLARE h record; n bigint;
  BEGIN
   IF current_user::text<>'${role}' OR p_explicit IS DISTINCT FROM true OR p_domain IS DISTINCT FROM 'nutrition' OR p_revision IS DISTINCT FROM 2 OR p_epoch IS DISTINCT FROM 2 OR p_review_digest IS DISTINCT FROM '${matching.reviewDigest}' THEN RETURN 'held'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(p_account::text,58241029));
   IF NOT EXISTS(SELECT 1 FROM bfit_account.identity WHERE account_id=p_account AND revision=p_ir AND lifecycle='active') THEN RETURN 'held'; END IF;
   SELECT revision,digest INTO h FROM bfit_training_candidate.scoped_event WHERE account_id=p_account AND domain=p_domain ORDER BY revision DESC LIMIT 1;
   IF NOT FOUND OR h.revision IS DISTINCT FROM p_head_revision OR h.digest IS DISTINCT FROM p_head_digest THEN RETURN 'held'; END IF;
   UPDATE bfit_training_candidate.scoped_consent SET enabled=true,revision=3,epoch=3 WHERE account_id=p_account AND domain=p_domain AND NOT enabled AND revision=p_revision AND epoch=p_epoch;
   GET DIAGNOSTICS n=ROW_COUNT;
   IF n<>1 THEN RETURN 'held'; END IF;
   RETURN 'fixture-reconsented';
  END $fn$;
  REVOKE ALL ON FUNCTION bfit_account.fixture_reconsent(uuid,text,bigint,bigint,bigint,bigint,text,text,boolean) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION bfit_account.fixture_reconsent(uuid,text,bigint,bigint,bigint,bigint,text,text,boolean) TO ${role};
  SET LOCAL ROLE ${role};
  SELECT set_config('bfit.training_account','${account}',true);
  SELECT set_config('bfit.training_subject','',true);
  ${deny(call())}
  SELECT set_config('bfit.training_subject','${claims.sub}',true);
  ${[call("training"),call("nutrition",1,1,1),call("nutrition",2),call("nutrition",1,2,2,"0".repeat(64)),call("nutrition",1,2,2,matching.baseDigest,"0".repeat(64)),call("nutrition",1,2,2,matching.baseDigest,matching.reviewDigest,false)].map(deny).join("\n")}
  RESET ROLE;
  SAVEPOINT reconsent_attempt;
  SET LOCAL ROLE ${role};
  DO $check$ BEGIN IF ${call()} IS DISTINCT FROM 'fixture-reconsented' THEN RAISE EXCEPTION 'reconsent held'; END IF; END $check$;
  ${deny(call())}
  RESET ROLE;
  DO $check$ BEGIN
   IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id='${account}' AND domain='nutrition' AND enabled AND revision=3 AND epoch=3) OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id='${account}' AND domain='training' AND enabled AND revision=1 AND epoch=1) THEN RAISE EXCEPTION 'scope changed incorrectly'; END IF;
   IF (SELECT count(*) FROM bfit_training_candidate.scoped_event WHERE account_id='${account}')<>4 OR NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_event WHERE account_id='${account}' AND domain='nutrition' AND revision=2 AND digest='${matching.baseDigest}') THEN RAISE EXCEPTION 'history changed'; END IF;
  END $check$;
  ROLLBACK TO SAVEPOINT reconsent_attempt;
  DO $check$ BEGIN IF NOT EXISTS(SELECT 1 FROM bfit_training_candidate.scoped_consent WHERE account_id='${account}' AND domain='nutrition' AND NOT enabled AND revision=2 AND epoch=2) THEN RAISE EXCEPTION 'rollback failed'; END IF; END $check$;
  SELECT 'PASS_RECONSENT_REHEARSAL';
  ROLLBACK;`);
  assert(output.includes("PASS_RECONSENT_REHEARSAL"));
  assert.equal(sql("SELECT count(*) FROM pg_roles WHERE rolname='"+role+"'"),"0");
  assert.equal(await read(binding,claims,"nutrition","head"),null);
  assert.equal(count(),"4");
  pass("actual scoped reconsent rehearsal advances consent epoch without rewriting history, rejects stale recovery and replay, and rolls back");
  }


  {
  // Candidate first reconsent through actual restricted control lane and
  // browser confirmation store. Matching review uses prior fixture evidence.
  assert.equal(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE,"1");
  sql(readFileSync(new URL("./scoped-reconsent.candidate.sql",import.meta.url),"utf8"));
  const state=()=>JSON.parse(sql("SELECT jsonb_build_object('revision',revision,'epoch',epoch,'enabled',enabled) FROM bfit_training_candidate.scoped_consent WHERE account_id='"+account+"'::uuid AND domain='nutrition'"));
  const old={revision:2,epoch:2,enabled:false},next={revision:3,epoch:3,enabled:true};
  const head=matching.baseDigest,review=matching.reviewDigest,rev=matching.baseRevision;
  const issue=async(overrides={})=>{
   const v={domain:"nutrition",ir:1,cr:2,ep:2,rev,head,review,...overrides};
   const requestDigest=sha(JSON.stringify(["bfit-scoped-reconsent-v1",account,v.domain,v.ir,v.cr,v.ep,v.rev,v.head,v.review,true]));
   const tok=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-reconsent",requestDigest},{explicit:true,browserToken:input.browserToken});assert(tok);return tok;
  };
  const apply=(tok,{domain="nutrition",ir=1,cr=2,ep=2,h=head,r=review,baseRev=rev,browser=input.browserToken,explicit=true,lane="control",rollback=false}={})=>run(lane,"SELECT bfit_account.customer_scoped_reconsent($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,$10,$11,$12,$13,$14) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,domain,ir,cr,ep,baseRev,h,r,sha(tok),explicit],rollback);
  const tok=await issue();
  try{
   assert.deepEqual(state(),old);
   held(await apply(tok,{explicit:false}));held(await apply(tok,{browser:"c".repeat(64)}));held(await apply(tok,{domain:"training"}));held(await apply(tok,{h:"0".repeat(64)}));held(await apply(tok,{r:"0".repeat(64)}));held(await apply(tok,{lane:"history"}));
   const stale=await issue({head:"0".repeat(64)});held(await apply(stale,{h:"0".repeat(64)}));
   assert.deepEqual(state(),old);assert.equal(count(),"4");
   pass("actual restricted reconsent confirmation rejects wrong browser domain head review and stale matching history");
   const rolled=await apply(tok,{rollback:true});assert.equal(rolled.status,"scope-reconsented");assert.deepEqual(state(),old);
   const committed=await apply(tok);assert.equal(committed.status,"scope-reconsented");assert.equal(committed.uploadAuthorized,false);assert.deepEqual(state(),next);
   held(await apply(tok));held(await apply(await issue()));
   assert.equal(count(),"4");assert.equal(sql("SELECT digest FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=2"),head);
   assert.equal(await read(binding,claims,"nutrition","head"),null);
   assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);
   pass("actual first reconsent consumes browser confirmation atomically, advances epoch and keeps old sync paths held");

   sql(readFileSync(new URL("./scoped-history-at-consent.candidate.sql",import.meta.url),"utf8"));
   const versioned=createScopedHistoryAtConsentReader({enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane});
   const oldBinding={...binding,scopeRevision:1,scopeEpoch:1},newBinding={...binding,scopeRevision:3,scopeEpoch:3};
   const vread=(b,domain="nutrition",mode="head")=>versioned(b,claims,domain,mode);
   assert.equal(await vread(oldBinding),null);
   assert.equal(await vread({...newBinding,scopeEpoch:1}),null);
   assert.equal(await vread({...newBinding,identityRevision:2}),null);
   assert.equal(await vread({...newBinding,accountId:"22222222-2222-4222-8222-222222222222"}),null);
   assert.equal(await vread(newBinding,"training"),null);
   const newHead=await vread(newBinding);assert(newHead);assert.equal(newHead.scopeRevision,3);assert.equal(newHead.scopeEpoch,3);assert.equal(newHead.digest,head);assert.equal(newHead.revision,rev);
   const chain=await vread(newBinding,"nutrition","chain");assert(chain);assert.equal(chain.history.length,rev);assert.equal(chain.history.at(-1).digest,head);assert.equal(chain.scopeEpoch,3);
   const trainingHead=await vread(oldBinding,"training");assert.equal(trainingHead.digest,plan.intent.nextDigest);
   const offReader=createScopedHistoryAtConsentReader({enabled:false});assert.equal(await offReader(newBinding,claims,"nutrition","head"),null);
   pass("exact consent-version history reads restore matching scope only and reject stale epoch identity and foreign scope");

   sql(readFileSync(new URL("./scoped-update-at-consent.candidate.sql",import.meta.url),"utf8"));
   const nextFood=transition(expectedFood,claims.sub,expectedFood.revision,{type:"diary",action:{type:"add",entry:{id:"nutrition_reconsent_1",date:"2026-12-23",meal:"Dinner",item:note("Fixture restored consent meal")}}},{today:"2026-12-23"});
   const restoredRaw=JSON.stringify([[foodKey,encodeBundle(nextFood,claims.sub)]]);
   const restoredCheckpoint={...recoveryCheckpoint},restoredLocal={...restoredCheckpoint,digest:sha(restoredRaw),raw:restoredRaw};
   const restoredConfig={...foodConfig,readCheckpoint:async()=>restoredCheckpoint,readLocal:async()=>restoredLocal};
   const restoredTx=createScopedUpdateAtConsentTransactions(restoredConfig);
   held(await restoredTx.prepare(oldBinding,claims,"nutrition",randomUUID()));
   const restoredPlan=await restoredTx.prepare(newBinding,claims,"nutrition",randomUUID());
   assert.equal(restoredPlan.status,"scoped-update-reviewed");assert.equal(restoredPlan.intent.scopeEpoch,3);assert.equal(restoredPlan.intent.baseRevision,2);assert.equal(restoredPlan.counts.diaryEntriesAdded,1);
   const restoredGrant=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-update",requestDigest:restoredPlan.confirmationDigest},{explicit:true,browserToken:input.browserToken});assert(restoredGrant);
   const restoredContext={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:restoredGrant};
   held(await restoredTx.receipt(claims,restoredPlan.intent));held(await restoredTx.write(restoredContext,claims,{...restoredPlan.intent,scopeEpoch:1}));held(await foodTx.receipt(claims,fp.intent));
   held(await restoredTx.write({...restoredContext,browserToken:"b".repeat(64)},claims,restoredPlan.intent));assert.equal(count(),"4");
   const lost=createScopedUpdateAtConsentTransactions({...restoredConfig,connectLane:async lane=>{const db=connectRealFixtureLane(lane);return {query:async(q,args)=>{const v=await db.query(q,args);if(lane==="writer"&&q==="COMMIT")throw Error("fixture lost restored acknowledgement");return v;},close:()=>db.close()};}});
   assert.equal((await lost.write(restoredContext,claims,restoredPlan.intent)).status,"commit-review-required");
   const observed=await restoredTx.receipt(claims,restoredPlan.intent);assert.equal(observed.status,"receipt-verified");assert.equal(observed.scopeEpoch,3);assert.equal(observed.digest,restoredPlan.intent.nextDigest);
   assert.equal(sql("SELECT scope_epoch FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=3"),"3");assert.equal((await vread(newBinding)).digest,observed.digest);assert.equal(count(),"5");
   assert.deepEqual(validateNutritionRow(foodKey,JSON.parse(sql("SELECT raw FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=3"))[0][1]),nextFood);
   held(await restoredTx.write(restoredContext,claims,restoredPlan.intent));held(await restoredTx.receipt(claims,{...restoredPlan.intent,scopeEpoch:1}));
   held(await restoredTx.receipt(claims,{...restoredPlan.intent,identityRevision:restoredPlan.intent.identityRevision+1}));
   held(await restoredTx.receipt(claims,{...restoredPlan.intent,request:randomUUID()}));
   assert.equal(sql("SELECT has_column_privilege('bfit_customer_receipt_reader','bfit_account.identity','revision','SELECT')"),"t");
   assert.equal(sql("SELECT has_column_privilege('bfit_customer_receipt_reader','bfit_account.identity','revision','UPDATE')"),"f");
   pass("restored receipt rejects a different identity revision and request and cannot mutate revision");
   pass("restored-consent semantic nutrition append and durable epoch receipt recover lost acknowledgement without replay");

   // Actual global pause/resume and deletion request on restored consent.
   // Disposable cleanup restores the prior fixture, not a customer undo path.
   sql(readFileSync(new URL("./scoped-restored-lifecycle-fence.candidate.sql",import.meta.url),"utf8"));
   const lifecycleControl=createControlLaneConsentMutation({enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane});
   const issueLifecycle=async(operation,ir,cr,ep)=>{
    const intent={account,operation,identityRevision:ir,consentRevision:cr,epoch:ep,explicit:true};
    const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation,requestDigest:await controlReviewDigest(intent)},{explicit:true,browserToken:input.browserToken});assert(token);
    return {intent,context:{...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:token}};
   };
   const grantRows=()=>JSON.parse(sql("SELECT jsonb_object_agg(domain,jsonb_build_array(enabled,revision,epoch)) FROM bfit_training_candidate.scoped_consent WHERE account_id='"+account+"'::uuid"));
   const originalGrants={training:[true,1,1],nutrition:[true,3,3]},closedGrants={training:[false,2,2],nutrition:[false,4,4]};
   const restoreFixture=()=>sql("UPDATE bfit_account.identity SET lifecycle='active',revision=1 WHERE account_id='"+account+"'::uuid; UPDATE bfit_training_candidate.consent SET enabled=false,revision=0,epoch=1 WHERE account_id='"+account+"'::uuid; UPDATE bfit_training_candidate.scoped_consent SET enabled=true,revision=CASE domain WHEN 'training' THEN 1 ELSE 3 END,epoch=CASE domain WHEN 'training' THEN 1 ELSE 3 END WHERE account_id='"+account+"'::uuid");
   assert.deepEqual(grantRows(),originalGrants);
   try{
    const a=await issueLifecycle("pause",1,0,1);
    const paused=await lifecycleControl(a.context,claims,a.intent);assert.equal(paused.status,"control-applied");assert.equal(paused.lifecycle,"paused");assert.deepEqual(grantRows(),closedGrants);
    assert.equal(await vread(newBinding),null);held(await restoredTx.receipt(claims,restoredPlan.intent));assert.equal(count(),"5");
    const b=await issueLifecycle("resume",2,1,2);
    const resumed=await lifecycleControl(b.context,claims,b.intent);assert.equal(resumed.status,"control-applied");assert.equal(resumed.lifecycle,"active");assert.equal(resumed.enabled,false);assert.deepEqual(grantRows(),closedGrants);
    assert.equal(await vread({...newBinding,identityRevision:3}),null);assert.equal(await vread({...oldBinding,identityRevision:3},"training"),null);assert.equal(count(),"5");
    pass("unified global pause closes restored epoch 3 monotonically to 4 and resume never reopens either grant");
   }finally{restoreFixture();}
   const deleteGrant=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"request-deletion",requestDigest:sha(JSON.stringify(["bfit-control-review-v1",account,"request-deletion",1,0,1,true]))},{explicit:true,browserToken:input.browserToken});assert(deleteGrant);
   const deleteAtRestored=rollback=>run("control","SELECT bfit_account.customer_confirmed_deletion_review($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,true) AS result",[sha(input.browserToken),ref,snap.epoch,snap.binding.generation,account,1,0,1,sha(deleteGrant)],rollback);
   let fixtureJob=null;
   try{
    const rolled=await deleteAtRestored(true);assert.equal(rolled.status,"deletion-review-requested");assert.deepEqual(grantRows(),originalGrants);assert.equal(sql("SELECT count(*) FROM bfit_account.deletion_review_job WHERE job_id='"+rolled.jobId+"'::uuid"),"0");
    const applied=await deleteAtRestored(false);assert.equal(applied.status,"deletion-review-requested");assert.equal(applied.deletionAuthorized,false);fixtureJob=applied.jobId;assert.match(fixtureJob,/^[a-f0-9-]{36}$/);assert.deepEqual(grantRows(),closedGrants);
    assert.equal(sql("SELECT count(*) FROM bfit_account.deletion_review_job WHERE job_id='"+fixtureJob+"'::uuid AND account_id='"+account+"'::uuid"),"1");
    held(await deleteAtRestored(false));assert.equal(await vread(newBinding),null);held(await restoredTx.receipt(claims,restoredPlan.intent));assert.equal(count(),"5");
    pass("unified deletion review retires restored grants before committing the durable job, preserves records and rejects replay");
   }finally{
    if(fixtureJob)sql("DELETE FROM bfit_account.deletion_review_job WHERE job_id='"+fixtureJob+"'::uuid AND account_id='"+account+"'::uuid");
    restoreFixture();
   }


   sql(readFileSync(new URL("./scoped-repeat-recovery.candidate.sql",import.meta.url),"utf8"));
   const repeatGrant=async(operation,domain,epoch)=>{
    const prefix=operation==="scoped-revoke"?"bfit-scoped-revoke-v1":"bfit-scoped-recovery-head-v1";
    const token=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation,requestDigest:sha(JSON.stringify([prefix,account,domain,1,epoch,epoch,true]))},{explicit:true,browserToken:input.browserToken});assert(token);return token;
   };
   const revokeAgain=(token,{domain="nutrition",epoch=3,browser=input.browserToken,rollback=false}={})=>run("control","SELECT bfit_account.customer_scoped_revoke($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,$10,true) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,domain,1,epoch,epoch,sha(token)],rollback);
   const revokeAgainToken=await repeatGrant("scoped-revoke","nutrition",3);
   held(await revokeAgain(revokeAgainToken,{domain:"training"}));held(await revokeAgain(revokeAgainToken,{browser:"b".repeat(64)}));held(await revokeAgain(await repeatGrant("scoped-revoke","nutrition",1),{epoch:1}));
   assert.deepEqual(grantRows(),originalGrants);
   const repeatRolled=await revokeAgain(revokeAgainToken,{rollback:true});assert.equal(repeatRolled.status,"scope-revoked");assert.equal(repeatRolled.scopeEpoch,4);assert.deepEqual(grantRows(),originalGrants);
   const repeatRevoked=await revokeAgain(revokeAgainToken);assert.equal(repeatRevoked.status,"scope-revoked");assert.equal(repeatRevoked.scopeRevision,4);assert.equal(repeatRevoked.scopeEpoch,4);assert.deepEqual(grantRows(),{training:[true,1,1],nutrition:[false,4,4]});held(await revokeAgain(revokeAgainToken));
   pass("unified second scoped revocation closes only the restored domain and rejects stale epoch and confirmation replay");
   const headAgain=(token,{domain="nutrition",epoch=4,browser=input.browserToken,rollback=false,lane="history"}={})=>run(lane,"SELECT bfit_account.customer_scoped_recovery_head_at_consent($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,true) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,domain,1,epoch,sha(token)],rollback);
   const headAgainToken=await repeatGrant("scoped-recovery-head","nutrition",4);
   held(await headAgain(headAgainToken,{domain:"training"}));held(await headAgain(headAgainToken,{browser:"b".repeat(64)}));held(await headAgain(headAgainToken,{lane:"control"}));held(await recoveryHead(await repeatGrant("scoped-recovery-head","nutrition",2)));
   held(await headAgain(await repeatGrant("scoped-recovery-head","nutrition",2),{epoch:2}));
   const headRolled=await headAgain(headAgainToken,{rollback:true});assert.equal(headRolled.status,"recovery-head-reviewed");
   const again=await headAgain(headAgainToken);assert.equal(again.status,"recovery-head-reviewed");assert.equal(again.scopeRevision,4);assert.equal(again.scopeEpoch,4);assert.equal(again.revision,3);assert.equal(again.digest,observed.digest);assert.equal(again.consentAuthorized,false);assert.equal(again.uploadAuthorized,false);assert(!Object.hasOwn(again,"raw"));held(await headAgain(headAgainToken));
   assert.deepEqual(grantRows(),{training:[true,1,1],nutrition:[false,4,4]});assert.equal((await vread(oldBinding,"training")).digest,plan.intent.nextDigest);
   pass("unified epoch-four recovery returns verified digest only and holds old epoch, wrong domain and replay");

   const repeatConsent={...recoveryConsent,revision:4,epoch:4},repeatCheckpoint={...recoveryCheckpoint,revision:again.revision,digest:again.digest};
   const repeatLocal={...repeatCheckpoint,raw:restoredRaw};
   const priorProof={...recoveryBackup,localDigest:again.digest};
   const currentProof={...priorProof,scopeEpoch:4,identityRevision:1,backupDigest:sha("fixture independently reopened epoch-four backup")};
   const verifyRepeat=(backup=currentProof,consent=repeatConsent)=>reviewMatchingRecoveryHead({enabled:true,explicit:true,domain:"nutrition",readScope:async()=>recoveryScope,readConsent:async()=>consent,readRecoveryHead:async()=>again,readAttachment:async()=>recoveryAttachment,readBackup:async()=>backup,readCheckpoint:async()=>repeatCheckpoint,readLocal:async()=>repeatLocal});
   held(await verifyRepeat(priorProof));held(await verifyRepeat({...currentProof,scopeEpoch:2}));held(await verifyRepeat({...currentProof,identityRevision:2}));held(await verifyRepeat(currentProof,recoveryConsent));
   const repeatMatching=await verifyRepeat();assert.equal(repeatMatching.status,"matching-recovery-reviewed");assert.equal(repeatMatching.scopeEpoch,4);assert.equal(repeatMatching.baseRevision,3);assert.equal(repeatMatching.baseDigest,observed.digest);assert.equal(repeatMatching.consentAuthorized,false);
   pass("actual second revoked head requires current epoch and identity in injected backup proof before matching recovery review");

   // Generalized version gate: complete a second reconsent, actual append,
   // and third revocation, not a new hardcoded endpoint per cycle.
   sql(readFileSync(new URL("./scoped-monotonic-lifecycle.candidate.sql",import.meta.url),"utf8"));
   const secondArgs={cr:4,ep:4,rev:repeatMatching.baseRevision,head:repeatMatching.baseDigest,review:repeatMatching.reviewDigest};
   const secondToken=await issue(secondArgs);
   const secondApply={cr:4,ep:4,baseRev:secondArgs.rev,h:secondArgs.head,r:secondArgs.review};
   held(await apply(secondToken,{...secondApply,cr:2,ep:2}));held(await apply(secondToken,{...secondApply,r:matching.reviewDigest}));
   const secondRolled=await apply(secondToken,{...secondApply,rollback:true});assert.equal(secondRolled.status,"scope-reconsented");assert.deepEqual(grantRows(),{training:[true,1,1],nutrition:[false,4,4]});
   const second=await apply(secondToken,secondApply);assert.equal(second.status,"scope-reconsented");assert.equal(second.scopeEpoch,5);assert.equal(second.uploadAuthorized,false);held(await apply(secondToken,secondApply));
   const fifthBinding={...newBinding,scopeRevision:5,scopeEpoch:5};
   const fifthHead=await vread(fifthBinding);assert.equal(fifthHead.digest,observed.digest);assert.equal(fifthHead.revision,3);assert.equal(await vread(newBinding),null);
   held(await restoredTx.receipt(claims,restoredPlan.intent));
   held(await restoredTx.receipt(claims,{...restoredPlan.intent,scopeEpoch:5}));
   pass("unified repeated reconsent advances 4 to 5 and cannot revive prior read or receipt authorization");
   const fifthFood=transition(nextFood,claims.sub,nextFood.revision,{type:"diary",action:{type:"add",entry:{id:"nutrition_reconsent_2",date:"2026-12-23",meal:"Dinner",item:note("Fixture second restored meal")}}},{today:"2026-12-23"});
   const fifthRaw=JSON.stringify([[foodKey,encodeBundle(fifthFood,claims.sub)]]);
   const fifthLocal={...repeatCheckpoint,raw:fifthRaw,digest:sha(fifthRaw)};
   const fifthTx=createScopedUpdateAtConsentTransactions({...restoredConfig,readCheckpoint:async()=>repeatCheckpoint,readLocal:async()=>fifthLocal});
   const fifthPlan=await fifthTx.prepare(fifthBinding,claims,"nutrition",randomUUID());assert.equal(fifthPlan.status,"scoped-update-reviewed");assert.equal(fifthPlan.intent.scopeEpoch,5);
   const fifthGrant=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"scoped-update",requestDigest:fifthPlan.confirmationDigest},{explicit:true,browserToken:input.browserToken});assert(fifthGrant);
   const fifthContext={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:fifthGrant};
   held(await fifthTx.write(fifthContext,claims,{...fifthPlan.intent,scopeEpoch:3}));held(await fifthTx.receipt(claims,fifthPlan.intent));
   const fifthWrite=await fifthTx.write(fifthContext,claims,fifthPlan.intent);assert.equal(fifthWrite.status,"commit-acknowledged");assert.equal(fifthWrite.scopeEpoch,5);
   const fifthReceipt=await fifthTx.receipt(claims,fifthPlan.intent);assert.equal(fifthReceipt.status,"receipt-verified");assert.equal(fifthReceipt.scopeEpoch,5);
   assert.equal(sql("SELECT scope_epoch FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=4"),"5");assert.equal((await vread(fifthBinding)).digest,fifthReceipt.digest);assert.equal(count(),"6");held(await fifthTx.write(fifthContext,claims,fifthPlan.intent));
   pass("unified monotonic write and receipt admit a fresh epoch-five event with no previous epoch replay");

   // The local-consumer contract is fed by actual restricted server
   // readers rather than fixture-shaped receipts or invented raw snapshots.
   let currentBinding=fifthBinding;
   const bridgeConfig={enabled:true,domain:"nutrition",readBinding:async()=>currentBinding,readClaims:async()=>claims,readHistory:versioned,readReceipt:(c,i)=>fifthTx.receipt(c,i)};
   const evidence=createRestoredLocalEvidence(bridgeConfig),req={accountId:account,subject:claims.sub,domain:"nutrition",revision:4,digest:fifthReceipt.digest,scopeEpoch:5};
   const scopeEvidence=await evidence.readScope();assert.equal(scopeEvidence.status,"scope-verified");assert.equal(scopeEvidence.identityRevision,1);
   const currentConsent=await evidence.readConsent("nutrition");assert.equal(currentConsent.status,"scope-consent-verified");assert.equal(currentConsent.epoch,5);
   assert.deepEqual(await evidence.readReceipt(fifthPlan.intent),fifthReceipt);
   const actualLocalCloud=await evidence.readCloudRevision(req);assert.equal(actualLocalCloud.scopeEpoch,5);assert.equal(actualLocalCloud.raw,fifthRaw);
   assert.equal(await evidence.readConsent("training"),null);assert.equal(await evidence.readReceipt(restoredPlan.intent),null);
   for(const invalid of [{...req,scopeEpoch:3},{...req,revision:3},{...req,digest:"b".repeat(64)},{...req,accountId:randomUUID()}])assert.equal(await evidence.readCloudRevision(invalid),null);
   currentBinding={...fifthBinding,identityRevision:2};assert.equal(await evidence.readScope(),null);currentBinding=fifthBinding;
   assert.equal(await createRestoredLocalEvidence({...bridgeConfig,enabled:false}).readCloudRevision(req),null);
   pass("actual restricted server evidence feeds restored local scope consent receipt and exact head bytes without write authority");

   const thirdToken=await repeatGrant("scoped-revoke","nutrition",5);
   const third=await revokeAgain(thirdToken,{epoch:5});assert.equal(third.status,"scope-revoked");assert.equal(third.scopeEpoch,6);held(await fifthTx.receipt(claims,fifthPlan.intent));assert.equal(await vread(fifthBinding),null);
   const sixth=await headAgain(await repeatGrant("scoped-recovery-head","nutrition",6),{epoch:6});assert.equal(sixth.status,"recovery-head-reviewed");assert.equal(sixth.scopeEpoch,6);assert.equal(sixth.digest,fifthReceipt.digest);assert.equal(sixth.revision,4);assert.equal(count(),"6");
   assert.equal((await vread(oldBinding,"training")).digest,plan.intent.nextDigest);
   assert.equal(await evidence.readConsent("nutrition"),null);assert.equal(await evidence.readReceipt(fifthPlan.intent),null);assert.equal(await evidence.readCloudRevision(req),null);
   pass("unified third revocation advances to epoch six and digest-only recovery preserves the entire history");
   // Remove test-only append and restore revoked baseline for earlier fixtures.
   sql("DELETE FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=4; UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=4,epoch=4 WHERE account_id='"+account+"'::uuid AND domain='nutrition'");


   held(await restoredTx.receipt(claims,restoredPlan.intent));held(await restoredTx.prepare(newBinding,claims,"nutrition",randomUUID()));assert.equal(await vread(newBinding),null);assert.equal(count(),"5");
   pass("revoked restored consent denies new writes and prior epoch receipts while preserving the new event");
   // Disposable rollback to baseline for remaining preexisting lifecycle cases.
   sql("DELETE FROM bfit_training_candidate.scoped_event WHERE account_id='"+account+"'::uuid AND domain='nutrition' AND revision=3");
   sql("UPDATE bfit_training_candidate.scoped_consent SET enabled=true,revision=3,epoch=3 WHERE account_id='"+account+"'::uuid AND domain='nutrition'");

   // Old receipt/writer paths remain held after reconsent; data version
   // permission is not inferred from a fresh read.
   assert.equal(await read(binding,claims,"nutrition","head"),null);
   sql("UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=2,epoch=2 WHERE account_id='"+account+"'::uuid AND domain='nutrition'");
   assert.equal(await vread(newBinding),null);assert.equal(await vread(oldBinding),null);assert.equal(count(),"4");
   pass("revoked consent denies versioned history without deleting or rewriting stored data");

  }finally{
   // Restore synthetic revoked baseline for remaining existing lifecycle tests.
   sql("UPDATE bfit_training_candidate.scoped_consent SET enabled=false,revision=2,epoch=2 WHERE account_id='"+account+"'::uuid AND domain='nutrition'");
  }
  }


  {
   // Durable account-owned history, actual native snapshot and explicit
   // fixture entitlement. This is not a provider grant or deployed route.
   sql(readFileSync(new URL("./imported-history-storage.candidate.sql",import.meta.url),"utf8"));
   const catalog={schema_version:"1.1",entries:[{id:"BFIT-00001",name:"Squat",aliases:[],readiness:"Beginner"},{id:"BFIT-00026",name:"Dumbbell Bench Press",aliases:["DB Bench Press"],readiness:"Beginner"}]};
   const historyBinding={status:"verified",ownerId:account,sessionBinding:claims.session_id,epoch:1};
   const hostConfig={enabled:true,fixtureMode:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane,claims,identityRevision:1,scopeEpoch:1,catalog,timeZone:"UTC"};
   const host=createDisposableImportedHistoryAuthority(hostConfig);
   const api=composeHistoricalAuthority({enabled:true,fixtureMode:true,authority:host,session:()=>historyBinding,catalog});
   const rawState=async()=>host.read({ownerId:account,sessionBinding:claims.session_id,epoch:1});
   const rows=()=>sql("SELECT count(*) FROM bfit_training_candidate.imported_history_batch");
   try{
    const before=await rawState();assert(before);assert.equal(before.nativeComparisonComplete,true);assert(before.native.length>=1);assert(before.native.every(s=>s.entries.every(e=>e.exerciseId==="BFIT-00001"&&e.role==="unknown")));assert.equal(before.grant,null);assert.equal(before.history.revision,0);assert.equal(rows(),"0");
    await assert.rejects(api.comparison());
    const off=createDisposableImportedHistoryAuthority({...hostConfig,fixtureMode:false});assert.equal(await off.read({ownerId:account,sessionBinding:claims.session_id,epoch:1}),null);
    const wrong=await host.read({ownerId:"22222222-2222-4222-8222-222222222222",sessionBinding:claims.session_id,epoch:1});assert.equal(wrong,null);
    const badSession=await host.read({ownerId:account,sessionBinding:randomUUID(),epoch:1});assert.equal(badSession,null);
    assert.equal(sql("SELECT has_table_privilege('bfit_customer_native_write_gateway','bfit_training_candidate.imported_history_batch','SELECT')"),"f");
    assert.equal(sql("SELECT has_table_privilege('bfit_training_linker','bfit_training_candidate.imported_history_batch','UPDATE')"),"f");
    assert.equal(sql("SELECT has_table_privilege('bfit_training_linker','bfit_training_candidate.imported_history_batch','DELETE')"),"f");
    pass("durable historical candidate reads actual native comparison, denies foreign binding and has no paid grant by default");
    sql("INSERT INTO bfit_training_candidate.imported_history_fixture_grant(account_id,subject,session_id,identity_revision,scope_epoch,entitlement_revision,valid_until) VALUES('"+account+"','"+claims.sub+"','"+claims.session_id+"',1,1,1,floor(extract(epoch FROM clock_timestamp()))::bigint+600)");
    const context=await api.comparison();assert(context.existing.length>=1);
    let state=beginHistoricalImport("12/2/2026\nDB Bench Press\n2 sets of 10 at 50 lb",catalog);
    const action=(type,args,ctx={})=>{const v=previewHistoricalImportAction(state,{type,args,expectedRevision:state.revision},ctx);state=confirmHistoricalImportAction(state,v,ctx,{confirmed:true});};
    action("begin-mapping");action("mapping",{groupKey:state.mapping.groups[0].key,exerciseId:"BFIT-00026",scope:"remaining"});
    action("build-draft",{approvedLines:[3],dateByLine:{1:"2026-12-02"},loadBasisByLine:{3:"per-implement"}});
    action("begin-duplicates",{historyRevision:context.historyRevision},context);
    const ticket=await api.preview(state,{batchId:"import-durable-01"});
    await assert.rejects(api.save(state,ticket,{confirmed:false}));
    sql("UPDATE bfit_training_candidate.imported_history_fixture_grant SET entitlement_revision=2 WHERE account_id='"+account+"'");
    await assert.rejects(api.save(state,ticket,{confirmed:true}));assert.equal(rows(),"0");
    let fresh;
    {
     const {origin,cookie,resolveSession,auth}=connectedRequest;
     const route=createConnectedPersonalRuntime({enabled:true,origin,catalog,resolveSession,auth,openHistory:async s=>{
      // Scope 1 is the existing training scope in this disposable fixture;
      // the authority independently rechecks identity, scope and entitlement.
      const binding={status:"verified",ownerId:s.identity.accountId,sessionBinding:s.claims.session_id,epoch:1};
      const owned=createDisposableImportedHistoryAuthority({...hostConfig,claims:s.claims,identityRevision:s.identity.identityRevision});
      return composeHistoricalAuthority({enabled:true,fixtureMode:true,authority:owned,session:()=>binding,catalog});
     }});
     const call=(action,args={},opts={})=>route(new Request(origin+"/bfit/api/connected-history",{method:"POST",headers:{origin,"content-type":"application/json",cookie,...opts},body:JSON.stringify({action,args})}));
     const accountView=await (await route(new Request(origin+"/bfit/api/connected-account",{headers:{cookie}}))).json();
     assert.equal(accountView.status,"account-ready");assert.equal(accountView.lifecycle,"active");assert.equal(accountView.membership,"unknown");
     assert.equal((await call("summary",{},{cookie:""})).status,401);
     assert.equal((await call("summary",{},{cookie:"__Host-bfit-browser="+"b".repeat(64)+"; __Host-bfit-customer="+input.sessionToken})).status,401);
     assert.equal((await call("summary",{},{origin:"https://foreign.example"})).status,403);
     const compared=await (await call("compare",{sourceText:state.sourceText})).json();assert.equal(compared.status,"comparison-ready");assert.deepEqual(compared.context,context);
     const checkpoint=exportHistoricalCheckpoint(state),review=await (await call("preview",{checkpoint,batchId:"import-durable-01",continuation:false})).json();assert.equal(review.status,"review-ready");fresh=review.ticket;
     const body={checkpoint,ticket:fresh,confirmed:true,acknowledgePartial:false};
     assert.equal((await call("save",{...body,confirmed:false})).status,409);
     const responses=await Promise.all([call("save",body),call("save",body)]),results=await Promise.all(responses.map(x=>x.json()));
     assert.equal(results.filter(v=>v.status==="saved").length,1);assert.equal(rows(),"1");
     const progress=await (await call("summary")).json();assert.equal(progress.status,"history-ready");assert.equal(progress.progress.results,2);
     pass("connected runtime uses actual browser login and verified provider identity to save reviewed account history and read Progress");
    }
    const reopened=composeHistoricalAuthority({enabled:true,fixtureMode:true,authority:createDisposableImportedHistoryAuthority(hostConfig),session:()=>historyBinding,catalog});
    const saved=await reopened.records();assert.equal(saved.ledger.revision,1);assert.equal(saved.ledger.batches[0].sessions[0].entries.length,2);assert.deepEqual((await rawState()).native,before.native);
    await assert.rejects(api.save(state,fresh,{confirmed:true}));

    // A second independent source, with deliberately lost commit response.
    const context2=await reopened.comparison();
    let state2=beginHistoricalImport("12/3/2026\nDB Bench Press\n2 sets of 9 at 45 lb",catalog);
    const action2=(type,args,ctx={})=>{const v=previewHistoricalImportAction(state2,{type,args,expectedRevision:state2.revision},ctx);state2=confirmHistoricalImportAction(state2,v,ctx,{confirmed:true});};
    action2("begin-mapping");action2("mapping",{groupKey:state2.mapping.groups[0].key,exerciseId:"BFIT-00026",scope:"remaining"});
    action2("build-draft",{approvedLines:[3],dateByLine:{1:"2026-12-03"},loadBasisByLine:{3:"per-implement"}});
    action2("begin-duplicates",{historyRevision:context2.historyRevision},context2);
    const lostHost=createDisposableImportedHistoryAuthority({...hostConfig,connectLane:async lane=>{const db=connectRealFixtureLane(lane);let appended=false;return {query:async(q,args)=>{const v=await db.query(q,args);if(q.includes("customer_imported_history_append("))appended=true;if(q==="COMMIT"&&appended)throw Error("fixture lost committed import acknowledgement");return v;},close:()=>db.close()};}});
    const lostApi=composeHistoricalAuthority({enabled:true,fixtureMode:true,authority:lostHost,session:()=>historyBinding,catalog});
    const secondTicket=await lostApi.preview(state2,{batchId:"import-durable-02"});
    const uncertain=await lostApi.save(state2,secondTicket,{confirmed:true});
    assert.equal(uncertain.status,"commit-review-required");assert.equal(rows(),"2");
    const locator=uncertain.receipt;assert.equal(locator.revision,2);assert.equal(locator.batchId,"import-durable-02");
    const receipt=await reopened.verifySaved(locator);assert.equal(receipt.status,"saved-batch-verified");assert.equal(receipt.uploadAuthorized,false);
    for(const invalid of [{...locator,ownerId:randomUUID()},{...locator,scopeEpoch:3},{...locator,revision:1},{...locator,batchDigest:"b".repeat(64)},{...locator,batchId:"import-unknown-01"}])assert.equal((await reopened.verifySaved(invalid)).status,"review-required");
    await assert.rejects(lostApi.save(state2,secondTicket,{confirmed:true}));assert.equal(rows(),"2");
    const savedAgain=await reopened.records();assert.equal(savedAgain.ledger.revision,2);assert.deepEqual(savedAgain.ledger.batches[0],saved.ledger.batches[0]);
    pass("actual historical import lost commit acknowledgement recovers exact durable batch without resend or foreign receipt access");
    sql("DELETE FROM bfit_training_candidate.imported_history_fixture_grant WHERE account_id='"+account+"'");
    assert.deepEqual((await reopened.records()).ledger,savedAgain.ledger);await assert.rejects(reopened.comparison());assert.equal(rows(),"2");assert.equal((await reopened.verifySaved(locator)).status,"saved-batch-verified");
    pass("actual owner transaction commits one reviewed historical batch across racing saves, reopens after cancellation and preserves native history");

    sql(readFileSync(new URL("./imported-history-deletion-inventory.candidate.sql",import.meta.url),"utf8"));
    sql("INSERT INTO bfit_training_candidate.imported_history_fixture_grant(account_id,subject,session_id,identity_revision,scope_epoch,entitlement_revision,valid_until) VALUES('"+account+"','"+claims.sub+"','"+claims.session_id+"',1,1,3,floor(extract(epoch FROM clock_timestamp()))::bigint+600)");
    const priorGrants=sql("SELECT jsonb_object_agg(domain,jsonb_build_array(enabled,revision,epoch)) FROM bfit_training_candidate.scoped_consent WHERE account_id='"+account+"'");
    const deleteToken=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"request-deletion",requestDigest:sha(JSON.stringify(["bfit-control-review-v1",account,"request-deletion",1,0,1,true]))},{explicit:true,browserToken:input.browserToken});assert(deleteToken);
    const request=await run("control","SELECT bfit_account.customer_confirmed_deletion_review($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,true) AS result",[sha(input.browserToken),ref,snap.epoch,snap.binding.generation,account,1,0,1,sha(deleteToken)]);
    assert.equal(request.status,"deletion-review-requested");
    const job=request.jobId;assert.match(job,/^[a-f0-9-]{36}$/);
    const inventory=(id=job,approval=trialApprovalDigest)=>JSON.parse(sql("SET SESSION AUTHORIZATION bfit_deletion_review_worker; SELECT bfit_account.inspect_imported_history_deletion('"+id+"'::uuid,'"+approval+"')"));
    try{
     held(inventory(randomUUID()));held(inventory(job,"b".repeat(64)));
     const observed=inventory();assert.equal(observed.status,"imported-history-deletion-inventory-reviewed");assert.equal(observed.jobId,job);assert.equal(observed.identityRevision,2);assert.deepEqual(observed.counts,{importedHistoryBatches:2,importedHistoryFixtureGrants:1});assert.equal(observed.deletionAuthorized,false);assert.equal(observed.providerInventoryComplete,false);assert(!JSON.stringify(observed).includes("Bench Press"));
     assert.equal(sql("SELECT has_column_privilege('bfit_scoped_deletion_inventory_owner','bfit_training_candidate.imported_history_batch','raw','SELECT')"),"f");
     assert.equal(sql("SELECT has_table_privilege('bfit_scoped_deletion_inventory_owner','bfit_training_candidate.imported_history_batch','DELETE')"),"f");
     assert.equal(await rawState(),null);assert.equal(rows(),"2");assert.equal((await reopened.verifySaved(locator)).status,"review-required");
     pass("durable deletion review inventories actual imported history and fixture grant without payload access or erasure");
    }finally{
     // Restore only disposable fixture state; this is not an undo endpoint.
     sql("DELETE FROM bfit_account.deletion_review_job WHERE job_id='"+job+"'; UPDATE bfit_account.identity SET lifecycle='active',revision=1 WHERE account_id='"+account+"'; UPDATE bfit_training_candidate.consent SET enabled=false,revision=0,epoch=1 WHERE account_id='"+account+"'");
     for(const [domain,[enabled,revision,epoch]] of Object.entries(JSON.parse(priorGrants)))sql("UPDATE bfit_training_candidate.scoped_consent SET enabled="+enabled+",revision="+revision+",epoch="+epoch+" WHERE account_id='"+account+"' AND domain='"+domain+"'");
    }

   }finally{
    // Fixture cleanup only; retention and deletion integration still open.
    sql("DROP FUNCTION IF EXISTS bfit_account.inspect_imported_history_deletion(uuid,text); DROP FUNCTION bfit_account.customer_imported_history_append(uuid,bigint,bigint,bigint,bigint,text,bigint,text); DROP FUNCTION bfit_account.customer_imported_history_state(uuid,bigint,bigint); DROP TABLE bfit_training_candidate.imported_history_fixture_grant; DROP TABLE bfit_training_candidate.imported_history_batch");
   }
  }

  // Test actual account-level control and shared lock against populated scopes.
  const legacyEnable=()=>run("control","SELECT bfit_account.customer_consent_control($1::uuid,$2,$3,$4,$5,true) AS result",[account,"enable-sync",1,0,1]);
  held(await legacyEnable());assert.equal((await read(binding,claims,"training","head")).digest,plan.intent.nextDigest);pass("legacy global enable is held when scoped history exists");
  sql("UPDATE bfit_account.identity SET lifecycle='paused' WHERE account_id='"+account+"'::uuid");
  try{held(await tx.receipt(claims,plan.intent));assert.equal(await read(binding,claims,"training","head"),null);}finally{sql("UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='"+account+"'::uuid");}
  pass("paused identity blocks scoped receipt and history even before scope grant retirement");
  const control=createControlLaneConsentMutation({enabled:true,issuer:claims.iss,trialApprovalDigest,connectLane:connectRealFixtureLane});
  const pause={account,operation:"pause",identityRevision:1,consentRevision:0,epoch:1,explicit:true};
  const pc=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"pause",requestDigest:await controlReviewDigest(pause)},{explicit:true,browserToken:input.browserToken});assert(pc);
  const pauseContext={...input,browserEpoch:snap.epoch,generation:snap.binding.generation,confirmationToken:pc};
  const paused=await control(pauseContext,claims,pause);assert.equal(paused.status,"control-applied");assert.equal(paused.lifecycle,"paused");
  assert.equal(sql("SELECT count(*) FROM bfit_training_candidate.scoped_consent WHERE enabled=false AND revision=2 AND epoch=2"),"2");
  assert.equal(await read(binding,claims,"training","head"),null);held(await tx.receipt(claims,plan.intent));assert.equal(count(),"4");
  pass("account-wide pause retires both scoped grants without erasing stored records");
  const resume={account,operation:"resume",identityRevision:2,consentRevision:1,epoch:2,explicit:true};
  const rc=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"resume",requestDigest:await controlReviewDigest(resume)},{explicit:true,browserToken:input.browserToken});assert(rc);
  const resumed=await control({...pauseContext,confirmationToken:rc},claims,resume);assert.equal(resumed.status,"control-applied");assert.equal(resumed.lifecycle,"active");assert.equal(resumed.enabled,false);
  assert.equal(await read({...binding,identityRevision:3},claims,"training","head"),null);assert.equal(await read({...binding,identityRevision:3},claims,"nutrition","head"),null);assert.equal(count(),"4");
  pass("resume restores identity without reactivating either scoped consent");
  const inventory=(id=account,rev=3)=>run("control","SELECT bfit_account.customer_scoped_deletion_inventory($1::uuid,$2) AS result",[id,rev]);
  held(await inventory());pass("deletion inventory unavailable while account is active");
  const deletionDigest=sha(JSON.stringify(["bfit-control-review-v1",account,"request-deletion",3,2,3,true]));
  const dt=await confirmations.issue({sessionRef:ref,subject:claims.sub,session:claims.session_id,account,operation:"request-deletion",requestDigest:deletionDigest},{explicit:true,browserToken:input.browserToken});assert(dt);
  const requestDeletion=(browser=input.browserToken,ir=3,rollback=false)=>run("control","SELECT bfit_account.customer_confirmed_deletion_review($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,true) AS result",[sha(browser),ref,snap.epoch,snap.binding.generation,account,ir,2,3,sha(dt)],rollback);
  held(await run("control","SELECT bfit_account.customer_consent_control($1::uuid,$2,$3,$4,$5,true) AS result",[account,"request-deletion",3,2,3]));
  held(await requestDeletion("b".repeat(64)));held(await requestDeletion(input.browserToken,2));held(await inventory());pass("deletion review requires exact browser-bound confirmation rather than legacy control");
  assert.equal((await requestDeletion(input.browserToken,3,true)).status,"deletion-review-requested");held(await inventory());assert.equal(count(),"4");pass("rolled back deletion review preserves account state and records");
  const requested=await requestDeletion();assert.equal(requested.status,"deletion-review-requested");assert.equal(requested.identityRevision,4);assert.equal(requested.deletionAuthorized,false);
  held(await requestDeletion());assert.equal(await read({...binding,identityRevision:4},claims,"training","head"),null);assert.equal(count(),"4");pass("confirmed deletion review closes access but retains data and denies replay");
  frozen("INSERT INTO public.bfit_account_sync_training_snapshot(user_id) VALUES('"+claims.sub+"'::uuid)");assert.equal(legacyCount(),"1");pass("legacy writer cannot recreate records during deletion review");
  try{
   held(await inventory(account,2));held(await inventory("22222222-2222-4222-8222-222222222222",3));
   const inv=await inventory(account,4);assert.equal(inv.status,"deletion-inventory-reviewed");assert.equal(inv.deletionAuthorized,false);assert.equal(inv.providerInventoryComplete,false);
   assert.deepEqual(inv.scoped,{training:{consent:1,initial:1,events:3},nutrition:{consent:1,initial:1,events:1}});
   assert.equal(Object.keys(inv.legacy).length,8);assert(Object.values(inv.legacy).every(x=>x===0));assert.equal(count(),"4");
   pass("deletion-review inventory counts both domains without disclosing payload or authorizing erasure");
   const expected={authUsers:Number(sql("SELECT count(*) FROM auth.users WHERE id='"+claims.sub+"'::uuid")),authSessions:Number(sql("SELECT count(*) FROM auth.sessions WHERE user_id='"+claims.sub+"'::uuid")),authIdentities:Number(sql("SELECT count(*) FROM auth.identities WHERE user_id='"+claims.sub+"'::uuid")),authRefreshTokens:Number(sql("SELECT count(*) FROM auth.refresh_tokens WHERE user_id::text='"+claims.sub+"'")),credentials:Number(sql("SELECT count(*) FROM bfit_customer_state.credential WHERE account='"+account+"'::uuid AND subject='"+claims.sub+"'::uuid")),browserBindings:Number(sql("SELECT count(*) FROM bfit_customer_state.browser_fence b JOIN bfit_customer_state.credential c ON b.credential_ref=c.ref WHERE c.account='"+account+"'::uuid AND c.subject='"+claims.sub+"'::uuid")),confirmations:Number(sql("SELECT count(*) FROM bfit_customer_state.confirmation k WHERE EXISTS(SELECT 1 FROM bfit_customer_state.credential c WHERE c.account='"+account+"'::uuid AND c.subject='"+claims.sub+"'::uuid AND k.session_hash=encode(sha256(convert_to(c.ref,'UTF8')),'hex'))"))};
   assert.deepEqual(inv.provider,expected);assert.equal(expected.authUsers,1);assert(expected.authSessions>=1);assert(expected.credentials>=1);assert(expected.browserBindings>=1);assert(expected.authIdentities>=1);
   assert(Number(sql("SELECT count(*) FROM auth.users"))>expected.authUsers);pass("provider inventory matches independently counted real Auth and BFIT session records without other users");
   for(const [table,column] of [["auth.users","encrypted_password"],["auth.refresh_tokens","token"],["bfit_customer_state.credential","ciphertext"],["bfit_customer_state.confirmation","token_hash"],["bfit_customer_state.pkce_flow","state_hash"]])assert.equal(sql("SELECT has_column_privilege('bfit_scoped_deletion_inventory_owner','"+table+"','"+column+"','SELECT')"),"f");
   for(const table of ["auth.users","auth.sessions","auth.refresh_tokens","bfit_customer_state.credential"])assert.equal(sql("SELECT has_table_privilege('bfit_scoped_deletion_inventory_owner','"+table+"','DELETE')"),"f");
   assert.equal(inv.providerInventoryComplete,false);assert.equal(inv.deletionAuthorized,false);pass("provider inventory grants no credential contents or erasure and remains incomplete");
   const wrong=await run("receipt","SELECT bfit_account.customer_scoped_deletion_inventory($1::uuid,$2) AS result",[account,3]);held(wrong);
   assert.equal(sql("SELECT has_column_privilege('bfit_scoped_deletion_inventory_owner','bfit_training_candidate.scoped_event','raw','SELECT')"),"f");
   assert.equal(sql("SELECT has_table_privilege('bfit_scoped_deletion_inventory_owner','bfit_training_candidate.scoped_event','DELETE')"),"f");
   pass("inventory owner has no payload or deletion privilege and wrong lane is denied");
  }finally{sql("UPDATE bfit_account.identity SET lifecycle='active' WHERE account_id='"+account+"'::uuid");}

  // Restore disposable fixture identity/legacy consent for later independent
  // enrollment and browser cases; scoped records are removed by fixture cleanup.
  sql("UPDATE bfit_account.identity SET revision=1 WHERE account_id='"+account+"'::uuid; UPDATE bfit_training_candidate.consent SET revision=0,epoch=1 WHERE account_id='"+account+"'::uuid");


 }finally{sql("DELETE FROM bfit_training_candidate.scoped_event");}
 console.log("PASS "+n+" real scoped append-only revision CAS and private history cases; disposable structural and semantic sync and revocation cases, no hosted admission");
}
