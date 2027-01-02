// Private nutrition attachment candidate. Keep the original local nutrition
// namespace; derive the account projection without rekeying or copying it.
// Training attachment is not nutrition consent. No live route or upload.
import {inspectGuestAuthority,mutateGuestAuthority,validateGuestSnapshot} from "../../runtime/guest-record-authority.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const requestId=v=>uid(v)&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v),uint=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const owner=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v)&&!uid(v);
const need=v=>{if(!v)throw Error("nutrition attachment held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags=()=>({uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false}),hold=()=>({status:"review-required",...flags()});
const tag="bfit-scoped-nutrition-attachment-v1",trainingTag="bfit-scoped-attachment-v1",prefix="bfit-fixture-receipt:",N="bfit-nutrition-v1:";
const snapDigest=s=>sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]));
// An account projection is not a local write. Only the two owner fields change.
export function projectAttachedNutrition(snapshot,localOwner,subject){
 need(owner(localOwner)&&uid(subject)&&localOwner!==subject);
 validateGuestSnapshot(snapshot);need(!snapshot.quarantined);
 const rows=snapshot.rows.filter(([k])=>k.startsWith(N));need(rows.length===1&&rows[0][0]===N+localOwner);
 const original=validateNutritionRow(rows[0][0],rows[0][1]);need(encodeBundle(original,localOwner)===rows[0][1]);
 const mapped=structuredClone(original);mapped.owner=subject;mapped.nutrition.owner=subject;
 const encoded=encodeBundle(mapped,subject),back=validateNutritionRow(N+subject,encoded);
 back.owner=localOwner;back.nutrition.owner=localOwner;need(encodeBundle(back,localOwner)===rows[0][1]);
 return JSON.stringify([[N+subject,encoded]]);
}
function markers(snapshot,scope){
 const out=[];let trainingCount=0;
 for(const [key,value] of snapshot.rows){
  if(!key.startsWith(prefix))continue;
  const r=JSON.parse(value);let a;
  try{a=JSON.parse(r.action);}catch{need(!r.action.includes(tag)&&!r.action.includes(trainingTag));continue;}
  if(!Array.isArray(a))continue;
  if(a[0]===trainingTag){
   trainingCount++;need(trainingCount===1&&a.length===10&&a[1]===scope.accountId&&a[2]===scope.subject&&a[3]===scope.identityRevision&&a[9]==="training");
  }
  if(a[0]!==tag)continue;
  need(a.length===11&&a[1]===scope.accountId&&a[2]===scope.subject&&a[3]===scope.identityRevision&&requestId(a[4])&&r.id===a[4]&&key===prefix+a[4]&&uint(a[5])&&[a[6],a[7],a[8]].every(hex)&&owner(a[9])&&a[10]==="nutrition"&&r.revision===a[5]+1);
  out.push({key,action:r.action,revision:r.revision});
 }
 need(out.length<=1);return out;
}
export function assertDurableNutritionAttachment(snapshot,attachment){
 const m=markers(snapshot,attachment);
 need(m.length===1&&m[0].key===prefix+attachment.request&&m[0].action===attachment.action&&m[0].revision===attachment.attachmentRevision);
 const v=JSON.parse(m[0].action);need(v[9]===attachment.localOwner);return true;
}
export function createScopedNutritionAttachment({enabled=false,indexedDBRef=globalThis.indexedDB,readScope,readInitialProof}={}){
 if(enabled!==true)return Object.freeze({inspect:async()=>hold(),prepare:async()=>hold(),attach:async()=>hold()});
 if(!indexedDBRef||![readScope,readInitialProof].every(v=>typeof v==="function"))throw Error("private nutrition attachment configuration");
 async function derive(){
  const s=structuredClone(await readScope()),p=structuredClone(await readInitialProof());
  need(exact(s,["status","accountId","subject","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&uid(s.accountId)&&uid(s.subject)&&s.accountId!==s.subject&&uint(s.identityRevision)&&s.identityRevision>0&&s.releaseAdmission===false);
  need(exact(p,["status","accountId","subject","identityRevision","request","sourceRevision","sourceDigest","checkpointDigest","nutritionDigest","localOwner","backupVerified","releaseAdmission"])&&p.status==="initial-nutrition-attachment-proof-verified"&&p.accountId===s.accountId&&p.subject===s.subject&&p.identityRevision===s.identityRevision&&requestId(p.request)&&uint(p.sourceRevision)&&[p.sourceDigest,p.checkpointDigest,p.nutritionDigest].every(hex)&&owner(p.localOwner)&&p.backupVerified===true&&p.releaseAdmission===false);
  const action=JSON.stringify([tag,s.accountId,s.subject,s.identityRevision,p.request,p.sourceRevision,p.sourceDigest,p.checkpointDigest,p.nutritionDigest,p.localOwner,"nutrition"]);
  const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");const snapshot=o.snapshot,m=markers(snapshot,s);
  const projection=projectAttachedNutrition(snapshot,p.localOwner,s.subject);
  need(same(s,await readScope())&&same(p,await readInitialProof()));
  const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(snapshot,after.snapshot));
  const attachment={status:"nutrition-attachment-verified",accountId:s.accountId,subject:s.subject,identityRevision:s.identityRevision,localOwner:p.localOwner,request:p.request,action,attachmentRevision:p.sourceRevision+1,backupVerified:true,releaseAdmission:false};
  if(m.length){need(m[0].key===prefix+p.request&&m[0].action===action&&m[0].revision===attachment.attachmentRevision);return {attached:true,attachment};}
  need(snapshot.revision===p.sourceRevision&&await snapDigest(snapshot)===p.sourceDigest&&await sha256(projection)===p.nutritionDigest&&!snapshot.rows.some(([k])=>k===prefix+p.request));
  const next=validateGuestSnapshot({schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...snapshot.rows,[prefix+p.request,JSON.stringify({id:p.request,action,revision:snapshot.revision+1})]]});
  const reviewDigest=await sha256([tag,s,p,await snapDigest(snapshot),await snapDigest(next)]);
  return {snapshot,next,attachment,s,p,reviewDigest};
 }
 return Object.freeze({
  async inspect(){try{const x=await derive();return x.attached?x.attachment:hold();}catch{return hold();}},
  async prepare(){try{const x=await derive();return x.attached?{status:"already-attached",...flags()}:{status:"nutrition-attachment-reviewed",reviewDigest:x.reviewDigest,...flags()};}catch{return hold();}},
  async attach({reviewDigest,explicit=false}={}){
   try{
    need(explicit===true&&hex(reviewDigest));const x=await derive();need(!x.attached&&x.reviewDigest===reviewDigest);
    const result=await mutateGuestAuthority(indexedDBRef,{expectedRevision:x.snapshot.revision,receipt:{id:x.attachment.request,action:x.attachment.action},decide(s){
     const rows=Array.from({length:s.length},(_,j)=>{const k=s.key(j);return [k,s.getItem(k)];});
     return {ok:JSON.stringify(rows)===JSON.stringify(x.snapshot.rows)};
    }});
    need(result.ok===true&&result.revision===x.next.revision);
    const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(after.snapshot,x.next)&&same(x.s,await readScope())&&same(x.p,await readInitialProof()));
    return {status:"nutrition-attachment-readback-verified",...flags()};
   }catch{return hold();}
  }
 });
}
