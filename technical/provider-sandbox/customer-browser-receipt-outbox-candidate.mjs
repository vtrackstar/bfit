// Private receipt-only browser recovery candidate. Not a public app entry point.
// Keep the exact intent before sending a confirmed write. No source rows,
// provider tokens, cookies, confirmation grants or automatic write retries.
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const hash=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=1&&v<Number.MAX_SAFE_INTEGER;
const copy=v=>structuredClone(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Mixed receipt recovery uses separate domains and includes the full source
// digest. It shares the account's single pending slot so native and mixed
// operations cannot both be outstanding. All mixed routes require explicit server opt-in.
const familyIntent=r=>r?.operation==="mixed-family-receipt";
const workoutIntent=r=>r?.operation==="mixed-workout-receipt";
const recurringIntent=r=>workoutIntent(r)||r?.operation==="mixed-diary-receipt"||familyIntent(r);
const mixedIntent=r=>r?.operation==="mixed-initial-receipt"||recurringIntent(r);
function intentFor(account,r){
 if(recurringIntent(r)){
  if(!exact(r,["operation","account","request","baseRevision","baseDigest","sourceDigest","nextDigest"])||
   r.account!==account||!uid(r.request)||!uint(r.baseRevision)||r.baseRevision>1024||!hash(r.baseDigest)||
   !hash(r.sourceDigest)||!hash(r.nextDigest)||r.baseDigest===r.nextDigest)throw Error("invalid recurring intent");
  return {operation:r.operation,account,request:r.request,baseRevision:r.baseRevision,baseDigest:r.baseDigest,sourceDigest:r.sourceDigest,nextDigest:r.nextDigest};
 }
 if(mixedIntent(r)){
  if(!exact(r,["operation","account","request","sourceDigest","nextDigest"])||r.account!==account||!uid(r.request)||!hash(r.sourceDigest)||!hash(r.nextDigest))throw Error("invalid mixed receipt intent");
  return {operation:r.operation,account,request:r.request,sourceDigest:r.sourceDigest,nextDigest:r.nextDigest};
 }
 const first=r?.operation==="initial-receipt";
 if(!exact(r,first?["operation","account","request","nextDigest"]:["operation","account","request","baseRevision","baseDigest","nextDigest","sourceDigest"])||
  (!first&&r.operation!=="increment-receipt")||r.account!==account||!uid(r.request)||!hash(r.nextDigest)||
  (!first&&(!uint(r.baseRevision)||!hash(r.baseDigest)||!hash(r.sourceDigest)||r.baseDigest===r.nextDigest)))throw Error("invalid receipt intent");
 return first?{operation:r.operation,account,request:r.request,nextDigest:r.nextDigest}:
 {operation:r.operation,account,request:r.request,baseRevision:r.baseRevision,baseDigest:r.baseDigest,nextDigest:r.nextDigest,sourceDigest:r.sourceDigest};
}
function receiptFor(intent,r){
 // Only a trusted, independently verified mixed receipt adapter may supply
 // this bound evidence. A generic native receipt is insufficient.
 if(mixedIntent(intent))return exact(r,["status","operation","account","request","sourceDigest","revision","digest","releaseAdmission"])&&r.status==="receipt-verified"&&r.operation===intent.operation&&r.account===intent.account&&r.request===intent.request&&r.sourceDigest===intent.sourceDigest&&r.revision===(recurringIntent(intent)?intent.baseRevision+1:1)&&r.digest===intent.nextDigest&&r.releaseAdmission===false;
 const revision=intent.operation==="initial-receipt"?1:intent.baseRevision+1;
 return exact(r,["status","revision","digest","releaseAdmission"])&&r.status==="receipt-verified"&&r.revision===revision&&r.digest===intent.nextDigest&&r.releaseAdmission===false;
}
export function createCustomerReceiptOutbox({subject,account,indexedDB:factory=globalThis.indexedDB}={}){
 if(!uid(subject)||!uid(account)||subject===account||!factory)throw Error("invalid account scope");
 const key=JSON.stringify([subject,account]);
 function open(){return new Promise((resolve,reject)=>{
  const q=factory.open("bfit-private-receipt-candidate-v1",1);
  q.onupgradeneeded=()=>q.result.createObjectStore("pending");
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("queue unavailable"));
 });}
 async function run(action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction("pending","readwrite"),store=tx.objectStore("pending"),q=store.get(key);
   let result,error;
   tx.oncomplete=()=>resolve(copy(result));tx.onabort=()=>reject(error??tx.error??Error("queue aborted"));
   q.onsuccess=()=>{try{
    const current=q.result??null;
    if(current!==null&&(!exact(current,["intent","receipt"])||!same(current.intent,intentFor(account,current.intent))||(current.receipt!==null&&!receiptFor(current.intent,current.receipt))))throw Error("stored receipt invalid");
    result=action(current);
    if(result===undefined){result=current;return;}
    if(result===null)store.delete(key);else store.put(result,key);
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 const read=()=>run(()=>undefined);
 const reserve=r=>{const intent=intentFor(account,r);return run(current=>{
  if(current&&!same(current.intent,intent))throw Error("unresolved pending receipt");
  return current??{intent,receipt:null};
 });};
 // Atomically claim a new write attempt. Existing pending intent, even
 // identical, must use receipt recovery rather than resending a mutation.
 const reserveNew=r=>{const intent=intentFor(account,r);return run(current=>{
  if(current!==null)throw Error("pending receipt requires recovery");
  return {intent,receipt:null};
 });};
 const accept=(intent,r)=>{
  // Capture exact caller evidence before the asynchronous IndexedDB open.
  // A later mutation cannot replace an invalid receipt with a valid one.
  const captured=intentFor(account,copy(intent)),receipt=copy(r);
  return run(current=>{
   if(!current||!same(current.intent,captured)||!receiptFor(current.intent,receipt))throw Error("receipt mismatch");
   return {...current,receipt:current.receipt??receipt};
  });
 };
 // Only exact verified readback can retire the pending intent. A later head,
 // absent readback, logout or network error must not silently discard it.
 const retire=(intent,head)=>{
  const captured=intentFor(account,copy(intent)),proof=copy(head);
  return run(current=>{
   if(!current||!current.receipt||!same(current.intent,captured)||
     !exact(proof,mixedIntent(captured)?["subject","account","operation","request","sourceDigest","revision","digest"]:["subject","account","revision","digest"])||
     (mixedIntent(captured)&&(proof.operation!==captured.operation||proof.request!==captured.request||proof.sourceDigest!==captured.sourceDigest))||
     proof.subject!==subject||proof.account!==account||
     proof.revision!==current.receipt.revision||proof.digest!==current.receipt.digest)throw Error("readback mismatch");
   return null;
  });
 };
 const matchesScope=s=>exact(s,["subject","account"])&&s.subject===subject&&s.account===account;
 return {read,reserve,reserveNew,accept,retire,matchesScope};
}
// Private receipts, write acknowledgements and identity replies are small,
// noncached JSON envelopes. All three must meet the same transport boundary.
async function readPrivateReply(response,signal,limit=2048){
 if(response.status!==200||response.redirected||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!response.headers.get("cache-control")?.split(",").some(v=>v.trim().toLowerCase()==="no-store")||!response.body||signal.aborted)return null;
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,raw="";
 const abort=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",abort,{once:true});
 try{
  for(;;){const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>limit||signal.aborted){abort();return null;}raw+=decoder.decode(p.value,{stream:true});}
  raw+=decoder.decode();return signal.aborted?null:JSON.parse(raw);
 }finally{signal.removeEventListener("abort",abort);reader.releaseLock();}
}
async function requestPrivateReply(fetcher,path,body){
 const signal=AbortSignal.timeout(10000);
 const response=await fetcher(path,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:body===undefined?{"accept":"application/json"}:{"content-type":"application/json","accept":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal});
 return readPrivateReply(response,signal,["mixed-diary-pull","mixed-workout-pull","mixed-family-pull"].includes(body?.operation)?35000:body?.operation==="journal-read"?4300000:2048);
}
// Resolve the live private scope through the same-origin server, never from
// an account ID in storage or a caller-provided identity token.
export async function readCustomerReceiptScope({fetcher=globalThis.fetch}={}){
 try{
  const v=await requestPrivateReply(fetcher,"/bfit/api/customer-auth/receipt-scope"),s=v?.scope;
  if(!exact(v,["status","scope","releaseAdmission"])||v.status!=="receipt-scope-verified"||v.releaseAdmission!==false||!exact(s,["subject","account"])||!uid(s.subject)||!uid(s.account)||s.subject===s.account)return null;
  return {subject:s.subject,account:s.account};
 }catch{return null;}
}
// Receipt-only transport, never a write or restore. Caller must establish
// the current authenticated scope from the server; do not infer it from disk.
export async function recoverCustomerReceipt({outbox,scope,readScope,fetcher=globalThis.fetch}){
 const match=s=>exact(s,["subject","account"])&&s.subject===scope.subject&&s.account===scope.account;
 try{
  scope=copy(scope);
  if(!outbox.matchesScope(scope)||!match(await readScope()))return {status:"review-required"};
  const pending=await outbox.read();
  // IndexedDB can yield while the active session changes. Revalidate before
  // exposing queue state or dispatching a request under the new session.
  if(!match(await readScope()))return {status:"review-required"};
  if(!pending)return {status:"empty"};
  if(pending.intent.account!==scope.account||mixedIntent(pending.intent))return {status:"review-required"};
  const receipt=await requestPrivateReply(fetcher,"/bfit/api/customer-service",pending.intent);
  if(!receiptFor(pending.intent,receipt)||!match(await readScope()))return {status:"review-required"};
  await outbox.accept(pending.intent,receipt);
  // A verified receipt remains bound to its original account in storage,
  // but never report success to a UI whose session changed during commit.
  if(!match(await readScope()))return {status:"review-required"};
  return {status:"receipt-verified",revision:receipt.revision,digest:receipt.digest,releaseAdmission:false};
 }catch{return {status:"review-required"};}
}

// The explicit review sends untrusted device records once. Only the server
// derives the account changes. Grants and the persistent outbox use digests.
export async function requestMixedReview({scope,source,diary=false,family=false,workout=false,explicitTraining,explicitNutrition,fetcher=globalThis.fetch}){
 if([diary,family,workout].filter(Boolean).length>1)return null;
 const recurring=diary||family||workout;
 if(explicitTraining!==true||explicitNutrition!==true||!uint(source.revision)||typeof source.raw!=="string")return null;
 const bytes=new TextEncoder().encode(source.raw);
 if(!bytes.length||bytes.length>8000000)return null;
 const sourceDigest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
 const response=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{
  operation:workout?"review-mixed-workout":family?"review-mixed-family":diary?"review-mixed-diary":"review-mixed-initial",account:scope.account,sourceRevision:source.revision,sourceDigest,explicitTraining,explicitNutrition,source:JSON.parse(source.raw)});
 if(!exact(response,["status","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","releaseAdmission",...recurring?["baseRevision","baseDigest"]:[]]))return null;
 if(recurring&&(!uint(response.baseRevision)||response.baseRevision>1024||!hash(response.baseDigest)||response.baseDigest===response.nextDigest))return null;
 const {status,releaseAdmission,...review}=response;
 return status==="mixed-review-ready"&&releaseAdmission===false&&review.account===scope.account&&
  review.sourceRevision===source.revision&&review.sourceDigest===sourceDigest&&uid(review.request)&&hash(review.nextDigest)?review:null;
}

export async function confirmMixedInitialLink({outbox,scope,review,diary=false,family=false,workout=false,readDeviceSource,explicitTraining,explicitNutrition,fetcher=globalThis.fetch}={}){
 const hold={status:"review-required",releaseAdmission:false};
 try{
  if([diary,family,workout].filter(Boolean).length>1)return hold;
  const recurring=diary||family||workout;
  scope=copy(scope);review=copy(review);
  if(explicitTraining!==true||explicitNutrition!==true||!outbox.matchesScope(scope)||
     !exact(review,["account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest",...recurring?["baseRevision","baseDigest"]:[]])||
     review.account!==scope.account||![review.identityRevision,review.epoch,review.sourceRevision].every(uint)||
     !Number.isSafeInteger(review.consentRevision)||review.consentRevision<0)return hold;
  const intent=intentFor(scope.account,{operation:workout?"mixed-workout-receipt":family?"mixed-family-receipt":diary?"mixed-diary-receipt":"mixed-initial-receipt",account:scope.account,request:review.request,
   ...recurring?{baseRevision:review.baseRevision,baseDigest:review.baseDigest}:{},
   sourceDigest:review.sourceDigest,nextDigest:review.nextDigest});
  const current=async()=>{
   if(!outbox.matchesScope(await readCustomerReceiptScope({fetcher})))return false;
   const source=copy(await readDeviceSource());
   if(source?.revision!==review.sourceRevision||typeof source.raw!=="string")return false;
   const bytes=new TextEncoder().encode(source.raw);
   if(!bytes.length||bytes.length>8000000)return false;
   const digest=await crypto.subtle.digest("SHA-256",bytes);
   return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("")===review.sourceDigest;
  };
  if(!await current()||await outbox.read())return hold;
  const path="/bfit/api/customer-service";
  const payload={operation:workout?"mixed-workout-edit":family?"mixed-family-add":diary?"mixed-diary-add":"mixed-initial-link",...review,explicitTraining,explicitNutrition};
  const grant=await requestPrivateReply(fetcher,path,{operation:"confirm-training",payload});
  if(!exact(grant,["status","confirmation","releaseAdmission"])||grant.status!=="confirmation-ready"||
     grant.releaseAdmission!==false||!hash(grant.confirmation)||!await current())return hold;
  await outbox.reserveNew(intent);
  if(!await current())return hold;
  const ack=await requestPrivateReply(fetcher,path,{...payload,confirmation:grant.confirmation});
  if(!exact(ack,["status","revision","digest","releaseAdmission"])||ack.status!=="committed"||
     ack.revision!==(recurring?review.baseRevision+1:1)||ack.digest!==review.nextDigest||ack.releaseAdmission!==false||!await current())return hold;
  return await recoverMixedInitialReceipt({outbox,scope,explicit:true,fetcher});
 }catch{return hold;}
}

// Separate explicit mixed recovery. Only the same-origin read-only service
// can provide bound receipt and history evidence. Never retry the write,
// apply records or use the native head domain for a mixed intent.
export async function recoverMixedInitialReceipt({outbox,scope,explicit,fetcher=globalThis.fetch}={}){
 const hold={status:"review-required",releaseAdmission:false};
 try{
  scope=copy(scope);
  const current=async()=>outbox.matchesScope(scope)&&outbox.matchesScope(await readCustomerReceiptScope({fetcher}));
  if(explicit!==true||!await current())return hold;
  const pending=await outbox.read();
  if(!pending||!mixedIntent(pending.intent)||!await current())return hold;
  const i=intentFor(scope.account,pending.intent);
  const receipt=await requestPrivateReply(fetcher,"/bfit/api/customer-service",i);
  if(!receiptFor(i,receipt)||!await current())return hold;
  await outbox.accept(i,receipt);
  if(!await current())return hold;
  const head=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{...i,operation:workoutIntent(i)?"current-mixed-workout-head":familyIntent(i)?"current-mixed-family-head":recurringIntent(i)?"current-mixed-diary-head":"current-mixed-initial-head"});
  if(!exact(head,["status","subject","account","operation","request","sourceDigest","revision","digest","releaseAdmission"])||
     head.status!==(workoutIntent(i)?"mixed-workout-head-verified":familyIntent(i)?"mixed-family-head-verified":recurringIntent(i)?"mixed-diary-head-verified":"mixed-initial-head-verified")||head.subject!==scope.subject||head.account!==scope.account||
     head.operation!==i.operation||head.request!==i.request||head.sourceDigest!==i.sourceDigest||
     head.revision!==receipt.revision||head.digest!==receipt.digest||head.releaseAdmission!==false||!await current())return hold;
  await outbox.retire(i,{subject:head.subject,account:head.account,operation:head.operation,request:head.request,sourceDigest:head.sourceDigest,revision:head.revision,digest:head.digest});
  return await current()?{status:"receipt-reconciled",releaseAdmission:false}:hold;
 }catch{return hold;}
}

// Private confirmed-write boundary. The supplied confirmed request must be
// produced by the existing explicit review/confirmation flow. This function
// never issues confirmation, retries a write, applies local rows or restores.
export async function submitCustomerConfirmedWrite({outbox,scope,readScope,confirmedRequest,fetcher=globalThis.fetch}){
 const hold=()=>({status:"review-required",releaseAdmission:false});
 const match=s=>exact(s,["subject","account"])&&s.subject===scope.subject&&s.account===scope.account;
 try{
  scope=copy(scope);
  const r=copy(confirmedRequest),first=r?.operation==="initial-link";
  const fields=["operation","account","request","identityRevision","consentRevision","epoch","sourceRevision","sourceDigest","nextDigest","explicit","source","confirmation"];
  if(!exact(r,first?fields:[...fields,"baseRevision","baseDigest"])||
    (!first&&r.operation!=="increment")||r.account!==scope.account||r.explicit!==true||
    ![r.identityRevision,r.consentRevision,r.epoch,r.sourceRevision].every(uint)||
    !hash(r.sourceDigest)||typeof r.source!=="string"||!r.source.length||
    new TextEncoder().encode(r.source).length>10*1024*1024||
    typeof r.confirmation!=="string"||!r.confirmation.length||r.confirmation.length>512||
    !outbox.matchesScope(scope)||!match(await readScope()))return hold();
  const intent=intentFor(scope.account,first?
    {operation:"initial-receipt",account:r.account,request:r.request,nextDigest:r.nextDigest}:
    {operation:"increment-receipt",account:r.account,request:r.request,baseRevision:r.baseRevision,baseDigest:r.baseDigest,nextDigest:r.nextDigest,sourceDigest:r.sourceDigest});
  await outbox.reserveNew(intent);
  // If the account changes while reserving, retain the unconfirmed intent.
  if(!match(await readScope()))return hold();
  const ack=await requestPrivateReply(fetcher,"/bfit/api/customer-service",r),revision=first?1:intent.baseRevision+1;
  if(!exact(ack,["status","revision","digest","releaseAdmission"])||ack.status!=="committed"||ack.revision!==revision||ack.digest!==intent.nextDigest||ack.releaseAdmission!==false||!match(await readScope()))return hold();
  // Acknowledgement alone is not a receipt. Verify independently before
  // recording success; retain the pending intent if that lookup fails.
  return await recoverCustomerReceipt({outbox,scope,readScope,fetcher});
 }catch{return hold();}
}

// Called only from explicit review. The same server validates the exact
// request again at commit. Never keep a grant in the persistent outbox.
export async function confirmCustomerTraining({outbox,scope,reviewedRequest,explicit,readCurrentSource,fetcher=globalThis.fetch}){
 const hold={status:"review-required",releaseAdmission:false};
 try{
  scope=copy(scope);
  const r=copy(reviewedRequest);
  const readScope=()=>readCustomerReceiptScope({fetcher});
  const current=async()=>outbox.matchesScope(scope)&&!await outbox.read()&&
   outbox.matchesScope(await readScope())&&await readCurrentSource()===r.source;
  if(explicit!==true||r.explicit!==true||!["initial-link","increment"].includes(r.operation)||
     r.account!==scope.account||Object.hasOwn(r,"confirmation")||typeof r.source!=="string"||
     !r.source.length||new TextEncoder().encode(r.source).length>8500000||!await current())return hold;
  const grant=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{operation:"confirm-training",payload:r});
  if(!exact(grant,["status","confirmation","releaseAdmission"])||grant.status!=="confirmation-ready"||
     grant.releaseAdmission!==false||!hash(grant.confirmation)||!await current())return hold;
  const stillReviewed=async()=>{
   const live=await readScope();
   return outbox.matchesScope(live)&&await readCurrentSource()===r.source?live:null;
  };
  return await submitCustomerConfirmedWrite({outbox,scope,readScope:stillReviewed,fetcher,confirmedRequest:{...r,confirmation:grant.confirmation}});
 }catch{return hold;}
}

// Explicit resolution requires an already verified receipt and a separate
// fresh history read. A newer server head always keeps the local intent.
export async function reconcileCustomerReceipt({outbox,scope,explicit,fetcher=globalThis.fetch}){
 const hold={status:"review-required",releaseAdmission:false};
 try{
  scope=copy(scope);
  const current=async()=>outbox.matchesScope(scope)&&outbox.matchesScope(await readCustomerReceiptScope({fetcher}));
  if(explicit!==true||!await current())return hold;
  const pending=await outbox.read();
  if(!pending?.receipt||mixedIntent(pending.intent)||!receiptFor(pending.intent,pending.receipt)||!await current())return hold;
  const head=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{operation:"current-training-head",account:scope.account});
  if(!exact(head,["status","revision","digest","releaseAdmission"])||head.status!=="current-head-verified"||
     head.releaseAdmission!==false||head.revision!==pending.receipt.revision||head.digest!==pending.receipt.digest||
     !await current())return hold;
  await outbox.retire(pending.intent,{...scope,revision:head.revision,digest:head.digest});
  return await current()?{status:"receipt-reconciled",releaseAdmission:false}:hold;
 }catch{return hold;}
}

// Only summarize the current server-reviewed archive. It is neither a
// history chain nor evidence that a particular pending intent committed.
export async function readCurrentCustomerTraining({scope,explicit,fetcher=globalThis.fetch}){
 try{
  scope=copy(scope);
  const current=async()=>same(scope,await readCustomerReceiptScope({fetcher}));
  if(explicit!==true||!scope||!await current())return null;
  const request={operation:"current-training-export",account:scope.account,explicit:true};
  const grant=await requestPrivateReply(fetcher,"/bfit/api/customer-auth/confirm-export",request);
  if(!exact(grant,["status","confirmation","releaseAdmission"])||grant.status!=="confirmation-ready"||
     !hash(grant.confirmation)||grant.releaseAdmission!==false||!await current())return null;
  const signal=AbortSignal.timeout(120000);
  const response=await fetcher("/bfit/api/customer-service",{method:"POST",credentials:"same-origin",cache:"no-store",
   redirect:"error",headers:{"content-type":"application/json","accept":"application/json"},
   body:JSON.stringify({...request,confirmation:grant.confirmation}),signal});
  if(response.headers.get("content-disposition")!=='attachment; filename="bfit-training-export.json"'||
     response.headers.get("cache-control")!=="private, no-store")return null;
  const archive=await readPrivateReply(response,signal,70000000);
  if(!exact(archive,["schema","revision","workouts","nutrition","habits"])||
     archive.schema!=="bfit-current-training-nutrition-export-v1"||!uint(archive.revision)||
     !Array.isArray(archive.workouts)||!Array.isArray(archive.nutrition?.diary?.entries)||
     !archive.habits||!await current())return null;
  // Return only display fields, never the raw device rows or private notes.
  const keys=archive.workouts.map(w=>w.key);
  if(new Set(keys).size!==keys.length||keys.some(key=>typeof key!=="string"))return null;
  const entries=archive.nutrition.diary.entries;
  const recent=entries.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10).map(({date,meal,item})=>{
   const name=item.kind==="note"?"Food note":item.kind==="recipe"?item.name:item.food?.name;
   if(typeof name!=="string"||!name.trim()||typeof meal!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("diary display");
   const portion=item.kind==="recipe"?item.servingsEaten+" servings":item.kind==="note"?"":item.qty+" "+item.unit;
   return {date,meal,name,portion};
  });
  return {revision:archive.revision,workouts:keys.length,keys,entries:entries.length,recent};
 }catch{return null;}
}

// Pull one independently replayed entry. Never store a grant, replace the
// account bundle wholesale, or choose between divergent offline edits.
export async function previewDevicePull({scope,beforeDigest,explicitNutrition,keepBoth=false,key,explicitTraining,fetcher=globalThis.fetch}){
 const workout=key!==undefined;
 if(workout?explicitTraining!==true||!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(key):explicitNutrition!==true)return null;
 if(!hash(beforeDigest)||!same(scope,await readCustomerReceiptScope({fetcher})))return null;
 const payload=workout?{operation:"mixed-workout-pull",account:scope.account,beforeDigest,key,explicitTraining}:{operation:"mixed-diary-pull",account:scope.account,beforeDigest,explicitNutrition,...keepBoth?{keepBoth:true}:{}};
 const grant=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{operation:"confirm-training",payload});
 if(!exact(grant,["status","revision","digest","afterDigest","identityRevision","consentRevision","epoch","confirmation","releaseAdmission"])||
    grant.status!==(workout?"workout-pull-ready":"diary-pull-ready")||grant.releaseAdmission!==false||!hash(grant.confirmation)||!hash(grant.digest)||
    !hash(grant.afterDigest)||grant.afterDigest===beforeDigest||!uint(grant.revision)||grant.revision<2||
    !same(scope,await readCustomerReceiptScope({fetcher})))return null;
 const {revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation}=grant;
 return {...payload,revision,digest,afterDigest,identityRevision,consentRevision,epoch,confirmation};
}
export async function receiveDeviceEntry({scope,grant,explicit,fetcher=globalThis.fetch}){
 if(explicit!==true||!grant||grant.account!==scope.account||!["mixed-workout-pull","mixed-diary-pull"].includes(grant.operation)||
    !same(scope,await readCustomerReceiptScope({fetcher})))return null;
 const response=await requestPrivateReply(fetcher,"/bfit/api/customer-service",grant);
 const keys=["account","beforeDigest","revision","digest","afterDigest","identityRevision","consentRevision","epoch"];
 if(!exact(response,["status","subject",...keys,"entry","releaseAdmission"])||response.status!==(grant.operation==="mixed-workout-pull"?"workout-entry-verified":"diary-entry-verified")||
    response.releaseAdmission!==false||response.subject!==scope.subject||keys.some(k=>response[k]!==grant[k])||
    !same(scope,await readCustomerReceiptScope({fetcher})))return null;
 return response.entry;
}

// Missing-key pull uses a separate domain; the caller still has to
// fence the exact local source and perform the existing native transaction.
const familyPullKeys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"]);
const familyMeta=["revision","digest","eventRevision","afterDigest","identityRevision","consentRevision","epoch"];
const familyVersion=v=>uint(v.revision)&&uint(v.eventRevision)&&v.eventRevision>=2&&v.eventRevision<=v.revision&&hash(v.digest)&&hash(v.afterDigest)&&uint(v.identityRevision)&&Number.isSafeInteger(v.consentRevision)&&v.consentRevision>=0&&uint(v.epoch);
export async function previewFamilyPull({scope,key,sourceRevision,sourceDigest,explicitTraining,fetcher=globalThis.fetch}={}){
 try{
  if(explicitTraining!==true||!familyPullKeys.has(key)||!uint(sourceRevision)||!hash(sourceDigest)||!same(scope,await readCustomerReceiptScope({fetcher})))return null;
  const payload={operation:"mixed-family-pull",account:scope.account,key,sourceRevision,sourceDigest,explicitTraining};
  const reply=await requestPrivateReply(fetcher,"/bfit/api/customer-service",{operation:"confirm-training",payload});
  if(!exact(reply,["status",...familyMeta,"confirmation","releaseAdmission"])||reply.status!=="family-pull-ready"||
     reply.releaseAdmission!==false||!familyVersion(reply)||!hash(reply.confirmation)||!same(scope,await readCustomerReceiptScope({fetcher})))return null;
  return {...payload,...Object.fromEntries(familyMeta.map(k=>[k,reply[k]])),confirmation:reply.confirmation};
 }catch{return null;}
}
export async function receiveFamilyEntry({scope,grant,explicit,fetcher=globalThis.fetch}={}){
 try{
  if(explicit!==true||grant?.operation!=="mixed-family-pull"||grant.account!==scope.account||!familyPullKeys.has(grant.key)||
     !familyVersion(grant)||!same(scope,await readCustomerReceiptScope({fetcher})))return null;
  const reply=await requestPrivateReply(fetcher,"/bfit/api/customer-service",grant);
  const keys=["account","key","sourceRevision","sourceDigest",...familyMeta];
  if(!exact(reply,["status","subject",...keys,"entry","releaseAdmission"])||reply.status!=="family-entry-verified"||reply.releaseAdmission!==false||
     reply.subject!==scope.subject||keys.some(k=>reply[k]!==grant[k])||!exact(reply.entry,["key","raw"])||
     reply.entry.key!==grant.key||typeof reply.entry.raw!=="string")return null;
  const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(reply.entry.raw))),v=>v.toString(16).padStart(2,"0")).join("");
  return actual===grant.afterDigest&&same(scope,await readCustomerReceiptScope({fetcher}))?reply.entry:null;
 }catch{return null;}
}

// Preserve the original food-only API.
export const previewDiaryPull=options=>previewDevicePull({...options,key:undefined});
export const receiveDiaryEntry=options=>options.grant?.operation==="mixed-diary-pull"?receiveDeviceEntry(options):Promise.resolve(null);

// Adapter for the pinned durable client. A lost acknowledgement is resolved by
// comparing the exact command at its original position in verified history.
export async function createAccountJournalTransport({scope,replayWorkspace,explicitTraining,fetcher=globalThis.fetch}){
 const requireMatch=value=>{if(!value)throw Error("Workspace needs review");};
 const check=async()=>requireMatch(scope&&same(scope,await readCustomerReceiptScope({fetcher})));
 requireMatch(explicitTraining===true&&typeof replayWorkspace==="function");
 await check();
 const {account}=scope;
 const hashValue=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,"0")).join("");
 const workspace={tenant:"fixture-bfit-personal",subject:"fixture-"+(await hashValue(["bfit-workspace-scope-v1",account,0])).slice(0,48),epoch:1};
 const send=data=>requestPrivateReply(fetcher,"/bfit/api/customer-service",data);
 let prior=[],fence=null;
 async function verified(){
  await check();
  const state=await send({operation:"journal-read",account,explicitTraining:true});
  await check();
  requireMatch(state?.status==="journal-verified"&&state.account===account&&state.releaseAdmission===false&&
   Number.isSafeInteger(state.version)&&state.version>=0&&state.version<=1000&&Array.isArray(state.commands)&&state.version===state.commands.length&&
   same(prior,state.commands.slice(0,prior.length))&&state.journalDigest===await hashValue([workspace,state.commands]));
  const current=[state.identityRevision,state.consentRevision,state.epoch];
  requireMatch(current.every(v=>Number.isSafeInteger(v)&&v>=0)&&(!fence||same(current,fence)));
  fence=current;prior=structuredClone(state.commands);
  return state;
 }
 const transport={
  async read(readDate=null){
   const state=await verified();
   const report=replayWorkspace({scope:workspace,history:state.commands,readDate});
   requireMatch(report.status==="fixture-workspace-report"&&report.version===state.version&&report.trainingAuthorized===false);
   return report;
  },
  async append(input){
   const command=structuredClone(input);
   const {status,releaseAdmission,commands,...base}=await verified();
   const receipt={scope:structuredClone(workspace),commandId:command.id,version:command.expectedVersion+1};
   if(base.version!==command.expectedVersion){
    if(same(commands[command.expectedVersion],command))return {...receipt,status:"replayed"};
    if(base.version<command.expectedVersion)throw Error("Workspace behind pending command");
    return {scope:structuredClone(workspace),commandId:command.id,status:"rejected"};
   }
   const payload={operation:"journal-append",...base,explicitTraining:true,commands:[command]};
   const grant=await send({operation:"confirm-training",payload});
   requireMatch(grant?.status==="confirmation-ready"&&grant.releaseAdmission===false&&hash(grant.confirmation));
   await check();
   const result=await send({...payload,confirmation:grant.confirmation});
   requireMatch(result?.status==="journal-committed"&&result.releaseAdmission===false&&result.version===receipt.version&&
    result.journalDigest===await hashValue([workspace,[...commands,command]]));
   await check();
   prior.push(command);
   return {...receipt,status:"applied"};
  }
 };
 const preview=async command=>{
  await check();return previewLocal(command);
 };
 const previewLocal=command=>{
  if(prior.length!==command.expectedVersion)return false;
  const checked=replayWorkspace({scope:workspace,history:prior,command});
  return checked.status==="fixture-validated"&&checked.version===prior.length+1;
 };
 // Explicit journal-only export: two independent current reads, exact
 // revision/digest and lifecycle fence, full semantic replay, no credentials.
 const exportJournal=async({explicit=false}={})=>{
  requireMatch(explicit===true);
  const first=await verified();
  const report=replayWorkspace({scope:workspace,history:first.commands});
  requireMatch(report?.status==="fixture-workspace-report"&&report.version===first.version&&report.trainingAuthorized===false);
  const second=await verified();
  requireMatch(same(first,second));
  await check();
  return {schema:"bfit-account-journal-export-v1",version:first.version,
   scope:structuredClone(workspace),journalDigest:first.journalDigest,commands:structuredClone(first.commands)};
 };
 // Read-only combined export, bound to the exact current mixed head and
 // journal. Never persist archive bytes, grants, credentials or a download URL.
 const exportCombined=async({explicitTraining=false,explicitNutrition=false,independent=false}={})=>{
  requireMatch(explicitTraining===true&&explicitNutrition===true&&typeof independent==="boolean");
  // The independent path needs no active journal read. The preview reveals
  // only verified digests and versions, not journal contents or grants.
  const preview=async()=>{
   await check();
   const p=await send({operation:"mixed-journal-export-preview",account,explicitTraining:true,explicitNutrition:true});
   await check();
   requireMatch(exact(p,["status","account","archiveDigest","identityRevision","consentRevision","epoch","revision","digest","version","journalDigest","releaseAdmission"])&&p.status==="mixed-journal-export-preview-ready"&&p.account===account&&p.releaseAdmission===false&&[p.archiveDigest,p.digest,p.journalDigest].every(hash)&&[p.identityRevision,p.consentRevision,p.epoch,p.revision,p.version].every(v=>Number.isSafeInteger(v)&&v>=0)&&p.revision>=2&&p.version<=1000);
   return p;
  };
  const read=independent?preview:verified;
  const first=await read();
  if(!independent){
   const report=replayWorkspace({scope:workspace,history:first.commands});
   requireMatch(report?.status==="fixture-workspace-report"&&report.version===first.version&&report.trainingAuthorized===false);
  }
  const request={operation:"mixed-journal-export",account,explicitTraining:true,explicitNutrition:true};
  const grant=await send({operation:"confirm-training",payload:request});
  requireMatch(exact(grant,["status","archiveDigest","identityRevision","consentRevision","epoch","confirmation","releaseAdmission"])&&grant.status==="mixed-journal-export-ready"&&grant.releaseAdmission===false&&hash(grant.archiveDigest)&&hash(grant.confirmation)&&
   ["identityRevision","consentRevision","epoch"].every(k=>grant[k]===first[k])&&(!independent||grant.archiveDigest===first.archiveDigest));
  await check();
  const signal=AbortSignal.timeout(120000);
  const response=await fetcher("/bfit/api/customer-service",{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",
   headers:{"content-type":"application/json","accept":"application/json"},signal,
   body:JSON.stringify({...request,archiveDigest:grant.archiveDigest,identityRevision:grant.identityRevision,consentRevision:grant.consentRevision,epoch:grant.epoch,confirmation:grant.confirmation})});
  requireMatch(response.headers.get("content-disposition")==='attachment; filename="bfit-current-training-journal.json"'&&response.headers.get("cache-control")==="private, no-store");
  const archive=await readPrivateReply(response,signal,7000000);
  requireMatch(exact(archive,["schema","mixedRevision","mixedDigest","rows","journal"])&&archive.schema==="bfit-current-mixed-journal-export-v1"&&
   archive.mixedRevision===first.revision&&archive.mixedDigest===first.digest&&Array.isArray(archive.rows)&&archive.rows.length>=2&&archive.rows.length<=10&&
   await hashValue(archive.rows)===first.digest&&await hashValue(archive)===grant.archiveDigest&&
   exact(archive.journal,["scope","version","journalDigest","commands"])&&same(archive.journal.scope,workspace)&&archive.journal.version===first.version&&
   archive.journal.journalDigest===first.journalDigest&&Array.isArray(archive.journal.commands)&&archive.journal.commands.length===first.version&&await hashValue([workspace,archive.journal.commands])===first.journalDigest&&(independent||same(archive.journal.commands,first.commands)));
  if(independent){const report=replayWorkspace({scope:workspace,history:archive.journal.commands});requireMatch(report?.status==="fixture-workspace-report"&&report.version===first.version&&report.trainingAuthorized===false);}
  requireMatch(same(first,await read()));
  await check();
  return archive;
 };
 return {transport,preview,previewLocal,exportJournal,exportCombined,scope:structuredClone(workspace)};
}
