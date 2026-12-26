import {scopeEpochFields,validIntentEpoch,matchingReceiptEpoch,readCurrentLocalConsent,scopedLocalAction} from "./scoped-local-consent.mjs";
// Private, default-off receipt-only recovery candidate. Reuses historical
// outbox DB/store/account slot; incompatible old entries are held, never reset.
// No raw records, auth tokens, confirmation grants, transport or local apply.
// Retirement is a separate domain-specific opt-in action after exact durable
// authority marker and independent receipt verification. No automatic resend.
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,"0")).join("");
const need=v=>{if(!v)throw Error("receipt held");};
const flags=()=>({uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false});
const hold=()=>({status:"review-required",...flags()});
const keys=["account","subject","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","domain","baseDigest","baseRevision","historyProofDigest","localDigest","explicit"];
function normalize(v,subject,account){
 need(exact(v,[...keys,...scopeEpochFields(v??{})])&&validIntentEpoch(v)&&v.subject===subject&&v.account===account&&uid(v.request)&&["identityRevision","consentRevision","epoch","baseRevision"].every(k=>uint(v[k]))&&v.identityRevision>=1&&v.epoch>=1&&v.baseRevision>=1&&v.baseRevision<=63&&["sourceDigest","nextDigest","baseDigest","historyProofDigest","localDigest"].every(k=>hex(v[k]))&&v.nextDigest!==v.baseDigest&&["training","nutrition"].includes(v.domain)&&v.explicit===true);
 return Object.fromEntries([...keys.filter(k=>k!=="explicit"),...scopeEpochFields(v),"explicit"].map(k=>[k,v[k]]));
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function validReceipt(r,i){
 return exact(r,["status","subject","account","domain","request","sourceDigest","baseDigest","revision","digest","uploadAuthorized","releaseAdmission",...scopeEpochFields(i)])&&matchingReceiptEpoch(r,i)&&r.status==="receipt-verified"&&r.subject===i.subject&&r.account===i.account&&r.domain===i.domain&&r.request===i.request&&r.sourceDigest===i.sourceDigest&&r.baseDigest===i.baseDigest&&r.revision===i.baseRevision+1&&r.digest===i.nextDigest&&r.uploadAuthorized===false&&r.releaseAdmission===false;
}
export function createScopedReceiptOutbox({enabled=false,subject,account,indexedDBRef=globalThis.indexedDB,readScope,readReceipt,readConsent,readAttachment,readNutritionAttachment,retirementEnabled=false,nutritionRetirementEnabled=false}={}){
 if(enabled!==true)return Object.freeze({inspect:async()=>hold(),reserveNew:async()=>hold(),recover:async()=>hold(),retire:async()=>hold(),readPending:async()=>null});
 if(!uid(subject)||!uid(account)||subject===account||!indexedDBRef||![readScope,readReceipt].every(x=>typeof x==="function"))throw Error("private receipt configuration");
 const key=JSON.stringify([subject,account]);
 const verifyLocal=retirementEnabled===true?async(i,s)=>{const {createLocalTrainingCheckpointVerifier}=await import("./scoped-local-checkpoint.mjs");return createLocalTrainingCheckpointVerifier({indexedDBRef,readAttachment})(i,s);}:null;
 const verifyNutrition=nutritionRetirementEnabled===true?async(i,s)=>{const {createLocalNutritionCheckpointVerifier}=await import("./scoped-local-checkpoint.mjs");return createLocalNutritionCheckpointVerifier({indexedDBRef,readNutritionAttachment})(i,s);}:null;
 const scope=async()=>{const s=structuredClone(await readScope());need(exact(s,["status","subject","accountId","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&s.subject===subject&&s.accountId===account&&uint(s.identityRevision)&&s.identityRevision>=1&&s.releaseAdmission===false);return s;};
 async function open(){
  return new Promise((resolve,reject)=>{
   const q=indexedDBRef.open("bfit-private-receipt-candidate-v1",1);let blocked=false;
   q.onupgradeneeded=()=>{if(blocked){q.transaction.abort();return;}q.result.createObjectStore("pending");};
   q.onblocked=()=>{blocked=true;reject(Error("outbox unavailable"));};
   q.onerror=()=>reject(q.error);
   q.onsuccess=()=>{if(blocked){q.result.close();return;}resolve(q.result);};
  });
 }
 async function transact(mode,action){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction("pending",mode),store=tx.objectStore("pending"),q=store.get(key);let result,error;
   tx.oncomplete=()=>resolve(structuredClone(result));tx.onabort=()=>reject(error??tx.error??Error("outbox aborted"));
   q.onsuccess=()=>{try{
    const old=q.result??null;
    if(old!==null){need(exact(old,["schema","intent","receipt"])&&old.schema==="bfit-scoped-receipt-v1"&&same(old.intent,normalize(old.intent,subject,account))&&(old.receipt===null||validReceipt(old.receipt,old.intent)));}
    result=action(old);
    if(mode==="readwrite"){if(result===null)store.delete(key);else store.put(result,key);}
   }catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 const read=()=>transact("readonly",v=>v);
 const verifyIntent=async i=>need(i.sourceDigest===await hash(JSON.stringify(["bfit-scoped-update-source-v1",i.historyProofDigest,i.localDigest])));
 const current=async(i,s)=>{await verifyIntent(i);need(i.identityRevision===s.identityRevision);return readCurrentLocalConsent(readConsent,s,i);};
 const unchanged=async(i,s,c)=>{need(same(s,await scope())&&same(c,await current(i,s)));};
 const visible=(v)=>v===null?{status:"empty",...flags()}:{status:v.receipt?"receipt-verified-awaiting-local-apply":"receipt-pending",domain:v.intent.domain,request:v.intent.request,revision:v.intent.baseRevision+1,digest:v.intent.nextDigest,...flags()};
 return Object.freeze({
  // Private consumer only: do not expose this method to a public UI.
  async readPending(){
   try{const s=await scope(),v=await read();if(v){const c=await current(v.intent,s);await unchanged(v.intent,s,c);}else need(same(s,await scope()));return v;}catch{return null;}
  },
  async retire({request,explicit=false}={}){
   try{
    need(explicit===true&&uid(request));const s=await scope(),v=await read();
    need(v?.receipt&&v.intent.request===request&&v.intent.identityRevision===s.identityRevision);
    const verify=v.intent.domain==="training"?verifyLocal:v.intent.domain==="nutrition"?verifyNutrition:null;need(verify);
    const c=await current(v.intent,s);
    const r=structuredClone(await readReceipt(structuredClone(v.intent)));
    need(validReceipt(r,v.intent)&&same(r,v.receipt));await unchanged(v.intent,s,c);
    const p=await verify(v.intent,s);need(p?.status==="local-checkpoint-verified"&&same(s,await scope()));
    const again=await verify(v.intent,s);need(same(p,again));await unchanged(v.intent,s,c);
    // Cross-database transaction is NOT atomic. The existing authority marker
    // was committed first and is never deleted. Only the exact pending slot
    // can be retired; a concurrent replacement must survive.
    await transact("readwrite",old=>{need(same(old,v));return null;});
    await unchanged(v.intent,s,c);
    return {status:"receipt-retired",request,checkpoint:{accountId:p.accountId,subject:p.subject,domain:p.domain,revision:p.revision,digest:p.digest},...flags()};
   }catch{return hold();}
  },
  async inspect(){
   try{const s=await scope(),v=await read();if(v){const c=await current(v.intent,s);await unchanged(v.intent,s,c);}else need(same(s,await scope()));return visible(v);}catch{return hold();}
  },
  async reserveNew(intent,explicit=false){
   try{
    need(explicit===true);const i=normalize(structuredClone(intent),subject,account);await verifyIntent(i);
    const s=await scope(),c=await current(i,s);await unchanged(i,s,c);
    const v=await transact("readwrite",old=>{need(old===null);return {schema:"bfit-scoped-receipt-v1",intent:i,receipt:null};});
    await unchanged(i,s,c);return {status:"reserved-for-single-attempt",domain:v.intent.domain,request:v.intent.request,...flags()};
   }catch{return hold();}
  },
  async recover(){
   try{
    const s=await scope(),v=await read();need(same(s,await scope()));
    if(v===null)return visible(v);
    const c=await current(v.intent,s);
    // Only an independently authenticated receipt-only reader is injected.
    // Neither an ack nor an absent receipt is permission to resend.
    const r=structuredClone(await readReceipt(structuredClone(v.intent)));
    need(validReceipt(r,v.intent));await unchanged(v.intent,s,c);
    const saved=await transact("readwrite",old=>{need(old&&same(old.intent,v.intent));return {...old,receipt:old.receipt??r};});
    await unchanged(v.intent,s,c);return visible(saved);
   }catch{return hold();}
  }
 });
}
