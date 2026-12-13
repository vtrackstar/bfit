// Private JS transaction layer for the existing edge hosting architecture.
// Driver contract: connectLane(name) returns a NEW dedicated connection with
// query(fixedSql,params)->rows and close(). No pool reuse, caller SQL or DSN.
// No customer route, secrets or provider-side activation in this module.
import {canonical,strict,sha,replay} from "./customer-edge-native-replay.mjs";
import {bindMixedInitialReceipt,reviewInitialMixedHistory,reviewMixedInitialReadback,reviewRecurringMixedReadback,reviewMixedFamilyDelivery,canonicalMixed} from "./customer-mixed-history-review.mjs";
const HOLD=()=>({status:"review-required",releaseAdmission:false});
const roles=Object.freeze({control:"bfit_customer_control_gateway",receipt:"bfit_customer_receipt_gateway",history:"bfit_customer_history_gateway",writer:"bfit_customer_native_write_gateway",deletion:"bfit_reviewed_deletion_gateway",deletionJob:"bfit_deletion_job_gateway",deletionWorker:"bfit_deletion_worker_gateway"});
const F=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const GUC=["request.jwt.claims","bfit.training_subject","bfit.training_account","bfit.enrollment_subject","bfit.deletion_job_account","bfit.deletion_job_subject","bfit.deletion_worker_job"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const need=v=>{if(!v)throw Error("private transaction held");};
const claimsOk=c=>exact(c,F)&&uid(c.sub)&&uid(c.session_id)&&c.iss==="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"&&c.aud==="authenticated"&&c.role==="authenticated"&&c.is_anonymous===false&&uint(c.iat)&&uint(c.exp)&&c.exp>c.iat&&c.exp-c.iat<=3600;
const isHold=v=>exact(v,["status","releaseAdmission"])&&v.status==="review-required"&&v.releaseAdmission===false;
function consent(v,status){
 return exact(v,["status","lifecycle","identityRevision","consentRevision","epoch","enabled","uploadAuthorized","releaseAdmission"])&&v.status===status&&["active","paused","deletion-review"].includes(v.lifecycle)&&[v.identityRevision,v.consentRevision,v.epoch].every(uint)&&v.identityRevision>=1&&v.epoch>=1&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&v.uploadAuthorized===false&&v.releaseAdmission===false;
}
function control(c){
 need(exact(c,["claims","name","args"])&&claimsOk(c.claims)&&Array.isArray(c.args));
 const a=c.args;
 if(c.name==="own-account"){
  need(a.length===0);
  return {sql:"SELECT bfit_account.customer_own_account() AS result",args:[],ok:v=>isHold(v)||exact(v,["status","accountId","releaseAdmission"])&&v.status==="own-account-verified"&&uid(v.accountId)&&v.accountId!==c.claims.sub&&v.releaseAdmission===false};
 }
 if(c.name==="enroll"){
  need(a.length===1&&a[0]===true);
  return {sql:"SELECT bfit_account.customer_enroll($1) AS result",args:a,ok:v=>isHold(v)||exact(v,["status","accountId","revision","consent","uploadAuthorized","releaseAdmission"])&&v.status==="account-ready"&&uid(v.accountId)&&uint(v.revision)&&consent(v.consent,"account-state")&&v.revision===v.consent.identityRevision&&["active","paused"].includes(v.consent.lifecycle)&&v.uploadAuthorized===false&&v.releaseAdmission===false};
 }
 need(c.name==="control"&&a.length===6&&uid(a[0]));
 if(a[1]==="inspect")need(a.slice(2,5).every(v=>v===null)&&a[5]===false);
 else need(["enable-sync","pause","resume","request-deletion"].includes(a[1])&&a.slice(2,5).every(v=>uint(v)&&v<Number.MAX_SAFE_INTEGER)&&a[2]>=1&&a[4]>=1&&a[5]===true);
 return {sql:"SELECT bfit_account.customer_consent_control($1::uuid,$2,$3,$4,$5,$6) AS result",args:a,ok:v=>isHold(v)||(a[1]==="inspect"?consent(v,"account-state"):consent(v,"control-applied")&&v.identityRevision===a[2]+1&&v.consentRevision===a[3]+1&&v.epoch===a[4]+1&&v.enabled===(a[1]==="enable-sync")&&v.lifecycle===({pause:"paused","request-deletion":"deletion-review"}[a[1]]??"active"))};
}
function receipt(c){
 need(exact(c,["claims","name","args"])&&claimsOk(c.claims)&&Array.isArray(c.args));
 const a=c.args;need(uid(a[0])&&uid(a[1]));
 const initial=c.name==="initial-receipt";
 if(initial)need(a.length===3&&digest(a[2]));
 else need(c.name==="increment-receipt"&&a.length===6&&uint(a[2])&&a[2]>=1&&a[2]<Number.MAX_SAFE_INTEGER&&a.slice(3).every(digest)&&a[3]!==a[4]);
 return {sql:initial?"SELECT bfit_account.customer_initial_native_receipt($1::uuid,$2::uuid,$3) AS result":"SELECT bfit_account.customer_native_receipt($1::uuid,$2::uuid,$3,$4,$5,$6) AS result",args:a,ok:v=>isHold(v)||exact(v,["status","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&v.revision===(initial?1:a[2]+1)&&v.digest===(initial?a[2]:a[4])&&v.releaseAdmission===false};
}
// Dedicated, opt-in revision-one mixed readers. Use the existing fixed
// role lanes; neither this module nor these methods install SQL grants.
function mixedReadIntent(c){
 need(exact(c,["claims","intent"])&&claimsOk(c.claims));
 const i=c.intent;
 need(exact(i,["operation","account","request","sourceDigest","nextDigest"])&&i.operation==="mixed-initial-receipt"&&uid(i.account)&&i.account!==c.claims.sub&&uid(i.request)&&digest(i.sourceDigest)&&digest(i.nextDigest));
 return i;
}
function mixedInitialReceipt(c){
 const i=mixedReadIntent(c);
 return {async read(one){
  const row=await one("SELECT bfit_account.customer_initial_mixed_receipt($1::uuid,$2::uuid,$3,$4) AS result",[i.account,i.request,i.sourceDigest,i.nextDigest]);
  need(exact(row,["result"]));
  return bindMixedInitialReceipt({account:i.account,intent:i,receipt:row.result});
 }};
}
function mixedInitialHistory(c){
 const i=mixedReadIntent(c);
 return {async read(one){
  const result=async(sql,args)=>{const row=await one(sql,args);need(exact(row,["result"]));return row.result;};
  return reviewMixedInitialReadback({subject:c.claims.sub,account:i.account,intent:i,
   readHead:account=>result("SELECT bfit_account.customer_mixed_history_head($1::uuid) AS result",[account]),
   readSnapshot:(account,revision,digest)=>result("SELECT bfit_account.customer_mixed_history_snapshot($1::uuid,$2,$3) AS result",[account,revision,digest])
  });
 }};
}
async function writer(c,reviewExact){
 need(exact(c,["claims","review"])&&claimsOk(c.claims));
 const p=c.review,initial=p?.operation==="initial-link";
 const common=["account","request","identityRevision","consentRevision","epoch","explicit","sourceDigest","nextRaw","nextDigest","operation"];
 need(["initial-link","increment","add-family"].includes(p?.operation)&&exact(p,initial?common:[...common,"baseRevision","baseDigest","priorRaw"]));
 need(uid(p.account)&&uid(p.request)&&p.explicit===true&&[p.identityRevision,p.consentRevision,p.epoch].every(uint)&&p.identityRevision>=1&&p.epoch>=1&&digest(p.sourceDigest)&&digest(p.nextDigest));
 const next=strict(p.nextRaw);need(canonical(next)===p.nextRaw&&await sha(p.nextRaw)===p.nextDigest);
 const a=[p.account,p.request,p.identityRevision,p.consentRevision,p.epoch];
 let sql="SELECT bfit_account.customer_link_reviewed_native($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9) AS result",rev=1;
 if(initial)a.push(p.sourceDigest,p.nextRaw,p.nextDigest,true);
 else{
  need(uint(p.baseRevision)&&p.baseRevision>=1&&p.baseRevision<1025&&digest(p.baseDigest)&&p.baseDigest!==p.nextDigest);
  const old=strict(p.priorRaw);need(canonical(old)===p.priorRaw&&await sha(p.priorRaw)===p.baseDigest);
  const x=new Map(old),y=new Map(next);
  if(p.operation==="add-family"){need(y.size===x.size+1&&[...x].every(([k,v])=>y.get(k)===v));sql="SELECT bfit_account.customer_add_reviewed_native_family($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS result";}
  else{need(x.size===y.size&&[...x.keys()].every(k=>y.has(k))&&[...x].filter(([k,v])=>y.get(k)!==v).length===1);sql="SELECT bfit_account.customer_append_reviewed_native($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS result";}
  a.push(p.baseRevision,p.baseDigest,p.priorRaw,p.nextRaw,p.sourceDigest,p.nextDigest,true);rev=p.baseRevision+1;
 }
 const evidence=JSON.stringify({subject:c.claims.sub,session:c.claims.session_id,review:p});
 need(typeof reviewExact==="function"&&await reviewExact(evidence)===true);
 return {sql,args:a,ok:v=>isHold(v)||exact(v,["status","revision","digest","releaseAdmission"])&&["committed","replay-noop"].includes(v.status)&&v.revision===rev&&v.digest===p.nextDigest&&v.releaseAdmission===false};
}
// Only the authenticated service may supply the exact, dual-reviewed bytes.
async function mixedLink(command,reviewExact){
 need(exact(command,["claims","review"])&&claimsOk(command.claims)&&typeof reviewExact==="function");
 const {claims,review:r}=command;
 need(exact(r,["operation","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicitTraining","explicitNutrition","reviewedRows"]));
 need(r.operation==="mixed-initial-link"&&uid(r.account)&&r.account!==claims.sub&&uid(r.request)&&
  r.explicitTraining===true&&r.explicitNutrition===true&&[r.identityRevision,r.consentRevision,r.epoch,r.sourceRevision].every(uint)&&
  Math.min(r.identityRevision,r.epoch,r.sourceRevision)>=1&&digest(r.sourceDigest)&&digest(r.nextDigest)&&
  typeof r.reviewedRows==="string"&&new TextEncoder().encode(r.reviewedRows).length<=2400000&&await sha(r.reviewedRows)===r.nextDigest);
 const evidence=JSON.stringify(command);
 need(reviewExact(evidence)===true);
 return {async read(one){
  need(reviewExact(evidence)===true);
  const {result}=await one("SELECT bfit_account.customer_link_reviewed_mixed_initial($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10) AS result",
   [r.account,r.request,r.identityRevision,r.consentRevision,r.epoch,r.sourceDigest,r.reviewedRows,r.nextDigest,true,true]);
  need(exact(result,["status","revision","digest","releaseAdmission"])&&result.status==="committed"&&result.revision===1&&result.digest===r.nextDigest&&result.releaseAdmission===false&&reviewExact(evidence)===true);
  return result;
 }};
}
function recurringIntent(c){
 const i=c.intent;
 need(claimsOk(c.claims)&&exact(i,["operation","account","request","baseRevision","baseDigest","sourceDigest","nextDigest"])&&
  ["mixed-diary-receipt","mixed-family-receipt","mixed-workout-receipt"].includes(i.operation)&&uid(i.account)&&i.account!==c.claims.sub&&uid(i.request)&&uint(i.baseRevision)&&
  i.baseRevision>=1&&i.baseRevision<=1024&&digest(i.baseDigest)&&digest(i.sourceDigest)&&digest(i.nextDigest)&&i.baseDigest!==i.nextDigest);
 return i;
}
function recurringReceipt(c){
 const i=recurringIntent(c);
 return {sql:i.operation==="mixed-workout-receipt"?"SELECT bfit_account.customer_mixed_workout_receipt($1::uuid,$2::uuid,$3,$4,$5,$6) AS result":i.operation==="mixed-family-receipt"?"SELECT bfit_account.customer_mixed_family_receipt($1::uuid,$2::uuid,$3,$4,$5,$6) AS result":"SELECT bfit_account.customer_mixed_diary_receipt($1::uuid,$2::uuid,$3,$4,$5,$6) AS result",
  args:[i.account,i.request,i.baseRevision,i.baseDigest,i.nextDigest,i.sourceDigest],
  ok:v=>exact(v,["status","revision","digest","releaseAdmission"])&&v.status==="receipt-verified"&&
   v.revision===i.baseRevision+1&&v.digest===i.nextDigest&&v.releaseAdmission===false};
}
function recurringHistory(c){
 const i=recurringIntent(c);
 return {async read(one){
  const result=async(sql,args)=>(await one(sql,args)).result;
  return reviewRecurringMixedReadback({subject:c.claims.sub,account:i.account,initial:c.initial,
   expectedHead:{revision:i.baseRevision+1,generation:0,digest:i.nextDigest},
   readHead:a=>result("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[a]),
   readSnapshot:(a,r,d)=>result("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])});
 }};
}
// Read one account diary delta from the independently replayed chain. Do not
// return an archive or make arbitrary account rows available for device apply.
function nextFamilyEntry(c){
 const {claims,account,initial,key}=c;
 need(exact(c,["claims","account","initial","key"])&&claimsOk(claims)&&uid(account)&&account!==claims.sub);
 canonical([[key,"{}"]]);
 return {async read(one){
  const head=async()=>(await one("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[account])).result;
  const h=await head();
  need(h.status==="head-verified"&&h.generation===0&&h.releaseAdmission===false&&uint(h.revision)&&h.revision>=2&&h.revision<=1025&&digest(h.digest));
  return reviewMixedFamilyDelivery({subject:claims.sub,account,initial,key,
   expectedHead:{revision:h.revision,generation:0,digest:h.digest},readHead:head,
   readSnapshot:async(a,r,d)=>(await one("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])).result});
 }};
}
function nextDeviceEntry(c,workoutKey=null){
 const {claims,account,initial,beforeDigest}=c;
 need(claimsOk(claims)&&uid(account)&&account!==claims.sub&&digest(beforeDigest));
 return {async read(one){
  const head=async()=>(await one("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[account])).result;
  const h=await head();
  need(h.status==="head-verified"&&h.generation===0&&h.releaseAdmission===false&&uint(h.revision)&&h.revision>=2&&h.revision<=1025&&digest(h.digest));
  let packet;
  const proof=await reviewRecurringMixedReadback({subject:claims.sub,account,initial,
   expectedHead:{revision:h.revision,generation:0,digest:h.digest},readHead:head,
   readSnapshot:async(a,r,d)=>{
    packet=(await one("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])).result;
    return packet;
   }});
  need(proof.status==="mixed-recurring-readback-verified"&&proof.account===account&&proof.subject===claims.sub);
  const key=workoutKey??"bfit-nutrition-v1:"+claims.sub;
  let previous=new Map(packet.anchors.find(a=>a.revision===1).body.rows).get(key);
  if(!workoutKey&&c.keepBoth===true){
   need(packet.events.length===2&&packet.events.every(e=>e.body.domain==="customer-mixed-diary-addition-v1"&&e.body.key===key));
   return {revision:h.revision,digest:h.digest,chain:[previous,...packet.events.map(e=>e.body.newRaw)]};
  }
  for(const {body} of packet.events){
   if(workoutKey){
    if(body.key!==key)continue;
    if(body.domain==="customer-mixed-family-addition-v1"){previous=body.newRaw;continue;}
    need(body.domain==="customer-mixed-workout-edit-v1"&&typeof previous==="string");
   }else if(body.domain!=="customer-mixed-diary-addition-v1")continue;
   need(body.key===key&&await sha(previous)===body.oldBlobDigest);
   if(beforeDigest===body.oldBlobDigest)return {revision:h.revision,digest:h.digest,prior:previous,next:body.newRaw,afterDigest:body.newBlobDigest};
   previous=body.newRaw;
  }
  return HOLD();
 }};
}
async function recurringAppend(c,verify){
 const i=recurringIntent(c),r=c.review,bound=JSON.stringify(c);
 need(r.operation===(i.operation==="mixed-workout-receipt"?"mixed-workout-edit":i.operation==="mixed-family-receipt"?"mixed-family-add":"mixed-diary-add")&&
  ["request","account","sourceDigest","baseRevision","baseDigest","nextDigest"].every(k=>i[k]===r[k]));
 need(typeof verify==="function"&&verify(bound)===true&&r.explicitTraining===true&&r.explicitNutrition===true&&
  [r.identityRevision,r.consentRevision,r.epoch].every(uint)&&
  canonicalMixed(JSON.parse(r.priorRaw),c.claims.sub)===r.priorRaw&&canonicalMixed(JSON.parse(r.nextRaw),c.claims.sub)===r.nextRaw&&
  await sha(r.priorRaw)===i.baseDigest&&await sha(r.nextRaw)===i.nextDigest);
 return {async read(one){
  need(verify(bound)===true);
  const {result}=await one(i.operation==="mixed-workout-receipt"?
   "SELECT bfit_account.customer_edit_reviewed_mixed_workout($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) AS result":
   i.operation==="mixed-family-receipt"?
   "SELECT bfit_account.customer_add_reviewed_mixed_family($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) AS result":
   "SELECT bfit_account.customer_append_reviewed_mixed_diary($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) AS result",
   [i.account,i.request,r.identityRevision,r.consentRevision,r.epoch,i.baseRevision,i.baseDigest,r.priorRaw,r.nextRaw,i.sourceDigest,i.nextDigest,true,true]);
  need(verify(bound)===true&&exact(result,["status","revision","digest","releaseAdmission"])&&result.status==="committed"&&
   result.revision===i.baseRevision+1&&result.digest===i.nextDigest&&result.releaseAdmission===false);
  return result;
 }};
}
function history(c){
 need(exact(c,["claims","account"])&&claimsOk(c.claims)&&uid(c.account));
 return {async read(one){
  const head=(await one("SELECT bfit_account.customer_history_head($1::uuid) AS result",[c.account])).result;
  need(exact(head,["status","revision","generation","digest","releaseAdmission"])&&head.status==="head-verified"&&head.generation===0&&head.releaseAdmission===false&&uint(head.revision)&&head.revision>=1&&head.revision<=1025&&digest(head.digest));
  const packet=(await one("SELECT bfit_account.customer_history_snapshot($1::uuid,$2,$3) AS result",[c.account,head.revision,head.digest])).result;
  need(exact(packet,["status","head","anchors","events","initialReceipt","releaseAdmission"])&&packet.status==="snapshot-ready"&&packet.releaseAdmission===false&&new TextEncoder().encode(JSON.stringify(packet)).length<=10485760);
  const raw=await replay(packet.head,packet.anchors,packet.events,packet.initialReceipt,head.revision,head.digest);
  const again=(await one("SELECT bfit_account.customer_history_head($1::uuid) AS result",[c.account])).result;
  need(exact(again,Object.keys(head))&&Object.keys(head).every(k=>head[k]===again[k]));
  return {status:"history-integrity-verified",revision:head.revision,digest:head.digest,rows:strict(raw),semanticVerified:false,restoreAuthorized:false,releaseAdmission:false};
 }};
}
// Fixed SQL, existing restricted history lane. Candidate grants remain separate.
function partitionExportContext(c){
 need(exact(c,["claims","account"])&&claimsOk(c.claims)&&uid(c.account));
 return {sql:"SELECT bfit_account.customer_partition_export_context($1::uuid) AS result",args:[c.account],ok:v=>{
  if(isHold(v))return true;
  if(!exact(v,["status","context","trustedHead","releaseAdmission"])||v.status!=="partition-export-context-ready"||v.releaseAdmission!==false)return false;
  const x=v.context,h=v.trustedHead;
  return exact(x,["subject","account","session","identityRevision","epoch","lifecycle"])&&x.subject===c.claims.sub&&x.account===c.account&&x.session===c.claims.session_id&&uint(x.identityRevision)&&x.identityRevision>=1&&uint(x.epoch)&&x.epoch>=1&&["active","paused"].includes(x.lifecycle)&&exact(h,["revision","generation","digest","manifestDigest"])&&h.generation===1&&uint(h.revision)&&h.revision>=2&&h.revision<=5001&&digest(h.digest)&&digest(h.manifestDigest);
 }};
}
function partitionExportRead(c){
 need(exact(c,["claims","account","trustedHead","ordinal"])&&claimsOk(c.claims)&&uid(c.account));
 const h=c.trustedHead,o=c.ordinal;
 need(exact(h,["revision","generation","digest","manifestDigest"])&&h.generation===1&&uint(h.revision)&&h.revision>=2&&h.revision<=5001&&digest(h.digest)&&digest(h.manifestDigest)&&Number.isInteger(o)&&o>=-1&&o<=4095);
 return {sql:"SELECT bfit_account.customer_partition_current_read($1::uuid,$2,$3,$4,$5) AS result",args:[c.account,h.revision,h.digest,h.manifestDigest,o],ok:v=>{
  if(isHold(v))return true;
  if(o===-1)return exact(v,["status","revision","generation","rootRaw","manifestRaw","releaseAdmission"])&&v.status==="partition-current-root-ready"&&v.revision===h.revision&&v.generation===1&&typeof v.rootRaw==="string"&&new TextEncoder().encode(v.rootRaw).length<=300000&&typeof v.manifestRaw==="string"&&new TextEncoder().encode(v.manifestRaw).length<=2000000&&v.releaseAdmission===false;
  return exact(v,["status","ordinal","digest","raw","releaseAdmission"])&&v.status==="partition-page-ready"&&v.ordinal===o&&digest(v.digest)&&typeof v.raw==="string"&&new TextEncoder().encode(v.raw).length<=262144&&v.releaseAdmission===false;
 }};
}
// Separately admitted deletion lane; never expose to ordinary control or writers.
async function reviewedDeletion(c,reviewExact){
 need(exact(c,["claims","account","identityRevision","consentRevision","epoch","reviewed"])&&claimsOk(c.claims)&&uid(c.account)&&c.account!==c.claims.sub&&c.reviewed===true);
 need([c.identityRevision,c.consentRevision,c.epoch].every(uint)&&c.identityRevision>=1&&c.epoch>=1);
 const evidence=JSON.stringify({operation:"complete-reviewed-deletion",subject:c.claims.sub,session:c.claims.session_id,account:c.account,identityRevision:c.identityRevision,consentRevision:c.consentRevision,epoch:c.epoch});
 need(typeof reviewExact==="function"&&await reviewExact(evidence)===true);
 return {sql:"SELECT bfit_account.customer_complete_reviewed_deletion($1::uuid,$2::uuid,$3,$4,$5,$6) AS result",args:[c.account,c.claims.sub,c.identityRevision,c.consentRevision,c.epoch,true],ok:v=>isHold(v)||exact(v,["status","trainingDataPurged","credentialsRetired","identityRetained","providerRevoked","providerErasureComplete","releaseAdmission"])&&v.status==="reviewed-database-deletion-complete"&&v.trainingDataPurged===true&&v.credentialsRetired===true&&v.identityRetained===true&&v.providerRevoked===false&&v.providerErasureComplete===false&&v.releaseAdmission===false};
}
// Durable deletion admission is separate from the older non-durable operation.
async function reviewedDeletionJob(c,reviewExact){
 need(exact(c,["claims","jobId","account","identityRevision","consentRevision","epoch","reviewDigest","reviewed"])&&claimsOk(c.claims)&&uid(c.jobId)&&uid(c.account)&&c.account!==c.claims.sub&&c.reviewed===true&&digest(c.reviewDigest));
 need([c.identityRevision,c.consentRevision,c.epoch].every(uint)&&c.identityRevision>=1&&c.epoch>=1);
 const evidence=JSON.stringify({operation:"complete-reviewed-deletion-job",jobId:c.jobId,subject:c.claims.sub,session:c.claims.session_id,account:c.account,identityRevision:c.identityRevision,consentRevision:c.consentRevision,epoch:c.epoch,reviewDigest:c.reviewDigest});
 need(typeof reviewExact==="function"&&await reviewExact(evidence)===true);
 return {sql:"SELECT bfit_account.customer_complete_reviewed_deletion_job($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8) AS result",args:[c.jobId,c.account,c.claims.sub,c.identityRevision,c.consentRevision,c.epoch,c.reviewDigest,true],ok:v=>isHold(v)||exact(v,["status","jobId","databaseComplete","providerErasureComplete","releaseAdmission"])&&v.status==="reviewed-deletion-job-committed"&&v.jobId===c.jobId&&v.databaseComplete===true&&v.providerErasureComplete===false&&v.releaseAdmission===false};
}
// Worker commands are private and deliberately do not install customer JWTs.
function deletionWorkerRead(c){
 need(exact(c,["jobId"])&&uid(c.jobId));
 return {sql:"SELECT bfit_account.customer_read_reviewed_deletion_job($1::uuid) AS result",args:[c.jobId],ok:v=>v===null||exact(v,["jobId","account","subject","identityRevision","consentRevision","epoch","reviewDigest","state"])&&v.jobId===c.jobId&&uid(v.account)&&uid(v.subject)&&v.account!==v.subject&&[v.identityRevision,v.consentRevision,v.epoch].every(uint)&&v.identityRevision>=1&&v.epoch>=1&&digest(v.reviewDigest)&&["database-complete","revocation-verified"].includes(v.state)};
}
async function deletionWorkerRecord(c,verifyExact){
 need(exact(c,["jobId","account","subject","identityRevision","consentRevision","epoch","reviewDigest"])&&uid(c.jobId)&&uid(c.account)&&uid(c.subject)&&c.account!==c.subject&&[c.identityRevision,c.consentRevision,c.epoch].every(uint)&&c.identityRevision>=1&&c.epoch>=1&&digest(c.reviewDigest));
 const binding={jobId:c.jobId,account:c.account,subject:c.subject,identityRevision:c.identityRevision,consentRevision:c.consentRevision,epoch:c.epoch,reviewDigest:c.reviewDigest};
 need(typeof verifyExact==="function"&&await verifyExact(JSON.stringify(binding))===true);
 return {sql:"SELECT bfit_account.customer_record_verified_revocation($1::uuid,$2::uuid,$3::uuid,$4,$5,$6,$7,$8) AS result",args:[c.jobId,c.account,c.subject,c.identityRevision,c.consentRevision,c.epoch,c.reviewDigest,true],ok:v=>typeof v==="boolean"};
}
export function createCustomerEdgeTransactions({enabled=false,connectLane,trialApprovalDigest,journal=false,journalExport=false,replayExportWorkspace,workoutPull=false,diaryPull=false,familyPull=false,workoutRead=false,workoutWrite=false,familyRead=false,familyWrite=false,diaryRead=false,diaryWrite=false,partitionExportEnabled=false,mixedInitialReadEnabled=false,mixedLinkEnabled=false,reviewedDeletionEnabled=false,deletionJobEnabled=false,deletionWorkerEnabled=false}={}){
 if(enabled!==true)return Object.freeze({mixedReviewBase:async()=>HOLD(),mixedOrigin:async()=>HOLD(),mixedJournalExportRead:async()=>HOLD(),nextFamilyEntry:async()=>HOLD(),control:async()=>HOLD(),receipt:async()=>HOLD(),history:async()=>HOLD(),mixedInitialReceipt:async()=>HOLD(),mixedInitialHistory:async()=>HOLD(),mixedLink:async()=>HOLD(),writer:async()=>HOLD(),partitionExportContext:async()=>HOLD(),partitionExportRead:async()=>HOLD(),reviewedDeletion:async()=>HOLD(),reviewedDeletionJob:async()=>HOLD(),deletionWorkerRead:async()=>HOLD(),deletionWorkerRecord:async()=>HOLD()});
 need(typeof connectLane==="function");
 need(trialApprovalDigest===undefined||digest(trialApprovalDigest));
 const settings=trialApprovalDigest===undefined?GUC:[...GUC,"bfit.restricted_trial_approval"];
 async function run(name,command,prepare){
  let db,begun=false,committed=false;
  try{
   command=structuredClone(command);const spec=await prepare(command),role=roles[name];
   db=await connectLane(name);need(typeof db?.query==="function"&&typeof db?.close==="function");
   const query=(q,a=[])=>db.query(q,a);
   const one=async(q,a=[])=>{const rows=await query(q,a);need(Array.isArray(rows)&&rows.length===1);return rows[0];};
   const scope=()=>one("SELECT current_user=session_user AS original, current_user::text AS role");
   const clean=async()=>{
    if(db.postgresSettingsBatch===true){
     // Compile only the fixed internal setting names into one read. Check all
     // seven before role change, after role change, and after RESET ROLE.
     const fields=settings.map((key,i)=>"pg_catalog.current_setting('"+key+"',true) AS g"+i);
     const observed=await one("SELECT "+fields.join(","));
     need(settings.every((_,i)=>observed["g"+i]===null||observed["g"+i]===""));
     return;
    }
    for(const k of settings)need(!(await one("SELECT current_setting($1,true) AS v",[k])).v);
   };
   await query("BEGIN");begun=true;
   await query("SET LOCAL statement_timeout = '5s'");
   await query("SET LOCAL lock_timeout = '2s'");
   need((await one("SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls OR rolinherit) AS restricted FROM pg_roles WHERE rolname=session_user")).restricted===true);
   const memberships=await query("SELECT rolname::text AS role FROM pg_roles WHERE rolname<>session_user AND pg_has_role(session_user,oid,'MEMBER') ORDER BY rolname");
   need(memberships.length===1&&memberships[0].role===role);
   need((await one("SELECT pg_has_role(session_user,$1,'USAGE') AS inherited",[role])).inherited===false);
   const before=await scope();need(before.original===true&&before.role!==role);await clean();
   // Role text is selected exclusively from immutable built-in lane constants.
   await query("SET LOCAL ROLE "+role);
   const during=await scope();need(during.original===false&&during.role===role);
   if(name!=="deletionWorker")await query("SELECT set_config('request.jwt.claims',$1,true)",[JSON.stringify(command.claims)]);
   if(trialApprovalDigest!==undefined)await query("SELECT set_config('bfit.restricted_trial_approval',$1,true)",[trialApprovalDigest]);
   let result;
   if(spec.read)result=await spec.read(one);
   else{const row=await one(spec.sql,spec.args);need(exact(row,["result"])&&spec.ok(row.result));result=row.result;}
   await query("SELECT set_config('request.jwt.claims','',true)");
   if(trialApprovalDigest!==undefined)await query("SELECT set_config('bfit.restricted_trial_approval','',true)");
   await clean();
   await query("RESET ROLE");const after=await scope();need(after.original===true&&after.role===before.role);await clean();
   await query("COMMIT");committed=true;
   return result;
  }catch{return HOLD();}
  finally{
   if(db){if(begun&&!committed)try{await db.query("ROLLBACK",[]);}catch{}try{await db.close();}catch{}}
  }
 }
 const readable=c=>c?.intent?.operation==="mixed-workout-receipt"?workoutRead===true:c?.intent?.operation==="mixed-family-receipt"?familyRead===true:diaryRead===true;
 return Object.freeze({
  mixedReviewBase:c=>mixedInitialReadEnabled===true?run("history",c,input=>({async read(one){
   need(exact(input,["claims","account"])&&claimsOk(input.claims)&&uid(input.account)&&input.account!==input.claims.sub);
   const {claims,account}=input;
   const observe=async()=>structuredClone((await one("SELECT bfit_account.customer_mixed_review_base($1::uuid) AS result",[account])).result);
   const first=await observe(),state=first?.state;
   need(exact(state,["subject","account","identityRevision","consentRevision","epoch"])&&state.subject===claims.sub&&state.account===account&&[state.identityRevision,state.consentRevision,state.epoch].every(uint)&&state.identityRevision>=1&&state.epoch>=1&&first.releaseAdmission===false);
   let base;
   if(first.status==="mixed-review-empty"){
    need(exact(first,["status","state","releaseAdmission"]));
    base={subject:claims.sub,account,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]};
   }else{
    need(exact(first,["status","state","head","releaseAdmission"])&&first.status==="mixed-review-head");
    const head=first.head;
    need(exact(head,["revision","generation","digest"])&&uint(head.revision)&&head.revision>=1&&head.revision<=1025&&head.generation===0&&digest(head.digest));
    const initial=(await one("SELECT bfit_account.customer_mixed_origin($1::uuid) AS result",[account])).result;
    need(exact(initial,["operation","account","request","sourceDigest","nextDigest"])&&initial.operation==="mixed-initial-receipt"&&initial.account===account&&uid(initial.request)&&digest(initial.sourceDigest)&&digest(initial.nextDigest));
    let rows;
    if(head.revision===1){
     const packet=(await one("SELECT bfit_account.customer_mixed_history_snapshot($1::uuid,$2,$3) AS result",[account,1,head.digest])).result;
     const proof=await reviewInitialMixedHistory({subject:claims.sub,packet,trustedDigest:initial.nextDigest,trustedSourceDigest:initial.sourceDigest,trustedRequest:initial.request});
     need(proof.status==="mixed-initial-history-integrity-verified"&&proof.digest===head.digest);
     rows=structuredClone(packet.anchors[0].body.rows);
    }else{
     const proof=await reviewRecurringMixedReadback({subject:claims.sub,account,initial,expectedHead:head,
      readHead:async()=>(await one("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[account])).result,
      readSnapshot:async(a,r,d)=>(await one("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])).result,
      onVerifiedRows:value=>{rows=structuredClone(value);}});
     need(proof.status==="mixed-recurring-readback-verified");
    }
    need(Array.isArray(rows)&&await sha(canonicalMixed(rows,claims.sub))===head.digest);
    base={subject:claims.sub,account,verified:true,fresh:true,history:"verified-mixed",revision:head.revision,digest:head.digest,rows};
   }
   need(JSON.stringify(await observe())===JSON.stringify(first));
   return {status:"mixed-review-base-verified",state,base,releaseAdmission:false};
  }})):Promise.resolve(HOLD()),
  mixedOrigin:c=>mixedInitialReadEnabled===true?run("history",c,v=>{
   need(exact(v,["claims","account"])&&claimsOk(v.claims)&&uid(v.account)&&v.account!==v.claims.sub);
   return {sql:"SELECT bfit_account.customer_mixed_origin($1::uuid) AS result",args:[v.account],ok:r=>isHold(r)||exact(r,["operation","account","request","sourceDigest","nextDigest"])&&r.operation==="mixed-initial-receipt"&&r.account===v.account&&uid(r.request)&&digest(r.sourceDigest)&&digest(r.nextDigest)};
  }):Promise.resolve(HOLD()),
  // Internal export review only. No runtime/HTTP admission, new SQL grant,
  // delivery authority, restore permission or complete personal-data claim.
  mixedJournalExportRead:c=>journalExport===true&&journal===true&&typeof replayExportWorkspace==="function"?run("history",c,input=>({async read(one){
   need(exact(input,["claims","account","initial","explicitTraining","explicitNutrition"])&&input.explicitTraining===true&&input.explicitNutrition===true);
   const {claims,account,initial}=input;
   need(claimsOk(claims)&&uid(account)&&account!==claims.sub);
   const readState=async()=>structuredClone((await one("SELECT bfit_account.customer_journal_export_read($1::uuid,$2,$3) AS result",[account,true,true])).result);
   const state=await readState();
   need(exact(state,["account","subject","identityRevision","consentRevision","epoch","revision","digest","commands"])&&state.subject===claims.sub&&state.account===account&&uint(state.revision)&&state.revision>=2&&digest(state.digest)&&
    [state.identityRevision,state.consentRevision,state.epoch].every(uint)&&state.identityRevision>=1&&state.epoch>=1&&Array.isArray(state.commands)&&state.commands.length<=1000);
   let rows;
   const proof=await reviewRecurringMixedReadback({subject:claims.sub,account,initial,
    expectedHead:{revision:state.revision,generation:0,digest:state.digest},
    readHead:async()=>(await one("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[account])).result,
    readSnapshot:async(a,r,d)=>(await one("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])).result,
    onVerifiedRows:value=>{rows=structuredClone(value);}});
   need(proof.status==="mixed-recurring-readback-verified"&&proof.subject===claims.sub&&proof.account===account&&Array.isArray(rows)&&await sha(canonicalMixed(rows,claims.sub))===state.digest);
   const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
   const history=state.commands.map(value=>strict(value));
   const view=replayExportWorkspace({scope,history:structuredClone(history)});
   need(view?.status==="fixture-workspace-report"&&view.version===history.length&&view.trainingAuthorized===false);
   const archive={schema:"bfit-current-mixed-journal-export-v1",mixedRevision:state.revision,mixedDigest:state.digest,
    rows,journal:{scope,version:history.length,journalDigest:await sha(JSON.stringify([scope,history])),commands:history}};
   const body=JSON.stringify(archive);
   need(new TextEncoder().encode(body).length<=7000000);
   const archiveDigest=await sha(body);
   // All reads use the existing restricted history transaction and advisory
   // lock. Reject a changed lifecycle/head/journal before returning bytes.
   need(JSON.stringify(await readState())===JSON.stringify(state));
   return {status:"mixed-journal-export-reviewed",archive,archiveDigest,fence:{identityRevision:state.identityRevision,consentRevision:state.consentRevision,epoch:state.epoch},historyComplete:false,completeAccountExport:false,deliveryAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
  }})):Promise.resolve(HOLD()),
  journalRead:c=>journal===true?run("history",c,({claims,account,initial})=>({async read(one){
   need(claimsOk(claims)&&uid(account));
   const state=(await one("SELECT bfit_account.customer_journal_read($1::uuid) AS result",[account])).result;
   need(state.subject===claims.sub&&state.account===account&&uint(state.revision)&&state.revision>=2&&digest(state.digest));
   const proof=await reviewRecurringMixedReadback({subject:claims.sub,account,initial,
    expectedHead:{revision:state.revision,generation:0,digest:state.digest},
    readHead:async()=>(await one("SELECT bfit_account.customer_mixed_recurring_history_head($1::uuid) AS result",[account])).result,
    readSnapshot:async(a,r,d)=>(await one("SELECT bfit_account.customer_mixed_recurring_history_snapshot($1::uuid,$2,$3) AS result",[a,r,d])).result});
   need(proof.status==="mixed-recurring-readback-verified"&&proof.account===account&&proof.subject===claims.sub);
   return state;
  }})):Promise.resolve(HOLD()),
  journalAppend:c=>journal===true?run("writer",c,({claims,account,state,batch,explicitTraining})=>{
   need(claimsOk(claims)&&uid(account)&&state.account===account&&state.subject===claims.sub&&explicitTraining===true);
   return {sql:"SELECT bfit_account.customer_journal_append($1::uuid,$2::jsonb,$3::jsonb,$4) AS result",
    args:[account,JSON.stringify(state),JSON.stringify(batch),true],
    ok:r=>r?.status==="journal-committed"&&r.version===state.commands.length+batch.length&&r.releaseAdmission===false};
  }):Promise.resolve(HOLD()),
  // Internal only. No customer service or HTTP admission is enabled here.
  nextFamilyEntry:c=>familyPull===true?run("history",c,nextFamilyEntry):Promise.resolve(HOLD()),
  nextWorkoutEntry:c=>workoutPull===true&&["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(c.key)?run("history",c,v=>nextDeviceEntry(v,c.key)):Promise.resolve(HOLD()),
  nextDiaryEntry:c=>diaryPull===true?run("history",c,nextDeviceEntry):Promise.resolve(HOLD()),
  recurringReceipt:c=>readable(c)?run("receipt",c,recurringReceipt):Promise.resolve(HOLD()),
  recurringHistory:c=>readable(c)?run("history",c,recurringHistory):Promise.resolve(HOLD()),
  recurringAppend:(c,v)=>readable(c)&&(c.intent.operation==="mixed-workout-receipt"?workoutWrite:c.intent.operation==="mixed-family-receipt"?familyWrite:diaryWrite)===true?run("writer",c,x=>recurringAppend(x,v)):Promise.resolve(HOLD()),
  control:c=>run("control",c,control),receipt:c=>run("receipt",c,receipt),history:c=>run("history",c,history),mixedInitialReceipt:c=>mixedInitialReadEnabled===true?run("receipt",c,mixedInitialReceipt):Promise.resolve(HOLD()),mixedInitialHistory:c=>mixedInitialReadEnabled===true?run("history",c,mixedInitialHistory):Promise.resolve(HOLD()),mixedLink:(c,verify)=>mixedLinkEnabled===true?run("writer",c,v=>mixedLink(v,verify)):Promise.resolve(HOLD()),writer:(c,reviewExact)=>run("writer",c,v=>writer(v,reviewExact)),partitionExportContext:c=>partitionExportEnabled===true?run("history",c,partitionExportContext):Promise.resolve(HOLD()),partitionExportRead:c=>partitionExportEnabled===true?run("history",c,partitionExportRead):Promise.resolve(HOLD()),reviewedDeletion:(c,reviewExact)=>reviewedDeletionEnabled===true?run("deletion",c,v=>reviewedDeletion(v,reviewExact)):Promise.resolve(HOLD()),reviewedDeletionJob:(c,reviewExact)=>deletionJobEnabled===true?run("deletionJob",c,v=>reviewedDeletionJob(v,reviewExact)):Promise.resolve(HOLD()),deletionWorkerRead:c=>deletionWorkerEnabled===true?run("deletionWorker",c,deletionWorkerRead):Promise.resolve(HOLD()),deletionWorkerRecord:(c,verifyExact)=>deletionWorkerEnabled===true?run("deletionWorker",c,v=>deletionWorkerRecord(v,verifyExact)):Promise.resolve(HOLD())});
}
