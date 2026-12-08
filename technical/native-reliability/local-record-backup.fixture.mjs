// Loopback-only evidence envelope. Checksum is corruption detection, never identity, authenticity or clearance.
import {exportFixture,inspectFixture,validateFixtureSnapshot,stageQuarantinedFixture} from "./common-transaction.fixture.mjs";
const LIMIT=32*1024*1024;
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const hex=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
const origin=()=>{if(location.origin!=="http://127.0.0.1:8765")throw Error("Local diagnostic only");};
// Public-local evidence accepts only existing native receipt families. This is
// structural screening, not action replay, content authenticity or clearance.
const localMethods=new Set(["create","begin","logSet","finish","applyReassessment","startMicro","resumeAfterReferral","returnBeforeEnrollment","startAttempt","recordAttempt","chooseEasierAfterAttempt","applyAdjustment","acknowledgeReview","resumeVoluntary","applySchedule","startComparison","recordComparison","applyTransition","abandonCheck","applySupportDose","intake","plan","start","pause","log","recover","reviewAttempt","reentry","acknowledgeSafety","returnAfterConcern"]);
const snapshotMethods=new Set(["snapshot-workout","snapshot-draft","snapshot-assessment","snapshot-reassessment","snapshot-safety-return","snapshot-milestone","snapshot-singles"]);
function snapshotCheck(s){
 validateFixtureSnapshot(s);
 const revisions=new Set();
 // No paid/coaching/video diagnostic records in the local-first backup.
 for(const [k,v] of s.rows){
  if(!(/^(bfit-safety-v1:|bfit-fixture-receipt:)/.test(k)||["bfit-first-pistol-squat-v1","bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-5k-dev-v1","bfit-fixture-5k-attempt","bfit-fixture-cutover-baseline-v1"].includes(k)))throw Error("Non-local record");
  const record=JSON.parse(v); // structural check only; native domain validation remains mandatory for any restore.
  if(!record||typeof record!=="object"||Array.isArray(record))throw Error("Invalid local record shape");
  if(k==="bfit-fixture-cutover-baseline-v1"&&(!exact(record,["version","sha256"])||record.version!==1||!/^[a-f0-9]{64}$/.test(record.sha256)))throw Error("Invalid legacy baseline evidence");
  if(k.startsWith("bfit-fixture-receipt:")){
   const id=k.slice("bfit-fixture-receipt:".length);
   if(!exact(record,["id","action","revision"])||!/^[a-f0-9-]{36}$/.test(id)||record.id!==id||typeof record.action!=="string"||record.action.length>32000||!Number.isSafeInteger(record.revision)||record.revision<1||record.revision>s.revision||revisions.has(record.revision))throw Error("Invalid local action receipt");
   revisions.add(record.revision);
   const action=JSON.parse(record.action);
   if(!action||typeof action!=="object"||Array.isArray(action)||JSON.stringify(action)!==record.action||!(localMethods.has(action.method)||snapshotMethods.has(action.method)&&["first-push-up","first-pull-up"].includes(action.guide)))throw Error("Invalid local receipt action");
  }
 }
 return s;
}
function payload(s){return {kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot:s};}
export async function makeBackup(idb){
 origin();
 const e=await exportFixture(idb,true),p=payload(snapshotCheck(e.snapshot)),raw=JSON.stringify(p);
 if(new TextEncoder().encode(raw).length>LIMIT-256)throw Error("Evidence exceeds local review limit");
 return JSON.stringify({payload:p,sha256:await hex(raw)});
}
async function parseBackup(file){
 origin();
 if(!(file instanceof Blob)||file.size<1||file.size>LIMIT)throw Error("Backup size unsupported");
 // Blob.text silently replaces malformed UTF-8 and strips a BOM. Require
 // exact canonical bytes before checksum review; never normalize input.
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer()),e=JSON.parse(raw);
 if(!exact(e,["payload","sha256"])||!/^[a-f0-9]{64}$/.test(e.sha256||"")||JSON.stringify(e)!==raw)throw Error("Invalid evidence envelope");
 const p=e.payload;
 if(!exact(p,["kind","version","trainingAuthorized","restoreAuthorized","snapshot"])||p.kind!=="bfit-local-fixture-evidence"||p.version!==1||p.trainingAuthorized!==false||p.restoreAuthorized!==false)throw Error("Unsupported evidence");
 if(await hex(JSON.stringify(p))!==e.sha256)throw Error("Evidence checksum mismatch");
 return {snapshot:snapshotCheck(p.snapshot),digest:e.sha256};
}
export async function reviewBackup(idb,file){
 const {snapshot:s,digest}=await parseBackup(file),current=await inspectFixture(idb);
 const same=current.snapshot!==null&&JSON.stringify(current.snapshot)===JSON.stringify(s);
 const nativeKeys=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"];
 const nativeRecordCount=s.rows.filter(([k])=>nativeKeys.includes(k)).length;
 return {status:same?"identical":current.status==="missing"?"destination-missing":current.status==="ready"?"different":"destination-needs-review",digest,revision:s.revision,recordCount:s.rows.length,nativeRecordCount,containsAttemptMarker:s.rows.some(([k])=>k==="bfit-fixture-5k-attempt"),receiptCount:s.rows.filter(([k])=>k.startsWith("bfit-fixture-receipt:")).length,completeHistoryProven:false,nativeValidationVerified:false,containsSafetyRecords:s.rows.some(([k])=>k.startsWith("bfit-safety-v1:")),quarantined:s.quarantined,restoreAuthorized:false,trainingAuthorized:false};
}
// Explicit native review is a separate, lazy operation. Do not call it for a
// routine export; do not present a matching checksum as native verification.
export async function reviewNativeBackup(idb,file){
 origin();
 const {snapshot,digest}=await parseBackup(file);
 const {reviewNativeSnapshot}=await import("../app/native-recovery-review.mjs");
 const native=reviewNativeSnapshot(snapshot),current=await inspectFixture(idb);
 const same=current.snapshot!==null&&JSON.stringify(current.snapshot)===JSON.stringify(snapshot);
 const invalid=native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.attempt==="invalid";
 return {digest,native,disposition:invalid?"invalid-native-evidence":same?"already-present":current.status==="missing"?"archive-review-only":"keep-current-records",completeHistoryProven:false,restoreAuthorized:false,trainingAuthorized:false};
}
export async function stageBackup(idb,file,{confirmed=false,reviewDigest}={}){
 origin();
 if(confirmed!==true||!/^[a-f0-9]{64}$/.test(reviewDigest||""))throw Error("Explicit matching review required");
 const {snapshot,digest}=await parseBackup(file);
 if(digest!==reviewDigest)throw Error("Evidence changed; review again");
 const {reviewNativeSnapshot}=await import("../app/native-recovery-review.mjs");
 const native=reviewNativeSnapshot(snapshot);
 if(native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.attempt==="invalid")throw Error("Native evidence invalid; keep original file");
 // This is an archival quarantine only, never activation. Even valid historical
 // safety events may omit a more recent concern and must not clear training.

 // Re-read the destination atomically in stageQuarantinedFixture. A race or an
 // existing record must refuse rather than merge, replace or retry.
 return stageQuarantinedFixture(idb,snapshot,{confirmed:true});
}
export async function storageHealth(storage=globalThis.navigator?.storage){
 origin();
 let persistent=null,usage=null,quota=null;
 try{if(typeof storage?.persisted==="function"){const v=await storage.persisted();if(typeof v==="boolean")persistent=v;}}catch{}
 try{if(typeof storage?.estimate==="function"){const e=await storage.estimate();if(Number.isFinite(e.usage)&&e.usage>=0)usage=e.usage;if(Number.isFinite(e.quota)&&e.quota>0)quota=e.quota;}}catch{}
 return {persistent,usage,quota,scope:"origin-estimate-not-app-record-size"};
}
