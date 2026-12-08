// Private recovery observation and reconciliation adapter for intercepted HTTPS.
// No source or destination record writes, no automatic merge or activation.
// Cross-origin evidence is explicitly carried by the rehearsal caller, not
// authenticated or a live connection to the old origin.
import {reviewTransferPlan} from "./portable-transfer-contract.mjs";
import {reconcileProtectedEvidence} from "./protected-evidence-reconciliation.mjs";
import {createLegacyExportReview} from "./legacy-export-review.mjs";
import {makeBackup,parseBackup,reviewNativeBackup} from "./local-record-backup.fixture.mjs";
import {inspectFixture} from "./common-transaction.fixture.mjs";
const DRAFT_DB="bfit-local-public-rehearsal-unconfirmed-v1",DRAFT_STORE="drafts";
const sha=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");
const deny=(reason)=>({status:"conflict-review-required",reasons:[reason],trainingAuthorized:false,restoreAuthorized:false,writeAuthorized:false,deploy:false,legacyWriterExclusionProven:false,completeHistoryProven:false,requiresAuthorityQualification:true,requiresNativeSafetyReview:true});
function at(plan,side){
 return reviewTransferPlan(plan).status!=="blocked"&&globalThis.isSecureContext===true&&location.origin===plan[side].origin&&location.pathname.startsWith(plan[side].basePath)&&!/[\\%]/.test(location.pathname);
}
// Unlike the existing draft adapter's read(), this uses a readonly transaction
// and aborts initial upgrade. An absent database is an observed absence only.
// Unavailable, blocked or incompatible storage is unknown, not empty.
export async function observeDraftState(idb){
 try{
  const db=await new Promise((resolve,reject)=>{
   const request=idb.open(DRAFT_DB);let absent=false,blocked=false;
   request.onupgradeneeded=event=>{absent=event.oldVersion===0;try{request.transaction.abort();}catch{}};
   request.onblocked=()=>{blocked=true;reject(Error("Draft storage blocked"));};
   request.onerror=()=>absent&&!blocked?resolve(null):reject(request.error);
   request.onsuccess=()=>{if(blocked||absent){request.result.close();reject(Error("Unexpected draft open"));}else resolve(request.result);};
  });
  if(!db)return "observed-none";
  try{
   if(db.version!==1||db.objectStoreNames.length!==1||!db.objectStoreNames.contains(DRAFT_STORE))return "unknown";
   return await new Promise((resolve,reject)=>{
    const tx=db.transaction(DRAFT_STORE,"readonly"),r=tx.objectStore(DRAFT_STORE).count();let value;
    r.onsuccess=()=>{value=r.result;};tx.onabort=()=>reject(tx.error);tx.oncomplete=()=>resolve(Number.isSafeInteger(value)&&value>=0?value?"pending":"observed-none":"unknown");
   });
  }finally{db.close();}
 }catch{return "unknown";}
}
async function legacySummary(storage){
 const review=await createLegacyExportReview(storage).review();
 if(!["export-review-ready","no-supported-records"].includes(review.status)||!/^[a-f0-9]{64}$/.test(review.sourceDigest||""))throw Error("Source observation unavailable");
 return review;
}
export async function captureRecoveryObservation(idb,storage,plan,{sourceKind,confirmed=false}={}){
 if(confirmed!==true||!at(plan,"source")||!["legacy","transactional"].includes(sourceKind))throw Error("Explicit source observation required");
 const first=await legacySummary(storage);
 // The website's older storage does not prove absence of unconfirmed actions.
 const draftState=sourceKind==="transactional"?await observeDraftState(idb):"unknown";
 let raw;
 if(sourceKind==="legacy"){
  const api=createLegacyExportReview(storage),review=await api.review();
  if(review.sourceDigest!==first.sourceDigest)throw Error("Source changed");
  raw=await api.exportReviewed({confirmed:true,review});
 }else raw=await makeBackup(idb);
 const fileDigest=await sha(raw);
 const second=await legacySummary(storage);
 const again=sourceKind==="transactional"?await makeBackup(idb):raw;
 const lastDraft=sourceKind==="transactional"?await observeDraftState(idb):"unknown";
 const last=await legacySummary(storage);
 if(first.sourceDigest!==second.sourceDigest||second.sourceDigest!==last.sourceDigest||raw!==again||draftState!==lastDraft)throw Error("Source changed during observation");
 return {version:1,plan:structuredClone(plan),sourceKind,raw,fileDigest,sourceObservation:await sha(JSON.stringify([first.sourceDigest,fileDigest,draftState])),draftState};
}
const observationKeys=["version","plan","sourceKind","raw","fileDigest","sourceObservation","draftState"];
async function parseObservation(idb,plan,o){
 if(!o||Object.keys(o).length!==observationKeys.length||!observationKeys.every(k=>Object.hasOwn(o,k))||o.version!==1||JSON.stringify(o.plan)!==JSON.stringify(plan)||!["legacy","transactional"].includes(o.sourceKind)||typeof o.raw!=="string"||o.raw.length>32*1024*1024||!["observed-none","pending","unknown"].includes(o.draftState)||!/^[a-f0-9]{64}$/.test(o.sourceObservation||"")||await sha(o.raw)!==o.fileDigest)throw Error("Observation mismatch");
 const f=new Blob([o.raw]),parsed=await parseBackup(f),native=await reviewNativeBackup(idb,f);
 if(parsed.digest!==native.digest||native.disposition==="invalid-native-evidence")throw Error("Native evidence invalid");
 return parsed.snapshot;
}
export async function reviewProtectedRecovery(idb,plan,original,latest){
 try{
  if(!at(plan,"destination")||original?.sourceKind!==latest?.sourceKind)return deny("endpoint-or-source-kind-mismatch");
  const a=await parseObservation(idb,plan,original),b=await parseObservation(idb,plan,latest);
  const d=await inspectFixture(idb),draft=await observeDraftState(idb),again=await inspectFixture(idb),draftAgain=await observeDraftState(idb);
  if(d.status!=="quarantined"||again.status!=="quarantined"||JSON.stringify(d)!==JSON.stringify(again)||draft!==draftAgain)return deny("destination-protection-unavailable-or-changed");
  const states=[original.draftState,latest.draftState,draft,draftAgain],draftState=states.includes("pending")?"pending":states.includes("unknown")?"unknown":"observed-none";
  return {...reconcileProtectedEvidence({original:a,latest:b,destination:d.snapshot,sourceKind:original.sourceKind,sourceObservation:original.sourceObservation,latestObservation:latest.sourceObservation,draftState}),nativeEvidenceReviewed:true,observedDraftState:draftState,sourceObservationAuthenticated:false};
 }catch{return deny("parsed-native-evidence-unavailable-or-invalid");}
}
