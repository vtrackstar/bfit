// Read-only activation preflight. No quarantine clearance or writer.
import {nativeKeys} from "./connected-family-coverage.mjs";
import {reviewImportAdmission} from "./active-authority-admission-policy.mjs";
const keys=new Set(nativeKeys),baseline="bfit-fixture-cutover-baseline-v1",enc=new TextEncoder();
const exact=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x),id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x),integer=x=>Number.isSafeInteger(x)&&x>=0;
const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(JSON.stringify(v)))),x=>x.toString(16).padStart(2,"0")).join("");
const bound={restoreAuthorized:false,trainingAuthorized:false,applyAuthorized:false,uploadAuthorized:false,releaseAdmission:false};
const deny=reason=>({status:"review-required",reason,...bound});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sourceRevision=x=>integer(x)&&x>=1&&x<=16;
export async function reviewQuarantineActivation({observation,confirmed,record,account,device,local,reviewNative,fictional=false}={}){
 try{
  if(fictional!==true||typeof reviewNative!=="function")return deny("Diagnostic adapters required");
  // Clone once: the calling transaction must later compare this exact evidence.
  [observation,confirmed,record,account,device,local]=structuredClone([observation,confirmed,record,account,device,local]);
  if(!exact(confirmed,["status","binding",...Object.keys(bound)])||confirmed.status!=="restore-evidence-reviewed"||Object.keys(bound).some(k=>confirmed[k]!==false))return deny("Restoration evidence required");
  const b=confirmed.binding;
  if(!exact(b,["subject","tenant","epoch","device","scope","sourceRevision","sourceDigest","exportDigest","destinationDigest","recordCount"])||![b.subject,b.tenant,b.device].every(id)||!integer(b.epoch)||b.scope!=="restore-initial-self-training-records"||!sourceRevision(b.sourceRevision)||![b.sourceDigest,b.exportDigest,b.destinationDigest].every(hex)||!integer(b.recordCount)||b.recordCount<1||b.recordCount>9)return deny("Invalid restoration binding");
  if(!exact(account,["subject","tenant","epoch","verified","fresh","sessionActive","controlState","controlRevision","exportDigest","exportRevision"])||account.subject!==b.subject||account.tenant!==b.tenant||account.epoch!==b.epoch||account.verified!==true||account.fresh!==true||account.sessionActive!==true||account.controlState!=="not-paused"||!integer(account.controlRevision)||account.exportDigest!==b.exportDigest||account.exportRevision!==b.sourceRevision||device!==b.device)return deny("Account, session or export changed");
  if(!exact(observation,["snapshot","admission","conflict"])||observation.conflict!==null)return deny("Local conflict requires review");
  const {snapshot:s,admission:a}=observation;
  if(!exact(s,["schema","revision","quarantined","rows"])||s.schema!==1||s.revision!==0||s.quarantined!==true||!Array.isArray(s.rows)||s.rows.length!==b.recordCount+1)return deny("Quarantined native state required");
  if(!exact(a,["version","kind","releaseAdmission","destinationObservation","stageDigest","sourceDigest","recordCount","sourceRevision"])||a.version!==1||a.kind!=="restore-quarantined-fixture"||a.releaseAdmission!==false||a.sourceDigest!==b.sourceDigest||a.sourceRevision!==b.sourceRevision||a.recordCount!==b.recordCount||!hex(a.destinationObservation)||!hex(a.stageDigest))return deny("Admission evidence changed");
  if(!exact(local,["legacyObservation","draftState","conflictState"])||local.legacyObservation!==a.destinationObservation||local.legacyObservation!==await digest([])||local.draftState!=="observed-none"||local.conflictState!=="observed-none")return deny("Earlier records or unfinished actions require review");
  const rows=[],seen=new Set();let bytes=0,base=0;
  for(const p of s.rows){
   if(!Array.isArray(p)||p.length!==2||typeof p[0]!=="string"||typeof p[1]!=="string"||seen.has(p[0])||p[1].length>8_000_000)return deny("Invalid local record");
   seen.add(p[0]);bytes+=enc.encode(p[0]).length+enc.encode(p[1]).length;if(bytes>8_000_000)return deny("Record byte limit");
   if(p[0]===baseline){const v=JSON.parse(p[1]);if(!exact(v,["version","sha256"])||v.version!==1||v.sha256!==a.destinationObservation)return deny("Legacy baseline changed");base++;continue;}
   if(!keys.has(p[0]))return deny("Unrecognized or safety record");
   rows.push(p);
  }
  rows.sort(([a],[b])=>a<b?-1:a>b?1:0);
  if(base!==1||rows.length!==b.recordCount||!exact(record,["revision","digest","payload"])||record.revision!==b.sourceRevision||record.digest!==b.exportDigest||!eq(record.payload,rows)||await digest(rows)!==b.exportDigest||await digest({subject:b.subject,revision:b.sourceRevision,quarantined:false,rows})!==b.sourceDigest||await digest({version:1,quarantined:true,binding:b,record})!==a.stageDigest)return deny("Source integrity changed");
  const candidate={schema:1,revision:b.sourceRevision,quarantined:false,rows:structuredClone(rows)};
  const proof=await reviewNative(structuredClone(candidate));
  const policy=reviewImportAdmission({snapshot:candidate,review:proof,sourceFirst:b.sourceDigest,sourceLatest:b.sourceDigest,draftState:local.draftState,safety:proof?.safety});
  if(policy.status!=="import-candidate-only")return deny("Native safety or history review required");
  // No active state is returned. This binds the later atomic compare-and-swap,
  // which must re-observe account, control, local draft and conflict evidence.
  return {status:"activation-evidence-reviewed",binding:{subject:b.subject,tenant:b.tenant,epoch:b.epoch,device,controlRevision:account.controlRevision,sourceDigest:b.sourceDigest,stageDigest:a.stageDigest,quarantineDigest:await digest(observation),localRevision:s.revision,recordCount:rows.length},...bound};
 }catch{return deny("Activation evidence unavailable");}
}
