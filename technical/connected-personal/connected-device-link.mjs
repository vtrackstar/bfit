// First-device linking: local backup verification, selected transfer,
// persistent minimal pending intent, independent receipt, atomic attachment.
// No backup, passphrase, unselected records or raw snapshot in the journal.
import {createBrowserGuestMigration} from "./browser-guest-migration.mjs";
import {createScopedLocalAttachment,assertDurableTrainingAttachment} from "./scoped-local-attachment.mjs";
import {createScopedNutritionAttachment,assertDurableNutritionAttachment} from "./scoped-local-nutrition-attachment.mjs";
import {inspectGuestAuthority} from "../../runtime/guest-record-authority.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const need=v=>{if(!v)throw Error("device link needs review");};
const same=(a,b)=>canonicalJson(a)===canonicalJson(b),hold=()=>({status:"review-required",releaseAdmission:false});
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
export async function callConnectedInitial(action,args={}){
 const r=await fetch("/bfit/api/connected-initial",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,args})});
 if(!r.ok)throw Error("Account transfer unavailable");return r.json();
}
export function createConnectedDeviceLink({enabled=false,indexedDBRef=globalThis.indexedDB,localStorageRef=globalThis.localStorage,scope,guestNutritionOwner=null,call=callConnectedInitial,readCurrentScope}={}){
 if(enabled!==true)return Object.freeze({preview:async()=>hold(),review:async()=>hold(),createCheckpoint:async()=>hold(),verifyCheckpoint:async()=>hold(),prepare:async()=>hold(),commit:async()=>hold(),recover:async()=>hold(),attach:async()=>hold(),readAttachment:async()=>null});
 // Pin the reviewed account scope; every later observation must match it rather than following an account switch.
 scope=structuredClone(scope);
 if(!indexedDBRef||scope?.status!=="scope-verified"||!uuid(scope.accountId)||!uuid(scope.subject)||scope.accountId===scope.subject||!Number.isSafeInteger(scope.identityRevision)||scope.identityRevision<1||scope.releaseAdmission!==false||typeof readCurrentScope!=="function"||typeof call!=="function")throw Error("verified account required");
 // Verify the current identity revision as well as account and subject before continuing.
 const observe=async()=>{need(same(scope,await readCurrentScope()));return scope;};
 const inventory=async()=>{const v=await call("inventory");need(v?.status==="initial-inventory-ready"&&same(v.scope,scope));return v;};
 const migration=createBrowserGuestMigration({enabled:true,indexedDBRef,localStorageRef,guestNutritionOwner,readDestination:async()=> (await inventory()).identity,readMigrationScope:observe,readMigrationInventory:async()=> (await inventory()).inventory});
 let ticket=null,busy=false;
 const run=async fn=>{if(busy)return hold();busy=true;try{return await fn();}catch{return hold();}finally{busy=false;}};
 const validDomain=d=>["training","nutrition"].includes(d);
 // Journal keys isolate each account, subject, identity revision and selected transfer domain.
 const key=d=>JSON.stringify([scope.accountId,scope.subject,scope.identityRevision,d]);
 // Use the existing minimal link journal transaction; a successful return follows transaction completion, not merely the get callback.
 async function store(domain,mode,decide){
  need(validDomain(domain));
  const db=await new Promise((resolve,reject)=>{const q=indexedDBRef.open("bfit-device-link-v1",1);q.onupgradeneeded=()=>q.result.createObjectStore("pending");q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("link journal blocked"));});
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction("pending",mode),st=tx.objectStore("pending"),q=st.get(key(domain));let result,error;
   tx.oncomplete=()=>resolve(structuredClone(result));tx.onabort=()=>reject(error??tx.error??Error("link journal aborted"));
   q.onsuccess=()=>{try{result=decide(q.result??null);if(mode==="readwrite"){if(result===null)st.delete(key(domain));else st.put(result,key(domain));}}catch(e){error=e;tx.abort();}};
  });}finally{db.close();}
 }
 const read=domain=>store(domain,"readonly",v=>v);
 // Bind the exact reviewed intent to scope, request and source/checkpoint/packet digests without retaining raw transferred rows.
 function checkIntent(i,domain){
  need(exact(i,["account","subject","request","identityRevision","consentRevision","epoch","sourceDigest","nextDigest","domain","checkpointDigest","packetDigest","explicit"])&&i.account===scope.accountId&&i.subject===scope.subject&&i.identityRevision===scope.identityRevision&&i.domain===domain&&uuid(i.request)&&[i.sourceDigest,i.nextDigest,i.checkpointDigest,i.packetDigest].every(hex)&&i.explicit===true&&Number.isSafeInteger(i.consentRevision)&&i.consentRevision>=0&&Number.isSafeInteger(i.epoch)&&i.epoch>=1);
 }
 const proof=async(domain)=>{
  await observe();const v=await read(domain);need(exact(v,["intent","sourceRevision","localOwner"])&&Number.isSafeInteger(v.sourceRevision)&&v.sourceRevision>=0);const i=v.intent;checkIntent(i,domain);
  // Obtain independent durable receipt evidence; a commit response alone cannot authorize local attachment.
  const receipt=await call("receipt",{domain,intent:i});
  need(receipt?.status==="receipt-verified"&&receipt.account===i.account&&receipt.subject===i.subject&&receipt.domain===domain&&receipt.request===i.request&&receipt.sourceDigest===i.sourceDigest&&receipt.checkpointDigest===i.checkpointDigest&&receipt.revision===1&&receipt.digest===i.nextDigest);
  // Recheck identity and pending intent after receipt verification to reject a changed local journal.
  await observe();need(same(v,await read(domain)));
  const common={accountId:i.account,subject:i.subject,identityRevision:i.identityRevision,request:i.request,sourceRevision:v.sourceRevision,sourceDigest:i.sourceDigest,checkpointDigest:i.checkpointDigest,backupVerified:true,releaseAdmission:false};
  return domain==="training"?{status:"initial-attachment-proof-verified",...common,trainingDigest:i.nextDigest}:{status:"initial-nutrition-attachment-proof-verified",...common,nutritionDigest:i.nextDigest,localOwner:v.localOwner};
 };
 const attachment=domain=>(domain==="training"?createScopedLocalAttachment:createScopedNutritionAttachment)({enabled:true,indexedDBRef,readScope:observe,readInitialProof:()=>proof(domain)});
 // After attachment, the existing atomic marker is sufficient local evidence
 // for subsequent sync. A current authenticated scope is still mandatory.
 async function readAttached(domain){
  try{
   await observe();need(validDomain(domain));const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");
   const tag=domain==="training"?"bfit-scoped-attachment-v1":"bfit-scoped-nutrition-attachment-v1",rows=[];
   for(const [key,raw] of o.snapshot.rows){if(!key.startsWith("bfit-fixture-receipt:"))continue;const row=JSON.parse(raw);let m;try{m=JSON.parse(row.action);}catch{continue;}if(Array.isArray(m)&&m[0]===tag)rows.push({row,m});}
   // An attachment requires one unambiguous durable marker, not merely a remembered UI success state.
   need(rows.length===1);const {row,m}=rows[0];
   need(m[1]===scope.accountId&&m[2]===scope.subject&&m[3]===scope.identityRevision);
   const a={status:domain==="training"?"local-attachment-verified":"nutrition-attachment-verified",accountId:scope.accountId,subject:scope.subject,identityRevision:scope.identityRevision,backupVerified:true,releaseAdmission:false,request:m[4],action:row.action,attachmentRevision:row.revision,...(domain==="nutrition"?{localOwner:m[9]}:{})};
   (domain==="training"?assertDurableTrainingAttachment:assertDurableNutritionAttachment)(o.snapshot,a);await observe();
   // Verify the same local authority snapshot after inspecting the attachment marker.
   const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(after.snapshot,o.snapshot));return a;
  }catch{return null;}
 }
 return Object.freeze({
  preview:()=>run(async()=>{ticket=null;await observe();return migration.preview();}),
  review:input=>run(()=>migration.review(input)),
  createCheckpoint:input=>run(()=>migration.createCheckpoint(input)),
  verifyCheckpoint:input=>run(()=>migration.verifyCheckpoint(input)),
  prepare:domain=>run(async()=>{
   // A new review cannot replace an existing attachment or unresolved transfer intent.
   ticket=null;await observe();need(validDomain(domain)&&!await readAttached(domain)&&await read(domain)===null);
   const x=await migration.selectedTransfer(domain);need(x.status==="selected-transfer-ready");const proposal=x.proposal,request=crypto.randomUUID();
   const v=await call("prepare",{domain,request,proposal});need(v?.status==="scoped-intent-reviewed");checkIntent(v.intent,domain);
   // Bind server review to the selected source and exact proposed row digest.
   need(v.intent.request===request&&v.intent.sourceDigest===proposal.sourceDigest&&v.intent.checkpointDigest===proposal.checkpointDigest&&v.intent.nextDigest===await sha256(JSON.stringify(proposal.rows)));
   ticket={domain,request,proposal,intent:structuredClone(v.intent)};return {status:"initial-device-reviewed",domain,request,rows:proposal.rows.length,releaseAdmission:false};
  }),
  commit:({request,explicit=false}={})=>run(async()=>{
   // Consume the in-memory review ticket only for the explicitly confirmed request.
   need(explicit===true&&ticket?.request===request);const t=ticket;ticket=null;await observe();
   const v=await migration.selectedTransfer(t.domain);need(v.status==="selected-transfer-ready"&&same(v.proposal,t.proposal));
   // Persist minimal pending evidence before the remote write so a lost response can be recovered without a blind retry.
   await store(t.domain,"readwrite",old=>{need(old===null);return {intent:t.intent,sourceRevision:t.proposal.sourceRevision,localOwner:t.domain==="nutrition"?guestNutritionOwner:null};});
   try{await call("commit",{domain:t.domain,request:t.request,proposal:t.proposal,intent:t.intent,confirmed:true});}catch{}
   // A missing response remains pending until independently verified, not necessarily failed.
   try{await proof(t.domain);return {status:"initial-receipt-verified",domain:t.domain,releaseAdmission:false};}catch{return {status:"initial-receipt-pending",domain:t.domain,releaseAdmission:false};}
  }),
  recover:domain=>run(async()=>{await observe();if(await readAttached(domain))return {status:"already-attached",domain,releaseAdmission:false};return attachment(domain).prepare();}),
  attach:({domain,reviewDigest,explicit=false}={})=>run(async()=>{
   need(explicit===true&&validDomain(domain));await observe();
   const result=await attachment(domain).attach({reviewDigest,explicit:true});need(result.status===(domain==="nutrition"?"nutrition-attachment-readback-verified":"attachment-readback-verified"));
   // Remove the pending journal only after durable local attachment readback.
   need(await readAttached(domain));await store(domain,"readwrite",()=>null);
   return {status:"device-linked",domain,releaseAdmission:false};
  }),
  readAttachment:readAttached
 });
}
