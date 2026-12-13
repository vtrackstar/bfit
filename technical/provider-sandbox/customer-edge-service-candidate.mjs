// Private composition. No route, enrollment credential issuance, storage
// provisioning or deployment. Only the trusted runtime supplies dependencies.
import {strict,sha,digest,canonical} from "./customer-edge-native-replay.mjs";
import {CONSENT,prepareInitialLink,prepareIncrement} from "./customer-edge-review-binder.mjs";
const HOLD=()=>({status:"review-required",releaseAdmission:false});
const enc=new TextEncoder(),raw=JSON.stringify;
const F=["sub","session_id","iss","aud","role","is_anonymous","iat","exp"];
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const need=v=>{if(!v)throw Error("customer service held");};
const controls=["enable-sync","pause","resume","request-deletion"];
export function createCustomerEdgeService({enabled=false,combinedExport=false,issueTrainingConfirmation,replayWorkspace,replayWorkoutPull,replayDiaryPull,familyPull=false,reviewMixedLink,reviewMixedDiary,reviewMixedFamily,reviewMixedWorkout,workoutRead=false,diaryRead=false,familyRead=false,readMixedOrigin,allowHeadRead=false,allowMixedInitialRead=false,createPartitionExport,resolveSession,consumeConfirmation,transactions,reviewNative,reviewTransition,clock=()=>Date.now()/1000}={}){
 if(enabled!==true)return async()=>HOLD();
 need([resolveSession,consumeConfirmation,transactions?.control,transactions?.receipt,transactions?.history,transactions?.writer,reviewNative,reviewTransition,clock].every(f=>typeof f==="function"));
 async function resolve(ref){
  const s=structuredClone(await resolveSession(ref)),t=clock(),c=s?.claims;
  need(exact(s,["account","claims"])&&exact(c,F)&&uid(c.sub)&&uid(c.session_id)&&c.iss==="https://plymigufepnnlzgybpuh.supabase.co/auth/v1"&&c.aud==="authenticated"&&c.role==="authenticated"&&c.is_anonymous===false&&uint(c.iat)&&uint(c.exp)&&Number.isFinite(t)&&c.iat<=t&&t<c.exp&&t-c.iat<=300&&c.exp-c.iat<=3600&&(s.account===null||uid(s.account)&&s.account!==c.sub));
  return {account:s.account,claims:Object.fromEntries(F.map(k=>[k,c[k]]))};
 }
 return async (ref,body)=>{
  try{
   need(digest(ref)&&typeof body==="string"&&enc.encode(body).length<=8500000);
   const envelope=strict(body),issuing=envelope?.operation==="confirm-training";
   if(issuing)need(typeof issueTrainingConfirmation==="function"&&exact(envelope,["operation","payload"])&&["initial-link","increment","mixed-initial-link","mixed-diary-add","mixed-family-add","mixed-workout-edit","mixed-diary-pull","mixed-workout-pull","mixed-family-pull","journal-append","mixed-journal-export"].includes(envelope.payload?.operation));
   const r=issuing?envelope.payload:envelope;need(r&&typeof r==="object"&&!Array.isArray(r));
   const op=r.operation,state=await resolve(ref),c=state.claims,account=state.account;
   async function same(){need(raw(await resolve(ref))===raw(state));}
   async function confirm(){
    need(digest(r.confirmation));
    const payload=Object.fromEntries(Object.entries(r).filter(([k])=>k!=="confirmation"));
    need(await consumeConfirmation(r.confirmation,{sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,requestDigest:await sha(raw(payload))})===true);
    await same();
   }
   if(op==="enroll"){
    need(account===null&&exact(r,["operation","explicit","confirmation"])&&r.explicit===true);
    await confirm();await same();return await transactions.control({claims:c,name:"enroll",args:[true]});
   }
   need(account!==null&&r.account===account);
   if(op==="mixed-journal-export"||op==="mixed-journal-export-preview"){
    const preview=op==="mixed-journal-export-preview";
    need(combinedExport===true&&allowMixedInitialRead===true&&typeof readMixedOrigin==="function"&&typeof transactions.mixedJournalExportRead==="function");
    const keys=["operation","account","explicitTraining","explicitNutrition"],meta=["archiveDigest","identityRevision","consentRevision","epoch"];
    need(!preview||!issuing);
    need(exact(r,issuing||preview?keys:[...keys,...meta,"confirmation"])&&r.explicitTraining===true&&r.explicitNutrition===true);
    const fence=async()=>{
     const v=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
     need(v.status==="account-state"&&["active","paused"].includes(v.lifecycle)&&typeof v.enabled==="boolean"&&(!v.enabled||v.lifecycle==="active")&&[v.identityRevision,v.consentRevision,v.epoch].every(uint));
     return {identityRevision:v.identityRevision,consentRevision:v.consentRevision,epoch:v.epoch,lifecycle:v.lifecycle,enabled:v.enabled};
    };
    const before=await fence();
    const {lifecycle,enabled,...revisions}=before;
    if(!issuing&&!preview){need(digest(r.archiveDigest)&&Object.entries(revisions).every(([k,v])=>r[k]===v));await confirm();}
    const initial=await readMixedOrigin({subject:c.sub,session:c.session_id,account,claims:c});
    const reviewed=await transactions.mixedJournalExportRead({claims:c,account,initial,explicitTraining:true,explicitNutrition:true});
    need(reviewed.status==="mixed-journal-export-reviewed"&&reviewed.deliveryAuthorized===false&&reviewed.restoreAuthorized===false&&reviewed.completeAccountExport===false&&reviewed.historyComplete===false&&reviewed.releaseAdmission===false);
    need(raw(reviewed.fence)===raw(revisions));
    const body=raw(reviewed.archive),archiveDigest=await sha(body);
    need(digest(reviewed.archiveDigest)&&archiveDigest===reviewed.archiveDigest&&enc.encode(body).length<=7000000);
    await same();need(raw(await fence())===raw(before));await same();
    const binding={archiveDigest,...revisions};
    if(preview){const a=reviewed.archive;return {status:"mixed-journal-export-preview-ready",account,...binding,revision:a.mixedRevision,digest:a.mixedDigest,version:a.journal.version,journalDigest:a.journal.journalDigest,releaseAdmission:false};}
    if(issuing){
     const bound={operation:op,account,explicitTraining:true,explicitNutrition:true,...binding};
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,requestDigest:await sha(raw(bound))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();
     return {status:"mixed-journal-export-ready",...binding,confirmation,releaseAdmission:false};
    }
    need(Object.entries(binding).every(([k,v])=>r[k]===v));
    return {status:"mixed-journal-export-delivery-ready",body,archiveDigest,releaseAdmission:false};
   }
   if(op==="journal-append"||op==="journal-read"){
    const append=op==="journal-append";
    need(typeof replayWorkspace==="function"&&typeof readMixedOrigin==="function"&&allowMixedInitialRead===true);
    const keys=["operation","account","explicitTraining"];
    if(append)keys.push("revision","digest","identityRevision","consentRevision","epoch","version","journalDigest","commands");
    if(append&&!issuing)keys.push("confirmation");
    need(exact(r,keys)&&r.explicitTraining===true);
    const initial=await readMixedOrigin({subject:c.sub,session:c.session_id,account,claims:c});
    const state=await transactions.journalRead({claims:c,account,initial});
    need(state.subject===c.sub&&state.account===account&&Array.isArray(state.commands)&&state.commands.length<=1000);
    const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(raw(["bfit-workspace-scope-v1",account,0]))).slice(0,48),epoch:1};
    const history=state.commands.map(value=>strict(value));
    const report=()=>{const view=replayWorkspace({scope,history});
     need(view?.status==="fixture-workspace-report"&&view.version===history.length&&view.trainingAuthorized===false);};
    report();
    const version=history.length,journalDigest=await sha(raw([scope,history]));
    const {revision,digest:head,identityRevision,consentRevision,epoch}=state;
    const base={revision,digest:head,identityRevision,consentRevision,epoch,version,journalDigest};
    await same();
    if(!append)return {status:"journal-verified",account,...base,commands:history,releaseAdmission:false};
    need(Object.entries(base).every(([k,v])=>r[k]===v)&&Array.isArray(r.commands)&&r.commands.length>0&&
     r.commands.length<=100&&version+r.commands.length<=1000&&enc.encode(raw(r.commands)).length<=1048576);
    const batch=[];
    for(const command of r.commands){
     const encoded=raw(command);
     need(enc.encode(encoded).length<=65536);
     const checked=replayWorkspace({scope,history,command});
     need(checked?.status==="fixture-validated"&&checked.version===history.length+1);
     batch.push(encoded);history.push(command);
    }
    report();await same();
    if(issuing){
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,
      requestDigest:await sha(raw(r))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();
     return {status:"confirmation-ready",confirmation,releaseAdmission:false};
    }
    await confirm();
    const saved=await transactions.journalAppend({claims:c,account,state,batch,explicitTraining:true});
    need(saved.status==="journal-committed"&&saved.version===history.length);
    await same();
    return {...saved,journalDigest:await sha(raw([scope,history]))};
   }
   if(op==="mixed-family-pull"){
    // Missing-key transfer, not an edit or archive restore. Device digest
    // binds the explicit local review; it does not attest device ownership.
    need(familyPull===true&&allowMixedInitialRead===true&&typeof readMixedOrigin==="function"&&typeof transactions.nextFamilyEntry==="function");
    const keys=["operation","account","key","sourceRevision","sourceDigest","explicitTraining"];
    const meta=["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch"];
    need(exact(r,issuing?keys:[...keys,...meta,"confirmation"])&&r.explicitTraining===true&&uint(r.sourceRevision)&&r.sourceRevision>=1&&digest(r.sourceDigest));
    canonical([[r.key,"{}"]]);
    const control=async()=>{
     const value=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
     need(value.status==="account-state"&&value.lifecycle==="active"&&value.enabled===true);
     const {identityRevision,consentRevision,epoch}=value;
     need([identityRevision,consentRevision,epoch].every(uint)&&identityRevision>=1&&epoch>=1);
     return {identityRevision,consentRevision,epoch};
    };
    const fence=await control();
    if(!issuing){need(Object.entries(fence).every(([k,v])=>v===r[k]));await confirm();}
    const initial=await readMixedOrigin({subject:c.sub,session:c.session_id,account,claims:c});
    const delta=await transactions.nextFamilyEntry({claims:c,account,initial,key:r.key});
    need(delta.status==="mixed-family-delivery-reviewed"&&delta.subject===c.sub&&delta.account===account&&delta.key===r.key&&
     delta.applyAuthorized===false&&delta.releaseAdmission===false&&uint(delta.revision)&&uint(delta.eventRevision)&&delta.eventRevision>=2&&
     delta.eventRevision<=delta.revision&&digest(delta.digest)&&digest(delta.afterDigest)&&digest(delta.sourceDigest)&&
     typeof delta.raw==="string"&&await sha(delta.raw)===delta.afterDigest);
    const entry={key:r.key,raw:delta.raw};
    need(enc.encode(raw(entry)).length<=32000);
    // Reuse sealed native source semantics on a deliberately synthetic
    // single-row review envelope. This is not a real-device source claim;
    // provenance remains the independently checked account event above.
    const row=canonical([[r.key,delta.raw]]);
    const nativeRows=[["bfit-fixture-cutover-baseline-v1",raw({version:1,sha256:await sha("[]")})],[r.key,delta.raw]].sort(([a],[b])=>a<b?-1:a>b?1:0);
    const candidate=raw({schema:1,revision:1,quarantined:false,rows:nativeRows});
    const reviewed=await reviewNative(c.sub,candidate);
    need(reviewed?.status==="source-subset-reviewed"&&reviewed.subject===c.sub&&reviewed.sourceRevision===1&&
     reviewed.sourceDigest===await sha(candidate)&&reviewed.nextRaw===row&&reviewed.nextDigest===await sha(row)&&reviewed.recordCount===1&&
     reviewed.uploadAuthorized===false&&reviewed.restoreAuthorized===false&&reviewed.releaseAdmission===false);
    await same();need(raw(await control())===raw(fence));
    const version={revision:delta.revision,digest:delta.digest,eventRevision:delta.eventRevision,afterDigest:delta.afterDigest,...fence};
    if(issuing){
     const bound={operation:op,account,key:r.key,sourceRevision:r.sourceRevision,sourceDigest:r.sourceDigest,explicitTraining:true,...version};
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,
      requestDigest:await sha(raw(bound))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();
     return {status:"family-pull-ready",...version,confirmation,releaseAdmission:false};
    }
    need(Object.entries(version).every(([k,v])=>r[k]===v));
    return {status:"family-entry-verified",account,subject:c.sub,key:r.key,sourceRevision:r.sourceRevision,sourceDigest:r.sourceDigest,...version,entry,releaseAdmission:false};
   }
   if(op==="mixed-diary-pull"||op==="mixed-workout-pull"){
    const workout=op==="mixed-workout-pull";
    const keepBoth=!workout&&r.keepBoth===true;
    const consent=workout?{key:r.key,explicitTraining:true}:keepBoth?{explicitNutrition:true,keepBoth:true}:{explicitNutrition:true};
    if(workout)need(["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(r.key));
    const keys=["operation","account","beforeDigest",...Object.keys(consent)];
    need(typeof (workout?replayWorkoutPull:replayDiaryPull)==="function"&&typeof readMixedOrigin==="function"&&allowMixedInitialRead===true&&
     exact(r,issuing?keys:[...keys,"revision","digest","afterDigest","identityRevision","consentRevision","epoch","confirmation"])&&
     digest(r.beforeDigest)&&Object.entries(consent).every(([k,v])=>r[k]===v));
    const control=async()=>{
     const value=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
     need(value.status==="account-state"&&value.lifecycle==="active"&&value.enabled===true);
     return {identityRevision:value.identityRevision,consentRevision:value.consentRevision,epoch:value.epoch};
    };
    const fence=await control();
    if(!issuing){need(Object.entries(fence).every(([k,v])=>v===r[k]));await confirm();}
    const initial=await readMixedOrigin({subject:c.sub,session:c.session_id,account,claims:c});
    let delta=workout?await transactions.nextWorkoutEntry({claims:c,account,initial,key:r.key,beforeDigest:r.beforeDigest}):await transactions.nextDiaryEntry({claims:c,account,initial,beforeDigest:r.beforeDigest,keepBoth});
    if(keepBoth){
     need(delta.revision===3&&digest(delta.digest)&&delta.chain?.length===3);
     const local=await replayDiaryPull({subject:c.sub,chain:delta.chain,beforeDigest:r.beforeDigest});
     need(local&&typeof local.prior==="string"&&typeof local.next==="string");
     delta={revision:delta.revision,digest:delta.digest,prior:local.prior,next:local.next,afterDigest:await sha(local.next)};
    }
    need(digest(delta?.digest)&&digest(delta.afterDigest)&&uint(delta.revision)&&delta.revision>=2&&
     await sha(delta.prior)===r.beforeDigest&&await sha(delta.next)===delta.afterDigest);
    const entry=workout?await replayWorkoutPull({key:r.key,prior:delta.prior,next:delta.next}):await replayDiaryPull({subject:c.sub,prior:delta.prior,next:delta.next});
    need(entry&&typeof entry==="object"&&!Array.isArray(entry)&&enc.encode(raw(entry)).length<=32000);
    await same();need(raw(await control())===raw(fence));
    const version={revision:delta.revision,digest:delta.digest,afterDigest:delta.afterDigest,...fence};
    if(issuing){
     const bound={operation:op,account,beforeDigest:r.beforeDigest,...consent,...version};
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,
      requestDigest:await sha(raw(bound))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();
     return {status:workout?"workout-pull-ready":"diary-pull-ready",...version,confirmation,releaseAdmission:false};
    }
    need(Object.entries(version).every(([k,v])=>r[k]===v));
    return {status:workout?"workout-entry-verified":"diary-entry-verified",account,subject:c.sub,beforeDigest:r.beforeDigest,...version,entry,releaseAdmission:false};
   }
   if(["mixed-diary-receipt","current-mixed-diary-head","mixed-family-receipt","current-mixed-family-head","mixed-workout-receipt","current-mixed-workout-head"].includes(op)){
    const workout=op.includes("-workout-"),family=op.includes("-family-");
    need((workout?workoutRead:family?familyRead:diaryRead)===true&&allowMixedInitialRead===true&&typeof readMixedOrigin==="function"&&
     exact(r,["operation","account","request","baseRevision","baseDigest","sourceDigest","nextDigest"])&&
     uid(r.request)&&uint(r.baseRevision)&&r.baseRevision>=1&&r.baseRevision<=1024&&digest(r.baseDigest)&&digest(r.sourceDigest)&&digest(r.nextDigest));
    const intent={...r,operation:workout?"mixed-workout-receipt":family?"mixed-family-receipt":"mixed-diary-receipt"},receipt=op===intent.operation;
    const matched=await transactions.recurringReceipt({claims:c,intent});
    need(matched?.status==="receipt-verified"&&matched.revision===r.baseRevision+1&&matched.digest===r.nextDigest&&matched.releaseAdmission===false);
    const proof=receipt?matched:
     await transactions.recurringHistory({claims:c,intent,initial:await readMixedOrigin({subject:c.sub,session:c.session_id,account,claims:c})});
    await same();
    need(proof?.revision===r.baseRevision+1&&proof.digest===r.nextDigest&&proof.releaseAdmission===false&&
     (receipt?proof.status==="receipt-verified":proof.status==="mixed-recurring-readback-verified"&&proof.subject===c.sub&&proof.account===account));
    return {status:receipt?"receipt-verified":workout?"mixed-workout-head-verified":family?"mixed-family-head-verified":"mixed-diary-head-verified",operation:intent.operation,account,request:r.request,
     sourceDigest:r.sourceDigest,revision:proof.revision,digest:proof.digest,releaseAdmission:false,...receipt?{}:{subject:c.sub}};
   }
   if(["review-mixed-diary","mixed-diary-add","review-mixed-family","mixed-family-add","review-mixed-workout","mixed-workout-edit"].includes(op)){
    const workout=op.includes("-workout"),family=op.includes("-family"),reviewChange=workout?reviewMixedWorkout:family?reviewMixedFamily:reviewMixedDiary;
    const preview=op.startsWith("review-"),start=clock(),until=Math.min(start+60,c.exp,c.iat+300);
    const fields=["operation","account","sourceRevision","sourceDigest","explicitTraining","explicitNutrition"];
    if(preview)fields.push("source");
    if(!preview)fields.push("request","identityRevision","consentRevision","epoch","baseRevision","baseDigest","nextDigest",...issuing?[]:["confirmation"]);
    need((workout?workoutRead:family?familyRead:diaryRead)===true&&allowMixedInitialRead===true&&typeof reviewChange==="function"&&typeof readMixedOrigin==="function"&&
     typeof issueTrainingConfirmation==="function"&&exact(r,fields)&&r.explicitTraining===true&&r.explicitNutrition===true&&
     uint(r.sourceRevision)&&r.sourceRevision>0&&digest(r.sourceDigest));
    const control=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
    need(control.status==="account-state"&&control.lifecycle==="active"&&control.enabled===true);
    const payload=Object.fromEntries(Object.entries(r).filter(([k])=>k!=="confirmation"));
    const e=structuredClone(await reviewChange({subject:c.sub,session:c.session_id,claims:structuredClone(c),control:structuredClone(control),request:structuredClone(payload)}));
    need(e?.status===(family||workout?"mixed-workout-transition-reviewed":"mixed-diary-addition-reviewed")&&e.releaseAdmission===false&&e.subject===c.sub&&e.account===account&&
     (workout?e.operation==="increment"&&["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(e.changedKey):family?e.operation==="add-family"&&typeof e.changedKey==="string"&&!e.changedKey.startsWith("bfit-nutrition-v1:"):e.changedKey==="bfit-nutrition-v1:"+c.sub)&&e.sourceDigest===r.sourceDigest&&e.sourceRevision===r.sourceRevision&&
     e.identityRevision===control.identityRevision&&e.consentRevision===control.consentRevision&&e.epoch===control.epoch&&
     uid(e.request)&&uint(e.baseRevision)&&e.baseRevision>=1&&e.baseRevision<=1024&&digest(e.baseDigest)&&digest(e.nextDigest)&&
     e.baseDigest!==e.nextDigest&&typeof e.priorRaw==="string"&&typeof e.nextRaw==="string"&&
     enc.encode(e.priorRaw).length<=2400000&&enc.encode(e.nextRaw).length<=2400000&&await sha(e.priorRaw)===e.baseDigest&&await sha(e.nextRaw)===e.nextDigest);
    // Do not authorize an unrelated row even when the review adapter returns
    // a valid digest for a different transition.
    const before=new Map(strict(e.priorRaw)),after=new Map(strict(e.nextRaw));
    need(after.size===before.size+(family?1:0)&&after.has(e.changedKey)&&
     (family?!before.has(e.changedKey):before.has(e.changedKey)&&before.get(e.changedKey)!==after.get(e.changedKey))&&
     [...before].every(([key,value])=>key===e.changedKey||after.get(key)===value));
    const review={account,request:e.request,identityRevision:e.identityRevision,consentRevision:e.consentRevision,epoch:e.epoch,
     sourceRevision:e.sourceRevision,sourceDigest:e.sourceDigest,nextDigest:e.nextDigest,baseRevision:e.baseRevision,baseDigest:e.baseDigest};
    await same();
    const fresh=()=>clock()>=start&&clock()<until;
    need(fresh());
    if(preview)return {status:"mixed-review-ready",...review,releaseAdmission:false};
    need(Object.entries(review).every(([k,v])=>payload[k]===v));
    if(issuing){
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,
      requestDigest:await sha(raw(payload))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();need(fresh());
     return {status:"confirmation-ready",confirmation,releaseAdmission:false};
    }
    await confirm();
    const intent={operation:workout?"mixed-workout-receipt":family?"mixed-family-receipt":"mixed-diary-receipt",account,request:e.request,baseRevision:e.baseRevision,baseDigest:e.baseDigest,sourceDigest:e.sourceDigest,nextDigest:e.nextDigest};
    const command={claims:c,intent,review:{...payload,priorRaw:e.priorRaw,nextRaw:e.nextRaw}},bound=raw(command);
    return transactions.recurringAppend(command,value=>value===bound&&fresh());
   }
   if(op==="review-mixed-initial"){
    need(allowMixedInitialRead===true&&typeof issueTrainingConfirmation==="function"&&typeof reviewMixedLink==="function"&&typeof transactions.mixedLink==="function");
    need(exact(r,["operation","account","sourceRevision","sourceDigest","explicitTraining","explicitNutrition","source"])&&
     r.explicitTraining===true&&r.explicitNutrition===true&&uint(r.sourceRevision)&&r.sourceRevision>0&&digest(r.sourceDigest));
    const current=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
    need(current.status==="account-state"&&current.lifecycle==="active"&&current.enabled===true);
    const evidence=structuredClone(await reviewMixedLink({subject:c.sub,session:c.session_id,claims:structuredClone(c),control:structuredClone(current),request:structuredClone(r)}));
    const b=evidence?.binding;
    need(evidence?.status==="mixed-link-evidence-reviewed"&&evidence.releaseAdmission===false&&uid(evidence.request)&&
     b?.subject===c.sub&&b.account===account&&b.controlRevision===current.identityRevision&&b.consentGeneration===current.consentRevision&&
     b.sessionEpoch===current.epoch&&b.sourceRevision===r.sourceRevision&&b.sourceDigest===r.sourceDigest&&
     b.destinationRevision===0&&b.destinationHistory==="verified-empty"&&typeof evidence.reviewedRows==="string"&&
     enc.encode(evidence.reviewedRows).length<=2400000&&await sha(evidence.reviewedRows)===evidence.nextDigest);
    await same();
    return {status:"mixed-review-ready",account,request:evidence.request,identityRevision:b.controlRevision,
     consentRevision:b.consentGeneration,epoch:b.sessionEpoch,sourceRevision:r.sourceRevision,sourceDigest:r.sourceDigest,
     nextDigest:evidence.nextDigest,releaseAdmission:false};
   }
   if(op==="mixed-initial-link"){
    need(allowMixedInitialRead===true&&typeof issueTrainingConfirmation==="function"&&typeof reviewMixedLink==="function"&&typeof transactions.mixedLink==="function");
    const fields=["operation","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicitTraining","explicitNutrition"];
    need(exact(r,issuing?fields:[...fields,"confirmation"])&&r.explicitTraining===true&&r.explicitNutrition===true&&
     uid(r.request)&&digest(r.sourceDigest)&&digest(r.nextDigest)&&[r.identityRevision,r.consentRevision,r.epoch,r.sourceRevision].every(uint)&&r.sourceRevision>0);
    const start=clock(),until=Math.min(start+60,c.exp,c.iat+300);
    const current=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
    need(current.status==="account-state"&&current.lifecycle==="active"&&current.enabled===true&&
     ["identityRevision","consentRevision","epoch"].every(k=>current[k]===r[k]));
    const payload=Object.fromEntries(Object.entries(r).filter(([k])=>k!=="confirmation"));
    // Resolve the trusted review anew on both calls. Never accept rows or
    // a claim of a verified destination from the browser.
    const reviewed=structuredClone(await reviewMixedLink({subject:c.sub,session:c.session_id,claims:structuredClone(c),control:structuredClone(current),request:structuredClone(payload)}));
    const b=reviewed?.binding;
    need(reviewed?.status==="mixed-link-evidence-reviewed"&&reviewed.releaseAdmission===false&&
     reviewed.request===r.request&&b?.subject===c.sub&&b.account===account&&b.controlRevision===r.identityRevision&&
     b.consentGeneration===r.consentRevision&&b.sessionEpoch===r.epoch&&b.sourceRevision===r.sourceRevision&&
     b.sourceDigest===r.sourceDigest&&b.destinationRevision===0&&b.destinationHistory==="verified-empty"&&
     reviewed.nextDigest===r.nextDigest&&typeof reviewed.reviewedRows==="string"&&
     enc.encode(reviewed.reviewedRows).length<=2400000&&await sha(reviewed.reviewedRows)===r.nextDigest);
    await same();
    const fresh=()=>clock()>=start&&clock()<until;
    need(fresh());
    if(issuing){
     const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,account,operation:op,
      requestDigest:await sha(raw(payload))},{explicit:true,ttl:60});
     need(digest(confirmation));await same();need(fresh());
     return {status:"confirmation-ready",confirmation,releaseAdmission:false};
    }
    await confirm();
    const command={claims:c,review:{...payload,reviewedRows:reviewed.reviewedRows}},bound=raw(command);
    return await transactions.mixedLink(command,value=>value===bound&&fresh());
   }
   if(op==="current-training-export"){
    need(typeof createPartitionExport==="function"&&digest(r.confirmation));
    // Keep the exact authenticated claims stable through the last lifecycle read.
    const deliver=createPartitionExport({enabled:true,consumeConfirmation,transactions,
     resolveSession:async key=>{need(key===ref);await same();return structuredClone(state);}
    });
    return await deliver(ref,r);
   }
   // Mixed initial recovery is a separate opt-in read-only contract.
   // No client claims, raw rows, grant issuance or mutation is accepted.
   if(["mixed-initial-receipt","current-mixed-initial-head"].includes(op)){
    need(allowMixedInitialRead===true&&exact(r,["operation","account","request","sourceDigest","nextDigest"])&&uid(r.request)&&digest(r.sourceDigest)&&digest(r.nextDigest));
    const intent={operation:"mixed-initial-receipt",account,request:r.request,sourceDigest:r.sourceDigest,nextDigest:r.nextDigest};
    const read=op==="mixed-initial-receipt"?transactions.mixedInitialReceipt:transactions.mixedInitialHistory;
    need(typeof read==="function");
    await same();
    const proof=await read({claims:c,intent});
    await same();
    const matches=proof?.operation===intent.operation&&proof.account===account&&proof.request===intent.request&&proof.sourceDigest===intent.sourceDigest&&proof.revision===1&&proof.digest===intent.nextDigest;
    if(op==="mixed-initial-receipt"){
     need(matches&&exact(proof,["status","operation","account","request","sourceDigest","revision","digest","releaseAdmission"])&&proof.status==="receipt-verified"&&proof.releaseAdmission===false);
     return proof;
    }
    need(matches&&exact(proof,["subject","account","operation","request","sourceDigest","revision","digest"])&&proof.subject===c.sub);
    return {status:"mixed-initial-head-verified",...proof,releaseAdmission:false};
   }
   if(op==="current-training-head"){
    need(allowHeadRead===true&&exact(r,["operation","account"]));
    const h=await transactions.history({claims:c,account});
    need(h?.status==="history-integrity-verified"&&h.releaseAdmission===false&&h.restoreAuthorized===false&&
     h.semanticVerified===false&&uint(h.revision)&&h.revision>0&&digest(h.digest)&&await sha(canonical(h.rows))===h.digest);
    await same();
    return {status:"current-head-verified",revision:h.revision,digest:h.digest,releaseAdmission:false};
   }
   if(op==="inspect"){
    need(exact(r,["operation","account"]));await same();
    return await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
   }
   if(controls.includes(op)){
    need(exact(r,["operation","account","identityRevision","consentRevision","epoch","explicit","confirmation"])&&r.explicit===true&&[r.identityRevision,r.consentRevision,r.epoch].every(x=>uint(x)&&x<Number.MAX_SAFE_INTEGER)&&r.identityRevision>=1&&r.epoch>=1);
    await confirm();await same();
    return await transactions.control({claims:c,name:"control",args:[account,op,r.identityRevision,r.consentRevision,r.epoch,true]});
   }
   if(["initial-receipt","increment-receipt"].includes(op)){
    const first=op==="initial-receipt";
    need(exact(r,first?["operation","account","request","nextDigest"]:["operation","account","request","baseRevision","baseDigest","nextDigest","sourceDigest"])&&uid(r.request)&&digest(r.nextDigest));
    if(!first)need(uint(r.baseRevision)&&r.baseRevision>=1&&r.baseRevision<Number.MAX_SAFE_INTEGER&&digest(r.baseDigest)&&digest(r.sourceDigest)&&r.baseDigest!==r.nextDigest);
    await same();
    return await transactions.receipt({claims:c,name:op,args:first?[account,r.request,r.nextDigest]:[account,r.request,r.baseRevision,r.baseDigest,r.nextDigest,r.sourceDigest]});
   }
   need(["initial-link","increment","add-family"].includes(op));
   const fields=["operation","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicit","source","confirmation"];
   if(issuing)fields.pop(); // the one-use grant has not been issued yet
   need(exact(r,op==="initial-link"?fields:[...fields,"baseRevision","baseDigest"])&&r.explicit===true&&typeof r.source==="string");
   const consent=Object.fromEntries(CONSENT.map(k=>[k,k==="subject"?c.sub:k==="session"?c.session_id:r[k]]));
   const options={claims:c,consent,sourceJson:r.source,reviewNative,clock};
   const prepared=op==="initial-link"?await prepareInitialLink(options):await prepareIncrement({...options,consent:{...consent,operation:op,baseRevision:r.baseRevision,baseDigest:r.baseDigest},readHistory:transactions.history,reviewTransition});
   if(issuing){
    const current=await transactions.control({claims:c,name:"control",args:[account,"inspect",null,null,null,false]});
    need(current.status==="account-state"&&current.lifecycle==="active"&&current.enabled===true&&
     ["identityRevision","consentRevision","epoch"].every(k=>current[k]===r[k]));
    await same();
    need(prepared.reviewExact(raw({subject:c.sub,session:c.session_id,review:prepared.command.review})));
    const confirmation=await issueTrainingConfirmation({sessionRef:ref,subject:c.sub,session:c.session_id,
     account,operation:op,requestDigest:await sha(raw(r))},{explicit:true,ttl:60});
    need(digest(confirmation));
    await same();
    return {status:"confirmation-ready",confirmation,releaseAdmission:false};
   }
   await confirm();
   return await transactions.writer(prepared.command,prepared.reviewExact);
  }catch{return HOLD();}
 };
}
