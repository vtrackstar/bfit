// Read-only mixed-history integrity candidate, not a restoration or write path.
// Use the existing strict parser and workout canonicalizer. No provider calls.
import {canonical,strict,sha,digest} from "./customer-edge-native-replay.mjs";
const enc=new TextEncoder(),prefix="bfit-nutrition-v1:";
const uid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const need=v=>{if(!v)throw Error("mixed integrity review held");};
const fields=(v,k)=>need(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x)));
export function canonicalMixed(rows,subject){
 need(uid(subject)&&Array.isArray(rows)&&rows.length>=2&&rows.length<=10);
 let prev="",food=0;const workouts=[];
 for(const row of rows){
  need(Array.isArray(row)&&row.length===2&&row.every(v=>typeof v==="string")&&row[0]>prev);
  const [key,raw]=row;prev=key;
  if(key.startsWith(prefix)){
   need(++food===1&&key===prefix+subject&&enc.encode(raw).length<=2000000);
   const v=strict(raw);fields(v,["schema","owner","revision","nutrition","habits"]);
   need(v.schema===1&&v.owner===subject&&Number.isSafeInteger(v.revision)&&v.revision>=0&&v.nutrition?.owner===subject&&[1,2].includes(v.nutrition.schema)&&v.habits&&typeof v.habits==="object"&&!Array.isArray(v.habits));
  }else workouts.push(row);
 }
 need(food===1);canonical(workouts);
 const raw=JSON.stringify(rows);need(enc.encode(raw).length<=2400000);return raw;
}
// Revision one only until recurring mixed event domains are qualified.
// Trusted subject, digest and source digest must come from the existing
// session/receipt authority, not from a client or the packet being reviewed.
export async function reviewInitialMixedHistory({subject,packet,trustedDigest,trustedSourceDigest,trustedRequest}={}){
 const hold={status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 try{
  need(uid(subject)&&uid(trustedRequest)&&digest(trustedDigest)&&digest(trustedSourceDigest));
  // Own the observed packet before asynchronous digest checks.
  packet=structuredClone(packet);
  fields(packet,["status","head","anchors","events","initialReceipt","releaseAdmission"]);
  need(packet.status==="snapshot-ready"&&packet.releaseAdmission===false);
  const h=packet.head;fields(h,["revision","generation","digest"]);need(h.revision===1&&h.generation===0&&h.digest===trustedDigest);
  need(Array.isArray(packet.anchors)&&packet.anchors.length===1&&Array.isArray(packet.events)&&packet.events.length===0);
  const a=packet.anchors[0];fields(a,["revision","digest","body"]);need(a.revision===1&&a.digest===trustedDigest);
  const b=a.body;fields(b,["domain","revision","digest","sourceDigest","rows"]);
  need(b.domain==="customer-mixed-initial-v1"&&b.revision===1&&b.digest===trustedDigest&&b.sourceDigest===trustedSourceDigest);
  const raw=canonicalMixed(b.rows,subject);need(await sha(raw)===trustedDigest);
  const r=packet.initialReceipt;fields(r,["revision","intent","fingerprint","digest"]);
  need(r.revision===1&&r.intent==="customer-mixed-link-v1:"+trustedRequest&&digest(r.fingerprint)&&r.digest===trustedDigest);
  return {status:"mixed-initial-history-integrity-verified",revision:1,digest:trustedDigest,recordCount:b.rows.length,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold;}
}

// Recurring diary additions and new native family events. The independently trusted initial receipt and
// current head bind exact history; semantic replay remains a separate gate.
export async function reviewRecurringMixedHistory({subject,packet,trustedRevision,trustedDigest,trustedInitialDigest,trustedSourceDigest,trustedRequest,onVerifiedRows}={}){
 const hold={status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 try{
  need(uid(subject)&&uid(trustedRequest)&&[trustedDigest,trustedInitialDigest,trustedSourceDigest].every(digest));
  // Own the observed packet before asynchronous digest checks.
  packet=structuredClone(packet);
  fields(packet,["status","head","anchors","events","initialReceipt","releaseAdmission"]);
  need(packet.status==="snapshot-ready"&&packet.releaseAdmission===false&&enc.encode(JSON.stringify(packet)).length<=10485760);
  const h=packet.head;fields(h,["revision","generation","digest"]);
  need(Number.isSafeInteger(trustedRevision)&&trustedRevision>=2&&trustedRevision<=1025&&h.revision===trustedRevision&&h.generation===0&&h.digest===trustedDigest);
  need(Array.isArray(packet.anchors)&&packet.anchors.length===1+Math.floor((trustedRevision-1)/16)&&Array.isArray(packet.events)&&packet.events.length===trustedRevision-1);
  const anchors=new Map();
  for(const a of packet.anchors){fields(a,["revision","digest","body"]);need(Number.isSafeInteger(a.revision)&&a.revision>=1&&a.revision<=trustedRevision&&(a.revision-1)%16===0&&!anchors.has(a.revision)&&digest(a.digest));anchors.set(a.revision,a);}
  const initial=anchors.get(1);
  const reviewed=await reviewInitialMixedHistory({subject,packet:{status:"snapshot-ready",head:{revision:1,generation:0,digest:trustedInitialDigest},anchors:[initial],events:[],initialReceipt:packet.initialReceipt,releaseAdmission:false},trustedDigest:trustedInitialDigest,trustedSourceDigest,trustedRequest});
  need(reviewed.status==="mixed-initial-history-integrity-verified");
  const rows=new Map(initial.body.rows),key=prefix+subject,seen=new Set();let current=trustedInitialDigest;
  for(let i=0;i<packet.events.length;i++){
   const e=packet.events[i],r=i+2,b=e.body;
   fields(e,["revision","intent","base_digest","next_digest","fingerprint","body"]);
   need(e.revision===r&&e.base_digest===current&&digest(e.next_digest)&&digest(e.fingerprint)&&typeof e.intent==="string"&&e.intent.startsWith("customer-mixed-diary-append-v1:")&&uid(e.intent.slice("customer-mixed-diary-append-v1:".length))&&!seen.has(e.intent));seen.add(e.intent);
   if(b?.domain==="customer-mixed-workout-edit-v1"){
    fields(b,["domain","revision","key","oldBlobDigest","newBlobDigest","newRaw","sourceDigest"]);
    need(b.revision===r&&["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(b.key)&&rows.has(b.key)&&
     typeof b.newRaw==="string"&&digest(b.sourceDigest)&&await sha(rows.get(b.key))===b.oldBlobDigest&&await sha(b.newRaw)===b.newBlobDigest);
    const previous=strict(rows.get(b.key)).history,next=strict(b.newRaw).history;
    need(Array.isArray(previous)&&Array.isArray(next)&&next.length===previous.length+1&&
     JSON.stringify(next.slice(0,-1))===JSON.stringify(previous)&&next.at(-1)?.pain==="no"&&next.at(-1)?.changed===false&&next.at(-1)?.recovery==="ready");
    rows.set(b.key,b.newRaw);
   }else if(b?.domain==="customer-mixed-family-addition-v1"){
    fields(b,["domain","revision","key","newBlobDigest","newRaw","sourceDigest"]);
    need(b.revision===r&&typeof b.key==="string"&&b.key!==key&&!rows.has(b.key)&&typeof b.newRaw==="string"&&digest(b.sourceDigest)&&await sha(b.newRaw)===b.newBlobDigest);
    rows.set(b.key,b.newRaw);
   }else{
   fields(b,["domain","revision","key","oldBlobDigest","newBlobDigest","newRaw","sourceDigest"]);
   need(b.domain==="customer-mixed-diary-addition-v1"&&b.revision===r&&b.key===key&&digest(b.sourceDigest)&&typeof b.newRaw==="string"&&await sha(rows.get(key))===b.oldBlobDigest&&await sha(b.newRaw)===b.newBlobDigest);
   const old=strict(rows.get(key)),next=strict(b.newRaw);
   const prior=old.nutrition.diary,after=next.nutrition.diary;
   need(next.revision===old.revision+1&&after.revision===prior.revision+1&&after.entries.length===prior.entries.length+1&&JSON.stringify(after.entries.slice(0,-1))===JSON.stringify(prior.entries));
   const untouched=structuredClone(next);untouched.revision=old.revision;untouched.nutrition.diary.revision=prior.revision;untouched.nutrition.diary.entries=prior.entries;
   need(JSON.stringify(untouched)===JSON.stringify(old));
    rows.set(key,b.newRaw);
   }
   const ordered=[...rows].sort(([a],[b])=>a<b?-1:a>b?1:0),raw=canonicalMixed(ordered,subject);
   current=await sha(raw);need(current===e.next_digest&&current!==e.base_digest);
   if((r-1)%16===0){const a=anchors.get(r);fields(a.body,["revision","digest","rows"]);need(a.digest===current&&a.body.revision===r&&a.body.digest===current&&canonicalMixed(a.body.rows,subject)===raw);}
  }
  need(current===trustedDigest);
  // Private in-process handoff only, after all anchors and events verify.
  if(typeof onVerifiedRows==="function")onVerifiedRows([...rows].sort(([a],[b])=>a<b?-1:a>b?1:0));
  return {status:"mixed-recurring-history-integrity-verified",revision:trustedRevision,digest:trustedDigest,recordCount:rows.size,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold;}
}

// Restricted reader boundary for revision-one recovery. The trusted
// transaction adapter supplies the authenticated subject/account and fixed
// SQL readers; these inputs are not an authentication mechanism. Nothing
// here grants a role, publishes a route, applies rows or authorizes writes.
function initialIntent(intent,account){
 fields(intent,["operation","account","request","sourceDigest","nextDigest"]);
 need(uid(account)&&intent.account===account&&intent.operation==="mixed-initial-receipt"&&uid(intent.request)&&digest(intent.sourceDigest)&&digest(intent.nextDigest));
 return structuredClone(intent);
}
const recoveryHold=()=>({status:"review-required",releaseAdmission:false});
export function bindMixedInitialReceipt({account,intent,receipt}={}){
 try{
  const i=initialIntent(intent,account);
  fields(receipt,["status","revision","digest","releaseAdmission"]);
  need(receipt.status==="receipt-verified"&&receipt.revision===1&&receipt.digest===i.nextDigest&&receipt.releaseAdmission===false);
  // The receipt reader must have used the exact request and source digest.
  // Do not use this helper with a native receipt or an untrusted HTTP body.
  return {status:"receipt-verified",operation:i.operation,account:i.account,request:i.request,sourceDigest:i.sourceDigest,revision:1,digest:i.nextDigest,releaseAdmission:false};
 }catch{return recoveryHold();}
}
export async function reviewMixedInitialReadback({subject,account,intent,readHead,readSnapshot}={}){
 try{
  need(uid(subject)&&uid(account)&&subject!==account&&typeof readHead==="function"&&typeof readSnapshot==="function");
  const i=initialIntent(intent,account);
  const valid=h=>{
   fields(h,["status","revision","generation","digest","releaseAdmission"]);
   need(h.status==="head-verified"&&h.revision===1&&h.generation===0&&h.digest===i.nextDigest&&h.releaseAdmission===false);
  };
  const first=structuredClone(await readHead(account));valid(first);
  const packet=await readSnapshot(account,first.revision,first.digest);
  need(packet&&enc.encode(JSON.stringify(packet)).length<=10485760);
  const proof=await reviewInitialMixedHistory({subject,packet,trustedDigest:first.digest,trustedSourceDigest:i.sourceDigest,trustedRequest:i.request});
  need(proof.status==="mixed-initial-history-integrity-verified"&&proof.revision===1&&proof.digest===i.nextDigest&&proof.releaseAdmission===false);
  const after=await readHead(account);valid(after);
  return {subject,account,operation:i.operation,request:i.request,sourceDigest:i.sourceDigest,revision:1,digest:first.digest};
 }catch{return recoveryHold();}
}

// Recurring-history readback for an independently trusted current head and
// original mixed-link binding. This is an integrity prerequisite for later
// synchronization, not semantic approval, a receipt retirement decision,
// a device apply operation, or a new database/HTTP capability.
export async function reviewRecurringMixedReadback({subject,account,initial,expectedHead,readHead,readSnapshot,onVerifiedRows}={}){
 const hold={status:"review-required",restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 try{
  need(uid(subject)&&uid(account)&&subject!==account&&typeof readHead==="function"&&typeof readSnapshot==="function");
  const i=initialIntent(initial,account),expected=structuredClone(expectedHead);
  fields(expected,["revision","generation","digest"]);
  need(Number.isSafeInteger(expected.revision)&&expected.revision>=2&&expected.revision<=1025&&expected.generation===0&&digest(expected.digest));
  const check=h=>{
   fields(h,["status","revision","generation","digest","releaseAdmission"]);
   need(h.status==="head-verified"&&h.revision===expected.revision&&h.generation===expected.generation&&h.digest===expected.digest&&h.releaseAdmission===false);
  };
  const first=structuredClone(await readHead(account));check(first);
  const packet=structuredClone(await readSnapshot(account,first.revision,first.digest));
  need(packet&&enc.encode(JSON.stringify(packet)).length<=10485760);
  let rows;
  const proof=await reviewRecurringMixedHistory({subject,packet,trustedRevision:expected.revision,trustedDigest:expected.digest,trustedInitialDigest:i.nextDigest,trustedSourceDigest:i.sourceDigest,trustedRequest:i.request,
   onVerifiedRows:typeof onVerifiedRows==="function"?value=>{rows=structuredClone(value);}:undefined});
  need(proof.status==="mixed-recurring-history-integrity-verified"&&proof.revision===expected.revision&&proof.digest===expected.digest&&proof.semanticVerified===false&&proof.releaseAdmission===false);
  const after=structuredClone(await readHead(account));check(after);
  if(typeof onVerifiedRows==="function"){
   need(Array.isArray(rows)&&rows.length===proof.recordCount&&await sha(canonicalMixed(rows,subject))===expected.digest);
   onVerifiedRows(structuredClone(rows));
  }
  return {status:"mixed-recurring-readback-verified",subject,account,revision:expected.revision,generation:0,digest:expected.digest,recordCount:proof.recordCount,semanticVerified:false,restoreAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold;}
}


// Internal candidate for one original new-family event, not an archive or
// device apply authority. A later edit must be delivered by its own verified
// transition; do not replace the original addition with the current row.
// The caller supplies independent restricted head/snapshot readers and the
// original receipt. A separate native semantic check, current consent,
// one-use grant and local missing-key transaction remain required.
export async function reviewMixedFamilyDelivery({subject,account,initial,expectedHead,key,readHead,readSnapshot}={}){
 const hold={status:"review-required",applyAuthorized:false,releaseAdmission:false};
 try{
  canonical([[key,"{}"]]); // existing exact native family allowlist
  let observed;
  const proof=await reviewRecurringMixedReadback({subject,account,initial,expectedHead,readHead,
   readSnapshot:async(a,r,d)=>{
    observed=structuredClone(await readSnapshot(a,r,d));
    return observed;
   }});
  need(proof.status==="mixed-recurring-readback-verified"&&proof.subject===subject&&proof.account===account);
  const first=observed.anchors.find(a=>a.revision===1);
  need(first&&!new Map(first.body.rows).has(key));
  const additions=observed.events.filter(e=>e.body.domain==="customer-mixed-family-addition-v1"&&e.body.key===key);
  need(additions.length===1);
  const event=additions[0],b=event.body;
  need(b.revision===event.revision&&digest(b.newBlobDigest)&&digest(b.sourceDigest)&&await sha(b.newRaw)===b.newBlobDigest);
  canonical([[key,b.newRaw]]);
  return {status:"mixed-family-delivery-reviewed",account,subject,revision:proof.revision,digest:proof.digest,key,
   eventRevision:event.revision,afterDigest:b.newBlobDigest,sourceDigest:b.sourceDigest,raw:b.newRaw,
   applyAuthorized:false,releaseAdmission:false};
 }catch{return hold;}
}
