// Private default-off initial training attachment. Reuses the existing
// authority receipt family and exact revision CAS. Local evidence is not
// authentication: a trusted current scope and independently verified initial
// receipt/backup proof are required on every read. No detach or account switch.
import {inspectGuestAuthority,mutateGuestAuthority,validateGuestSnapshot} from "../../runtime/guest-record-authority.mjs";
import {GUEST_AUTHORITY_ROW_KEYS as K} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const requestId=v=>uid(v)&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v),uint=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const need=v=>{if(!v)throw Error("attachment held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b),flags=()=>({uploadAuthorized:false,releaseAdmission:false,localWriteAuthorized:false});
const hold=()=>({status:"review-required",...flags()});
const tag="bfit-scoped-attachment-v1",prefix="bfit-fixture-receipt:",training=new Set([...K.native,...K.routines,...K.personal]);
const raw=s=>JSON.stringify(s.rows.filter(([k])=>training.has(k)).sort(([a],[b])=>a<b?-1:a>b?1:0));
const snapDigest=s=>sha256(JSON.stringify([s.schema,s.revision,s.quarantined,s.rows]));
function markers(snapshot,scope=null){
 const out=[];
 for(const [key,value] of snapshot.rows){
  if(!key.startsWith(prefix))continue;
  const r=JSON.parse(value);let a;
  try{a=JSON.parse(r.action);}catch{if(r.action.includes(tag))throw Error("malformed attachment");continue;}
  if(!Array.isArray(a))continue;
  if(a[0]==="bfit-scoped-nutrition-attachment-v1"){
   if(scope)need(a.length===11&&a[1]===scope.accountId&&a[2]===scope.subject&&a[3]===scope.identityRevision&&a[10]==="nutrition");
   continue;
  }
  if(a[0]!==tag)continue;
  need(a.length===10&&uid(a[1])&&uid(a[2])&&a[1]!==a[2]&&uint(a[3])&&a[3]>0&&requestId(a[4])&&r.id===a[4]&&key===prefix+a[4]&&uint(a[5])&&[a[6],a[7],a[8]].every(hex)&&a[9]==="training"&&r.revision===a[5]+1);
  out.push({key,action:r.action,revision:r.revision});
 }
 need(out.length<=1);return out;
}
export function assertDurableTrainingAttachment(snapshot,attachment){
 const m=markers(snapshot,attachment);
 need(m.length===1&&m[0].key===prefix+attachment.request&&m[0].action===attachment.action&&m[0].revision===attachment.attachmentRevision);
 const a=JSON.parse(m[0].action);
 need(a[1]===attachment.accountId&&a[2]===attachment.subject&&a[3]===attachment.identityRevision);
 return true;
}
export function createScopedLocalAttachment({enabled=false,indexedDBRef=globalThis.indexedDB,readScope,readInitialProof}={}){
 if(enabled!==true)return Object.freeze({inspect:async()=>hold(),prepare:async()=>hold(),attach:async()=>hold()});
 if(!indexedDBRef||![readScope,readInitialProof].every(v=>typeof v==="function"))throw Error("private attachment configuration");
 async function derive(){
  const s=structuredClone(await readScope()),p=structuredClone(await readInitialProof());
  need(exact(s,["status","accountId","subject","identityRevision","releaseAdmission"])&&s.status==="scope-verified"&&uid(s.accountId)&&uid(s.subject)&&s.accountId!==s.subject&&uint(s.identityRevision)&&s.identityRevision>0&&s.releaseAdmission===false);
  // Proof is produced by an independent server receipt/checkpoint adapter,
  // not by request JSON. This adapter is not mounted in the live app.
  need(exact(p,["status","accountId","subject","identityRevision","request","sourceRevision","sourceDigest","checkpointDigest","trainingDigest","backupVerified","releaseAdmission"])&&p.status==="initial-attachment-proof-verified"&&p.accountId===s.accountId&&p.subject===s.subject&&p.identityRevision===s.identityRevision&&requestId(p.request)&&uint(p.sourceRevision)&&[p.sourceDigest,p.checkpointDigest,p.trainingDigest].every(hex)&&p.backupVerified===true&&p.releaseAdmission===false);
  const action=JSON.stringify([tag,s.accountId,s.subject,s.identityRevision,p.request,p.sourceRevision,p.sourceDigest,p.checkpointDigest,p.trainingDigest,"training"]);
  const o=await inspectGuestAuthority(indexedDBRef);need(o.status==="ready");const snapshot=o.snapshot,m=markers(snapshot,s);
  need(same(s,await readScope())&&same(p,await readInitialProof()));
  const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(snapshot,after.snapshot));
  const attachment={status:"local-attachment-verified",accountId:s.accountId,subject:s.subject,identityRevision:s.identityRevision,backupVerified:true,releaseAdmission:false,request:p.request,action,attachmentRevision:p.sourceRevision+1};
  if(m.length){assertDurableTrainingAttachment(snapshot,attachment);return {attached:true,attachment};}
  need(snapshot.revision===p.sourceRevision&&await snapDigest(snapshot)===p.sourceDigest&&await sha256(raw(snapshot))===p.trainingDigest&&!snapshot.rows.some(([k])=>k===prefix+p.request));
  const next=validateGuestSnapshot({schema:1,revision:snapshot.revision+1,quarantined:false,rows:[...snapshot.rows,[prefix+p.request,JSON.stringify({id:p.request,action,revision:snapshot.revision+1})]]});
  const reviewDigest=await sha256([tag,s,p,await snapDigest(snapshot),await snapDigest(next)]);
  return {snapshot,next,attachment,s,p,reviewDigest};
 }
 return Object.freeze({
  async inspect(){try{const x=await derive();return x.attached?x.attachment:hold();}catch{return hold();}},
  async prepare(){try{const x=await derive();return x.attached?{status:"already-attached",...flags()}:{status:"attachment-reviewed",reviewDigest:x.reviewDigest,...flags()};}catch{return hold();}},
  async attach({reviewDigest,explicit=false}={}){
   try{
    need(explicit===true&&hex(reviewDigest));const x=await derive();need(!x.attached&&x.reviewDigest===reviewDigest);
    const result=await mutateGuestAuthority(indexedDBRef,{expectedRevision:x.snapshot.revision,receipt:{id:x.attachment.request,action:x.attachment.action},decide(s){
     const rows=Array.from({length:s.length},(_,j)=>{const k=s.key(j);return [k,s.getItem(k)];});
     return {ok:JSON.stringify(rows)===JSON.stringify(x.snapshot.rows)};
    }});
    need(result.ok===true&&result.revision===x.next.revision);
    const after=await inspectGuestAuthority(indexedDBRef);need(after.status==="ready"&&same(after.snapshot,x.next)&&same(x.s,await readScope())&&same(x.p,await readInitialProof()));
    assertDurableTrainingAttachment(after.snapshot,x.attachment);
    return {status:"attachment-readback-verified",...flags()};
   }catch{return hold();}
  }
 });
}
