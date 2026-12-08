// Fictional recovery journal. Separate from authoritative training; never replay or auto-restore.
import {validateFixtureSnapshot} from "./common-transaction.fixture.mjs";
const DB="bfit-fictional-action-recovery-v1",STORE="drafts";
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function valid(d,key){
 if(!exact(d,["schema","id","action","revision"])||d.schema!==1||!(/^[a-f0-9-]{36}$/.test(d.id))||!Number.isSafeInteger(d.revision)||d.revision<0||!(key==="coaching"?d.action?.method==="coaching-transition"&&["client","coach"].includes(d.action.role)&&d.action.args&&typeof d.action.args==="object":key==="video-review"?d.action?.method==="video-transition"&&["client","coach"].includes(d.action.role)&&d.action.args&&typeof d.action.args==="object":key==="personalized"?["activate","begin","record","finish"].includes(d.action?.method)&&d.action.args&&typeof d.action.args==="object":key==="pistol"?["create","begin","logSet","finish","applyReassessment","startMicro","resumeAfterReferral","returnBeforeEnrollment","startAttempt","recordAttempt","chooseEasierAfterAttempt","applyAdjustment","acknowledgeReview","resumeVoluntary","applySchedule","startComparison","recordComparison","applyTransition","abandonCheck","applySupportDose"].includes(d.action?.method):key==="first-5k"?["intake","plan","start","pause","finish","log","recover","reviewAttempt","reentry","acknowledgeSafety","returnAfterConcern"].includes(d.action?.method)&&d.action.args&&typeof d.action.args==="object":["snapshot-workout","snapshot-draft","snapshot-assessment","snapshot-reassessment","snapshot-safety-return","snapshot-milestone","snapshot-singles"].includes(d.action?.method)&&d.action?.guide===key)||JSON.stringify(d.action).length>32000)throw Error("Invalid fictional recovery draft");
 return d;
}
async function run(idb,key,fn){
 if(globalThis.location?.hostname!=="127.0.0.1"||location.protocol!=="http:")throw Error("Loopback diagnostic only");
 const db=await new Promise((resolve,reject)=>{const r=idb.open(DB,1);let blocked=false;r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error("Recovery storage blocked"));};r.onsuccess=()=>{if(blocked){r.result.close();return;}resolve(r.result);};});
 try{return await new Promise((resolve,reject)=>{
  let t,result,error;
  try{t=db.transaction(STORE,"readwrite",{durability:"strict"});if(t.durability!=="strict"){t.abort();reject(Error("Strict recovery durability unavailable"));return;}}catch(e){reject(e);return;}
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error("Recovery transaction aborted"));
  const store=t.objectStore(STORE),r=store.get(key);
  r.onsuccess=()=>{try{result=fn(r.result===undefined?null:valid(r.result,key),store);}catch(e){error=e;t.abort();}};
 });}finally{db.close();}
}
export function createRecoveryFixture(idb,key="pistol"){
 if(!["pistol","first-push-up","first-pull-up","first-5k","personalized","video-review","coaching"].includes(key))throw Error("Unsupported fictional recovery source");
 const read=()=>run(idb,key,current=>current);
 const prepare=(action,revision)=>run(idb,key,(current,store)=>{
  if(current)throw Error("Review existing unfinished action before continuing");
  const draft=valid({schema:1,id:crypto.randomUUID(),action:structuredClone(action),revision},key);
  store.add(draft,key);return draft;
 });
 // Only an exact receipt in the current authoritative export counts as evidence of this action's commit.
 // Absence is not proof of abort or complete history.
 function classify(draft,evidence){
  valid(draft,key);
  const unavailable={status:"unavailable",trainingAuthorized:false};
  let snapshot;try{if(!exact(evidence,["kind","snapshot","trainingAuthorized"])||evidence.kind!=="fictional-recovery-evidence"||evidence.trainingAuthorized!==false)return unavailable;snapshot=validateFixtureSnapshot(evidence.snapshot);if(snapshot.quarantined)return unavailable;}catch{return unavailable;}
  const row=snapshot.rows.find(([k])=>k==="bfit-fixture-receipt:"+draft.id);
  if(!row)return {status:"no-matching-receipt",trainingAuthorized:false};
  try{const r=JSON.parse(row[1]);if(exact(r,["id","action","revision"])&&r.id===draft.id&&r.action===JSON.stringify(draft.action)&&Number.isSafeInteger(r.revision)&&r.revision>draft.revision&&r.revision<=snapshot.revision){
   // Only one receipt can be emitted by a canonical authority revision.
   for(const [k,v] of snapshot.rows)if(k.startsWith("bfit-fixture-receipt:")&&k!==row[0]&&JSON.parse(v).revision===r.revision)return {status:"conflicting-receipt",trainingAuthorized:false};
   return {status:"committed-receipt",revision:r.revision,trainingAuthorized:false};
  }}catch{}
  return {status:"conflicting-receipt",trainingAuthorized:false};
 }
 const acknowledge=(draft,evidence,confirmed)=>run(idb,key,(current,store)=>{
  if(confirmed!==true||!current||JSON.stringify(current)!==JSON.stringify(draft)||classify(draft,evidence).status!=="committed-receipt")throw Error("Exact committed receipt and explicit review required");
  store.delete(key);return true;
 });
 return Object.freeze({read,prepare,classify,acknowledge});
}
