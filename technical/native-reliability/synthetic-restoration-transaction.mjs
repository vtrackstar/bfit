// Isolated synthetic restoration transaction; never included in a release package.
// Only intercepted .invalid HTTPS fixture origin. No actual app controller consumes this DB.
import {parseBackup,reviewNativeBackup} from "./local-record-backup.fixture.mjs";
import {inspectFixture} from "./common-transaction.fixture.mjs";
const ORIGIN="https://bfit-restore-fixture.invalid",PATH="/bfit/app-rehearsal/probe.html",DB="bfit-synthetic-restoration-test-v1",STORE="fixture";
const deny=reason=>({status:"blocked",reason,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false});
const guard=()=>{if(globalThis.isSecureContext!==true||location.origin!==ORIGIN||location.pathname!==PATH)throw Error("Synthetic intercepted fixture only");};
const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sha=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,"0")).join("");
const families=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
async function open(idb,create){
 guard();
 return new Promise((resolve,reject)=>{
  const r=idb.open(DB,1);let blocked=false,missing=false;
  r.onblocked=()=>{blocked=true;reject(Error("Fixture blocked"));};
  r.onupgradeneeded=()=>{if(!create){missing=true;r.transaction.abort();return;}r.result.createObjectStore(STORE);};
  r.onerror=()=>missing&&!blocked?resolve(null):reject(r.error);
  r.onsuccess=()=>{if(blocked){r.result.close();return;}const db=r.result;if(db.version!==1||db.objectStoreNames.length!==1||!db.objectStoreNames.contains(STORE)){db.close();reject(Error("Fixture schema mismatch"));return;}db.onversionchange=()=>db.close();resolve(db);};
 });
}
async function transaction(idb,write,decide){
 const db=await open(idb,write);if(!db)return null;
 try{return await new Promise((resolve,reject)=>{
  const tx=write?db.transaction(STORE,"readwrite",{durability:"strict"}):db.transaction(STORE,"readonly");
  if(write&&tx.durability!=="strict"){tx.abort();reject(Error("Strict durability unavailable"));return;}
  const os=tx.objectStore(STORE),a=os.get("archive"),b=os.get("restored");let n=0,value,error;
  tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(error||tx.error||Error("Fixture aborted"));
  const done=()=>{if(++n!==2)return;try{value=decide(a.result,b.result,os);}catch(e){error=e;tx.abort();}};
  a.onsuccess=b.onsuccess=done;
 });}finally{db.close();}
}
export async function inspectSynthetic(idb){
 try{guard();return await transaction(idb,false,(archive,restored)=>({archive:archive??null,restored:restored??null}))??{archive:null,restored:null};}
 catch{return null;}
}
// The actual candidate native reviewers are called, rather than trusting a caller flag.
// Preliminary routine semantics are explicitly not final native restore validation.
async function evidence(idb,file){
 guard();
 const parsed=await parseBackup(file),native=await reviewNativeBackup(idb,file),protectedCopy=await inspectFixture(idb);
 if(native.digest!==parsed.digest||native.disposition==="invalid-native-evidence"||!native.routines?.records||native.native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.routines.records.some(r=>r.semanticStatus==="manual-review-required"))throw Error("Native review failed");
 const s=parsed.snapshot;
 if(s.revision>=Number.MAX_SAFE_INTEGER-2||protectedCopy.status!=="quarantined"||protectedCopy.snapshot.revision!==s.revision+1||!exact(protectedCopy.snapshot.rows,s.rows))throw Error("Protected evidence changed");
 const found=families.filter(k=>s.rows.some(([key])=>k===key));
 if(!found.length)throw Error("No fictional training rows");
 const raw=await file.text(),fileDigest=await sha(raw);
 const review={fileDigest,protectedRevision:protectedCopy.snapshot.revision,families:found,held:native.native.guides.filter(g=>g.safety==="held").map(g=>g.guide),interrupted:native.native.guides.filter(g=>g.interrupted).map(g=>g.guide),routineReview:native.routines.records.filter(r=>r.semanticStatus!=="absent").map(r=>({key:r.key,semanticStatus:r.semanticStatus,recoveryRequired:r.recoveryRequired})),trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 return {review,archive:{fileDigest,raw,protectedSnapshot:structuredClone(protectedCopy.snapshot)},snapshot:s};
}
export async function reviewSyntheticRestore(idb,file){
 try{return {status:"synthetic-review-ready",...(await evidence(idb,file)).review};}catch{return deny("Evidence unavailable or invalid");}
}
export async function stageSyntheticArchive(idb,file,{confirmed=false,review}={}){
 try{
  if(confirmed!==true)throw Error("Confirmation required");
  const e=await evidence(idb,file);
  if(!exact(review,{status:"synthetic-review-ready",...e.review}))throw Error("Stale review");
  await transaction(idb,true,(archive,restored,os)=>{if(archive!==undefined||restored!==undefined)throw Error("Existing fixture archive");os.add(e.archive,"archive");});
  const saved=await inspectSynthetic(idb);
  if(!saved||!exact(saved.archive,e.archive)||saved.restored!==null)throw Error("Archive readback failed");
  return {status:"synthetic-archive-staged",trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 }catch{return deny("Archive not confirmed; preserve original");}
}
export async function restoreSynthetic(idb,file,{confirmed=false,review,injectAbort=false}={}){
 try{
  if(confirmed!==true)throw Error("Confirmation required");
  const e=await evidence(idb,file);
  if(!exact(review,{status:"synthetic-review-ready",...e.review}))throw Error("Stale review");
  // Independent active-shaped synthetic snapshot. Retain quarantine on the real
  // protected copy and never expose this store to app runtime or workout actions.
  const restored={schema:1,revision:e.archive.protectedSnapshot.revision+1,rows:structuredClone(e.snapshot.rows),sourceFileDigest:e.review.fileDigest,scope:"fictional-restore-only",trainingAuthorized:false};
  await transaction(idb,true,(archive,existing,os)=>{
   if(!exact(archive,e.archive)||existing!==undefined)throw Error("Destination conflict");
   os.add(restored,"restored");
   if(injectAbort===true)throw Error("Injected abort before commit");
  });
  const saved=await inspectSynthetic(idb);
  if(!saved||!exact(saved.archive,e.archive)||!exact(saved.restored,restored))throw Error("Restore readback failed");
  const after=await inspectFixture(idb);
  if(after.status!=="quarantined"||!exact(after.snapshot,e.archive.protectedSnapshot))throw Error("Protected source no longer matches");
  return {status:"synthetic-restored",revision:restored.revision,families:e.review.families.length,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 }catch{return deny("Restore not confirmed; inspect before retry");}
}

// Re-open persisted synthetic rows with the actual sealed native reviewers and
// the actual shared safety ledger. No app controller reads this fixture store.
export async function reviewPersistedSynthetic(idb){
 try{
  guard();
  const saved=await inspectSynthetic(idb);
  if(!saved?.archive||!saved.restored)throw Error("No synthetic restored record");
  const original=new Blob([saved.archive.raw]),parsed=await parseBackup(original);
  if(await sha(saved.archive.raw)!==saved.archive.fileDigest||saved.restored.sourceFileDigest!==saved.archive.fileDigest||!exact(saved.restored.rows,parsed.snapshot.rows)||saved.restored.revision!==saved.archive.protectedSnapshot.revision+1||saved.restored.scope!=="fictional-restore-only"||saved.restored.trainingAuthorized!==false)throw Error("Restored bytes changed");
  const payload={kind:"bfit-local-fixture-evidence",version:1,trainingAuthorized:false,restoreAuthorized:false,snapshot:{schema:1,revision:saved.restored.revision,quarantined:true,rows:saved.restored.rows}};
  const raw=JSON.stringify({payload,sha256:await sha(JSON.stringify(payload))});
  const native=await reviewNativeBackup(idb,new Blob([raw]));
  if(native.disposition==="invalid-native-evidence"||native.native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.routines.records.some(r=>r.semanticStatus==="manual-review-required"))throw Error("Native reread invalid");
  await import("../shared/safety-ledger.js");
  const rows=new Map(saved.restored.rows),keys=[...rows.keys()];
  const ledger=globalThis.BFitSafetyLedger.createStore({length:keys.length,key:i=>keys[i]??null,getItem:k=>rows.get(k)??null});
  const sources=["first-push-up","first-pull-up","first-pistol-squat","first-5k","build-glutes","build-mobility","build-conditioning","keep-moving","weekend-warrior"];
  const safety=sources.map(source=>{const q=ledger.inspect(source);if(!q.ok)throw Error("Invalid safety lineage");return {source,blocked:q.blocked,active:q.active.length};});
  const again=await inspectSynthetic(idb);
  if(!exact(saved,again))throw Error("Restored evidence changed during reread");
  return {status:"synthetic-native-reread-passed",milestones:native.native.guides,routines:native.routines.records,safety,trainingAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 }catch{return deny("Synthetic native reread unavailable");}
}
