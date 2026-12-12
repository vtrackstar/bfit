// Fictional disposable SQL readback; no live customer data or delivery.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewCurrentPartitionExport} from "./customer-partition-export-review.mjs";
import {reconstructStableNativeDiary} from "./customer-partitioned-diary.mjs";
assert(process.env.CI==="true"&&process.env.BFIT_CUSTOMER_SUBSET_SQL==="1");
// Interactive mode keeps the disposable, rollback-only SQL transaction open.
// Only fixed context and page requests cross this test boundary.
const liveSql=process.argv.includes("--sql-readback");
const input=liveSql?(await import("node:readline")).createInterface({input:process.stdin,crlfDelay:Infinity}):null;
const stream=input?.[Symbol.asyncIterator]();
const receive=async()=>{const line=await stream.next();assert(!line.done);return JSON.parse(line.value);};
const {subject,account,trustedHead,head,pages,context}=liveSql?await receive():JSON.parse(readFileSync(0,"utf8"));
const readCurrent=async ordinal=>structuredClone(ordinal===-1?head:pages[ordinal]);
const args={subject,account,trustedHead,expectedContext:context,readCurrent,readContext:async()=>structuredClone(context)};
const r=await reviewCurrentPartitionExport(args);
assert.equal(r.status,"current-partition-export-reviewed");
const native=JSON.parse(await reconstructStableNativeDiary({subject,manifestRaw:head.manifestRaw, trustedManifestDigest:trustedHead.manifestDigest,pages:pages.map(p=>[p.digest,p.raw])}));
assert.deepEqual(r.archive.nutrition,native.nutrition);
assert.deepEqual(r.archive.habits,native.habits);
assert.deepEqual(r.archive.workouts,JSON.parse(head.rootRaw).workouts.map(([key,raw])=>({key,state:JSON.parse(raw)})));
assert.equal(r.historyComplete,false);assert.equal(r.deliveryAuthorized,false);assert.equal(r.restoreAuthorized,false);
const held=async overrides=>{const result=await reviewCurrentPartitionExport({...args,...overrides});assert.equal(result.status,"review-required");assert.equal(Object.hasOwn(result,"archive"),false);};
await held({account:"11111111-1111-4111-8111-111111111111"});
await held({trustedHead:{...trustedHead,digest:"0".repeat(64)}});
await held({trustedHead:{...trustedHead,manifestDigest:"0".repeat(64)}});
await held({readCurrent:async i=>i===0?null:readCurrent(i)});
await held({readCurrent:async i=>i===0?{...pages[0],raw:"{}"}:readCurrent(i)});
await held({readCurrent:async i=>i===0?{...pages[0],ordinal:1}:readCurrent(i)});
await held({readContext:async()=>({...context,lifecycle:"deletion-pending"})});
let n=0;await held({readContext:async()=>({...context,epoch:context.epoch+(n++?1:0)})});
let roots=0;await held({readCurrent:async i=>i===-1&&roots++?{status:"review-required"}:readCurrent(i)});
let sessions=0;await held({readContext:async()=>({...context,session:sessions++?"11111111-1111-4111-8111-111111111111":context.session})});
const paused={...context,lifecycle:"paused"};
assert.equal((await reviewCurrentPartitionExport({...args,expectedContext:paused,readContext:async()=>paused})).status,"current-partition-export-reviewed");
console.log("BFIT_PARTITION_EXPORT_REVIEW_PASS; exact current SQL readback; ten denials; paused context; no delivery or restore");

const {createPrivatePartitionExportDelivery}=await import("./customer-partition-export-delivery-candidate.mjs");
const {sha}=await import("./customer-edge-native-replay.mjs");
const sessionRef="fixture-export-session",session={subject,account,session:context.session};
const request={operation:"current-training-export",account,explicit:true,confirmation:"fixture-one-use"};
const binding={sessionRef,...session,operation:request.operation,requestDigest:await sha(JSON.stringify({operation:request.operation,account,explicit:true}))};
const packet={status:"partition-export-context-ready",context,trustedHead,releaseAdmission:false};
function setup(overrides={}){
 let used=false;
 const deps={enabled:true,resolveSession:async ref=>ref===sessionRef?session:null,
 consumeConfirmation:async(ticket,b)=>{if(used||ticket!==request.confirmation||JSON.stringify(b)!==JSON.stringify(binding))return false;used=true;return true;},
 discoverContext:async()=>structuredClone(packet),readCurrent:async(s,h,i)=>readCurrent(i),...overrides};
 return createPrivatePartitionExportDelivery(deps);
}
const deliver=setup(),delivered=await deliver(sessionRef,request);
assert.equal(delivered.status,"current-export-delivery-ready");
assert.deepEqual(JSON.parse(delivered.body),r.archive);
assert.equal(delivered.archiveDigest,await sha(delivered.body));
assert.equal(delivered.cacheControl,"no-store, private");
assert.equal(delivered.restoreAuthorized,false);
const denial=async result=>{assert.equal(result.status,"review-required");assert.equal(Object.hasOwn(result,"body"),false);};
await denial(await deliver(sessionRef,request));
await denial(await setup({enabled:false})(sessionRef,request));
await denial(await setup()("invalid-session",request));
await denial(await setup()(sessionRef,{...request,explicit:false}));
await denial(await setup()(sessionRef,{...request,account:"11111111-1111-4111-8111-111111111111"}));
await denial(await setup()(sessionRef,{...request,confirmation:"wrong"}));
await denial(await setup()(sessionRef,{...request,extra:true}));
await denial(await setup({readCurrent:async(s,h,i)=>i===0?null:readCurrent(i)})(sessionRef,request));
let calls=0;
await denial(await setup({discoverContext:async()=>++calls>=5?{status:"review-required"}:structuredClone(packet)})(sessionRef,request));
let checks=0;
await denial(await setup({resolveSession:async()=>++checks>=5?null:session})(sessionRef,request));
console.log("BFIT_PARTITION_EXPORT_DELIVERY_PASS; exact bytes; ten denials including replay and final context; simulated transport only");

const {createPrivatePartitionExportService}=await import("./customer-partition-export-service-candidate.mjs");
const {createCustomerEdgeTransactions}=await import("./customer-edge-transaction-candidate.mjs");
const fixtureClaims={sub:subject,session_id:context.session,iss:"https://plymigufepnnlzgybpuh.supabase.co/auth/v1",aud:"authenticated",role:"authenticated",is_anonymous:false,iat:100,exp:200};
const identity={account,claims:fixtureClaims};
function serviceSetup(overrides={}){
 let consumed=false,opened=0;
 const deps={enabled:true,resolveSession:async ref=>ref===sessionRef?structuredClone(identity):null,
 consumeConfirmation:async(ticket,b)=>{if(consumed||ticket!==request.confirmation||JSON.stringify(b)!==JSON.stringify(binding))return false;consumed=true;return true;},
 transactions:{
  partitionExportContext:async cmd=>{opened++;assert.deepEqual(cmd,{claims:fixtureClaims,account});return structuredClone(packet);},
  partitionExportRead:async cmd=>{opened++;assert.deepEqual(cmd.claims,fixtureClaims);assert.equal(cmd.account,account);assert.deepEqual(cmd.trustedHead,trustedHead);return readCurrent(cmd.ordinal);}
 },...overrides};
 return {service:createPrivatePartitionExportService(deps),opened:()=>opened};
}
const svc=serviceSetup(),svcResult=await svc.service(sessionRef,request);
assert.equal(svcResult.status,"current-export-delivery-ready");assert.equal(svcResult.body,delivered.body);
assert(svc.opened()>pages.length);
await denial(await svc.service(sessionRef,request));
const disabledService=serviceSetup({enabled:false});await denial(await disabledService.service(sessionRef,request));assert.equal(disabledService.opened(),0);
await denial(await serviceSetup().service(sessionRef,{...request,claims:fixtureClaims}));
await denial(await serviceSetup({resolveSession:async()=>({...identity,account:"11111111-1111-4111-8111-111111111111"})}).service(sessionRef,request));
let serviceResolutions=0;
await denial(await serviceSetup({resolveSession:async()=>++serviceResolutions>5?{...identity,claims:{...fixtureClaims,session_id:"11111111-1111-4111-8111-111111111111"}}:identity}).service(sessionRef,request));
let connections=0;
const disabledTransactions=createCustomerEdgeTransactions({enabled:true,connectLane:async()=>{connections++;throw Error("unexpected connection");}});
await denial(await serviceSetup({transactions:disabledTransactions}).service(sessionRef,request));assert.equal(connections,0);
const guardedTransactions=createCustomerEdgeTransactions({enabled:true,partitionExportEnabled:true,connectLane:async()=>{connections++;throw Error("fixture connection held");}});
await denial(await guardedTransactions.partitionExportContext({claims:fixtureClaims,account,extra:true}));
await denial(await guardedTransactions.partitionExportRead({claims:fixtureClaims,account,trustedHead,ordinal:4096}));
assert.equal(connections,0);
await denial(await serviceSetup({transactions:guardedTransactions}).service(sessionRef,request));assert.equal(connections,1);
console.log("BFIT_PARTITION_EXPORT_SERVICE_PASS; exact composed delivery; replay, forged claims, session change, disabled lanes and invalid commands held; simulated database driver");

 // Exercise the actual transaction implementation against a strict scripted
 // driver using exact SQL-derived records. This is not a live database test.
 const trace=[];
 let closed=0,committed=0,rolledBack=0;
 function scriptedConnection(fault=false){
  let role="fixture_export_login",begun=false,claimValue="";
  return {async query(q,a=[]){
   trace.push(q);
   if(q==="BEGIN"){assert(!begun);begun=true;return [];}
   if(q==="COMMIT"){assert.equal(role,"fixture_export_login");assert.equal(claimValue,"");committed++;return [];}
   if(q==="ROLLBACK"){rolledBack++;return [];}
   assert(begun);
   if(q.startsWith("SET LOCAL statement_timeout")||q.startsWith("SET LOCAL lock_timeout"))return [];
   if(q.includes("rolcanlogin AND NOT"))return [{restricted:true}];
   if(q.includes("pg_has_role(session_user,oid,'MEMBER')"))return [{role:"bfit_customer_history_gateway"}];
   if(q.includes("pg_has_role(session_user,$1,'USAGE')"))return [{inherited:false}];
   if(q.startsWith("SELECT current_user=session_user"))return [{original:role==="fixture_export_login",role}];
   if(q==="SELECT current_setting($1,true) AS v")return [{v:a[0]==="request.jwt.claims"?claimValue:""}];
   if(q==="SET LOCAL ROLE bfit_customer_history_gateway"){role="bfit_customer_history_gateway";return [];}
   if(q==="RESET ROLE"){role="fixture_export_login";return [];}
   if(q==="SELECT set_config('request.jwt.claims',$1,true)"){assert.deepEqual(JSON.parse(a[0]),fixtureClaims);claimValue=a[0];return [];}
   if(q==="SELECT set_config('request.jwt.claims','',true)"){claimValue="";return [];}
   assert.equal(role,"bfit_customer_history_gateway");assert(claimValue);
   if(q==="SELECT bfit_account.customer_partition_export_context($1::uuid) AS result"){assert.deepEqual(a,[account]);return [{result:structuredClone(packet)}];}
   if(q==="SELECT bfit_account.customer_partition_current_read($1::uuid,$2,$3,$4,$5) AS result"){
    assert.deepEqual(a.slice(0,4),[account,trustedHead.revision,trustedHead.digest,trustedHead.manifestDigest]);
    if(fault)throw Error("synthetic reader fault");
    return [{result:await readCurrent(a[4])}];
   }
   throw Error("unexpected SQL");
  },async close(){closed++;}};
 }
 const realTransactions=createCustomerEdgeTransactions({enabled:true,partitionExportEnabled:true,connectLane:async lane=>{assert.equal(lane,"history");return scriptedConnection();}});
 const completeService=serviceSetup({transactions:realTransactions});
 const completeResult=await completeService.service(sessionRef,request);
 assert.equal(completeResult.status,"current-export-delivery-ready");
 assert.equal(completeResult.body,delivered.body);
 assert(committed>=pages.length+2);assert.equal(closed,committed);assert.equal(rolledBack,0);
 const failingTransactions=createCustomerEdgeTransactions({enabled:true,partitionExportEnabled:true,connectLane:async()=>scriptedConnection(true)});
 await denial(await serviceSetup({transactions:failingTransactions}).service(sessionRef,request));
 assert.equal(rolledBack,1);assert.equal(closed,committed+rolledBack);
 console.log("BFIT_PARTITION_EXPORT_TRANSACTION_PROTOCOL_PASS; composed fixed SQL, dedicated role, claims cleanup, commit/close and rollback on reader fault; scripted driver only");

 // Provider contract qualification only: no real account, provider call,
 // credential, network or durable job store. Test acknowledgement vs proof.
 const {createReviewedProviderRevocation}=await import("./customer-reviewed-deletion-provider-candidate.mjs");
 const jobId="22222222-2222-4222-8222-222222222222";
 const providerJob={jobId,account,subject,identityRevision:context.identityRevision+1,consentRevision:2,epoch:context.epoch+1,reviewDigest:await sha("fictional owner review"),state:"database-complete"};
 const {state:providerJobState,...providerBinding}=providerJob;
 const providerDigest=await sha(JSON.stringify(providerBinding));
 const databaseDeletionResult={status:"reviewed-database-deletion-complete",trainingDataPurged:true,credentialsRetired:true,identityRetained:true,providerRevoked:false,providerErasureComplete:false,releaseAdmission:false};
 function providerFixture(overrides={}){
  let state="database-complete",revocations=0,records=0;
  const check=b=>assert.deepEqual(b,providerBinding);
  const deps={enabled:true,
   loadReviewedJob:async id=>id===jobId?{...providerJob,state}:null,
   readDatabaseProof:async b=>{check(b);return {bindingDigest:providerDigest,result:databaseDeletionResult};},
   revokeProviderSessions:async b=>{check(b);revocations++;return {bindingDigest:providerDigest,accepted:true};},
   verifyProviderRevocation:async b=>{check(b);return {bindingDigest:providerDigest,sessionsRevoked:true,credentialRefreshBlocked:true};},
   recordVerifiedRevocation:async b=>{check(b);records++;state="revocation-verified";return true;},...overrides};
  return {process:createReviewedProviderRevocation(deps),counts:()=>({state,revocations,records})};
 }
 const providerSuccess=providerFixture();
 const providerExpected={status:"provider-session-revocation-verified",providerRevoked:true,providerErasureComplete:false,backupErasureComplete:false,identityRetained:true,releaseAdmission:false};
 assert.deepEqual(await providerSuccess.process(jobId),providerExpected);
 assert.deepEqual(await providerSuccess.process(jobId),providerExpected);
 assert.deepEqual(providerSuccess.counts(),{state:"revocation-verified",revocations:1,records:2});
 const providerHold={status:"review-required",releaseAdmission:false};
 for(const overrides of [
  {enabled:false},
  {loadReviewedJob:async()=>null},
  {loadReviewedJob:async()=>({...providerJob,jobId:"33333333-3333-4333-8333-333333333333"})},
  {loadReviewedJob:async()=>({...providerJob,subject:account})},
  {loadReviewedJob:async()=>({...providerJob,state:"review-required"})},
  {readDatabaseProof:async()=>({bindingDigest:"0".repeat(64),result:databaseDeletionResult})},
  {readDatabaseProof:async()=>({bindingDigest:providerDigest,result:{...databaseDeletionResult,credentialsRetired:false}})},
  {revokeProviderSessions:async()=>({bindingDigest:providerDigest,accepted:false})},
  {revokeProviderSessions:async()=>{throw Error("provider unavailable");}},
  {verifyProviderRevocation:async()=>({bindingDigest:providerDigest,sessionsRevoked:false,credentialRefreshBlocked:true})},
  {verifyProviderRevocation:async()=>({bindingDigest:providerDigest,sessionsRevoked:true,credentialRefreshBlocked:false})},
  {verifyProviderRevocation:async()=>({bindingDigest:"0".repeat(64),sessionsRevoked:true,credentialRefreshBlocked:true})},
  {recordVerifiedRevocation:async()=>false}
 ]){
  const test=providerFixture(overrides);
  assert.deepEqual(await test.process(jobId),providerHold);
  assert.equal(test.counts().records,0);
 }
 let providerAttempts=0;
 const providerRetry=providerFixture({verifyProviderRevocation:async()=>({bindingDigest:providerDigest,sessionsRevoked:++providerAttempts>1,credentialRefreshBlocked:true})});
 assert.deepEqual(await providerRetry.process(jobId),providerHold);
 assert.deepEqual(await providerRetry.process(jobId),providerExpected);
 assert.deepEqual(providerRetry.counts(),{state:"revocation-verified",revocations:2,records:1});
 console.log("BFIT_PROVIDER_REVOCATION_CONTRACT_PASS; thirteen denials; verified retry; no repeated revocation after verified state; fictional adapters only");

{
 const {createPrivateCustomerHttp}=await import("./customer-partition-export-service-candidate.mjs");
 const {createEdgeConfirmationStore}=await import("./customer-edge-confirmation-store.mjs");
 const {DatabaseSync}=await import("node:sqlite");
 const db=new DatabaseSync(":memory:");
 const storage={sql:{exec:(s,...a)=>({toArray:()=>db.prepare(s).all(...a)})},
  transactionSync(fn){db.exec("BEGIN IMMEDIATE");try{const v=fn();db.exec("COMMIT");return v;}catch(e){db.exec("ROLLBACK");throw e;}}};
 const tickets=createEdgeConfirmationStore({storage,clock:()=>150});
 const cookie="d".repeat(64),ref=await sha(cookie),origin="https://bfit-app.trainwithbfit.workers.dev";
 const issue=()=>tickets.issue({...binding,sessionRef:ref},{explicit:true});
 const options={enabled:true,partitionExportEnabled:true,transactions:realTransactions,
  consumeConfirmation:tickets.consume,resolveSession:async key=>key===ref?identity:null,
  reviewNative:assert.fail,reviewTransition:assert.fail,clock:()=>150};
 const app=createPrivateCustomerHttp(options);
 const post=(confirmation,handler=app,changes={})=>handler(new Request(origin+"/bfit/api/customer-service",{
  method:"POST",headers:{origin,"sec-fetch-site":"same-origin","content-type":"application/json",cookie:"__Host-bfit-customer="+cookie},
  body:JSON.stringify({...request,confirmation,...changes})}));
 const token=await issue();assert(token);
 const prior=committed;
 assert.equal((await post(token,createPrivateCustomerHttp())).status,503);
 assert.equal((await post(token,createPrivateCustomerHttp({...options,partitionExportEnabled:false}))).status,409);
 assert.equal((await post(token,app,{claims:fixtureClaims})).status,409);
 assert.equal((await post(token,createPrivateCustomerHttp({...options,clock:()=>200}))).status,409);
 assert.equal(committed,prior);
 const pair=await Promise.all([post(token),post(token)]);
 assert.deepEqual(pair.map(x=>x.status).sort(),[200,409]);
 const download=pair.find(x=>x.status===200);
 assert.equal(download.headers.get("cache-control"),"private, no-store");
 assert.equal(download.headers.get("content-disposition"),'attachment; filename="bfit-training-export.json"');
 assert.equal(await download.text(),delivered.body);
 assert.deepEqual(await pair.find(x=>x.status===409).json(),{status:"review-required",releaseAdmission:false});
 let reads=0;
 const stale=createPrivateCustomerHttp({...options,resolveSession:async()=>++reads>4?null:identity});
 const staleTicket=await issue();
 assert.equal((await post(staleTicket,stale)).status,409);
 assert.equal((await post(staleTicket)).status,409);
 if(liveSql){
  const sql=async(kind,ordinal=null)=>{
   console.log("READ "+JSON.stringify([kind,ordinal]));
   return receive();
  };
  const transactions={...realTransactions,
   partitionExportContext:async cmd=>{
    assert.deepEqual(cmd,{account,claims:fixtureClaims});return sql("context");
   },
   partitionExportRead:async cmd=>{
    assert.deepEqual(cmd.claims,fixtureClaims);assert.equal(cmd.account,account);
    assert.deepEqual(cmd.trustedHead,trustedHead);return sql("read",cmd.ordinal);
   }};
  console.log("DIGEST "+delivered.archiveDigest);
  const live=createPrivateCustomerHttp({...options,transactions});
  const success=await post(await issue(),live);
  assert.equal(success.status,200);assert.equal(await success.text(),delivered.body);
  assert.equal(await sql("change-session-after-page"),true);
  const grant=await issue(),blocked=await post(grant,live);
  assert.equal(blocked.status,409);assert.equal(blocked.headers.has("content-disposition"),false);
  assert.deepEqual(await blocked.json(),{status:"review-required",releaseAdmission:false});
  assert.equal((await post(grant,live)).status,409);
  console.log("BFIT_EXPORT_SQL_FETCH_PASS; current PostgreSQL reads, exact bytes, session change after page zero denied without partial download");
  input.close();process.stdin.unref?.();
 }
 db.close();
 console.log("BFIT_EXPORT_HTTP_PASS; one SQLite ticket, two simultaneous Fetch requests, one exact archive; stale session and replay held");
}
{
 const {createTransactionRevocationWorker}=await import("./customer-reviewed-deletion-provider-candidate.mjs");
 let calls=0,state="database-complete";
 const worker=createTransactionRevocationWorker({enabled:true,transactions:{
  deletionWorkerRead:async({jobId:id})=>id===jobId?{...providerJob,state}:null,
  deletionWorkerRecord:async(b,review)=>{
   assert(!review(JSON.stringify({...b,epoch:0})));
   assert(review(JSON.stringify(providerBinding)));state="revocation-verified";return true;
  }},
  readDatabaseProof:async()=>({bindingDigest:providerDigest,result:databaseDeletionResult}),
  revokeProviderSessions:async()=>{calls++;return {bindingDigest:providerDigest,accepted:true};},
  verifyProviderRevocation:async()=>({bindingDigest:providerDigest,sessionsRevoked:true,credentialRefreshBlocked:true})});
 assert.deepEqual(await Promise.all([worker(jobId),worker(jobId)]),[providerExpected,providerExpected]);
 assert.deepEqual(await worker(jobId),providerExpected);
 assert.equal(calls,1);
 console.log("BFIT_WORKER_RETRY_PASS; synthetic provider, same-instance concurrency and verified retry");
}
