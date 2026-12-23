// Read-only history proof review. The host must supply independent trusted
// account, head and complete revision readers; this does not mount a database
// route or establish authenticity of arbitrary client-provided history.
import {validateScopedSnapshot,reviewScopedConflict} from "./scoped-conflict-review.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const rev=v=>Number.isSafeInteger(v)&&v>=1&&v<=64,need=v=>{if(!v)throw Error("history held");},same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const flags=()=>({uploadAuthorized:false,localWriteAuthorized:false,releaseAdmission:false}),hold=()=>({status:"review-required",...flags()});
const scopeOK=v=>exact(v,["status","accountId","subject","identityRevision","releaseAdmission"])&&v.status==="scope-verified"&&uid(v.accountId)&&uid(v.subject)&&v.accountId!==v.subject&&Number.isSafeInteger(v.identityRevision)&&v.identityRevision>=1&&v.releaseAdmission===false;
export async function reviewVerifiedScopedHistory({enabled=false,domain,readScope,readHead,readHistory,readCheckpoint,includePrivateHistory=false}={}){
 if(enabled!==true)return hold();
 try{
  need(["training","nutrition"].includes(domain)&&[readScope,readHead,readHistory,readCheckpoint].every(v=>typeof v==="function"));
  const scope=structuredClone(await readScope());need(scopeOK(scope));
  const head=structuredClone(await readHead()),checkpoint=structuredClone(await readCheckpoint());
  const bound=v=>v.accountId===scope.accountId&&v.subject===scope.subject&&v.domain===domain;
  need(exact(head,["status","accountId","subject","domain","identityRevision","revision","digest","complete","releaseAdmission"])&&head.status==="head-verified"&&bound(head)&&head.identityRevision===scope.identityRevision&&rev(head.revision)&&hex(head.digest)&&head.complete===true&&head.releaseAdmission===false);
  need(exact(checkpoint,["accountId","subject","domain","revision","digest"])&&bound(checkpoint)&&rev(checkpoint.revision)&&checkpoint.revision<=head.revision&&hex(checkpoint.digest));
  const history=structuredClone(await readHistory());
  need(Array.isArray(history)&&history.length===head.revision);
  let previous=null,bytes=0,base=null,current=null;
  for(let i=0;i<history.length;i++){
   const e=history[i];
   need(exact(e,["accountId","subject","domain","revision","baseDigest","digest","raw"])&&bound(e)&&e.revision===i+1&&e.baseDigest===previous&&hex(e.digest)&&typeof e.raw==="string");
   bytes+=new TextEncoder().encode(e.raw).length;need(bytes<=16777216);
   const snapshot={accountId:e.accountId,subject:e.subject,domain:e.domain,revision:e.revision,digest:e.digest,raw:e.raw};
   await validateScopedSnapshot(snapshot,scope,domain);
   if(e.revision===checkpoint.revision){need(e.digest===checkpoint.digest);base=snapshot;}
   current=snapshot;previous=e.digest;
  }
  need(base&&current&&previous===head.digest);
  // Reobserve trusted scope/head/checkpoint; callers must perform transaction
  // CAS at write time. A stable preview does not authorize a later update.
  need(same(head,await readHead())&&same(checkpoint,await readCheckpoint())&&same(scope,await readScope()));
  const proofDigest=await sha256(["bfit-scoped-history-review-v1",scope,head,checkpoint,history.map(e=>[e.revision,e.baseDigest,e.digest])]);
  return {status:"history-reviewed",domain,baseRevision:base.revision,baseDigest:base.digest,headRevision:current.revision,headDigest:current.digest,proofDigest,...flags(),...(includePrivateHistory===true?{privateHistory:{base,current}}:{})};
 }catch{return hold();}
}
export async function reviewConflictFromVerifiedHistory({enabled=false,readLocal,includePrivatePreview=false,...readers}={}){
 if(enabled!==true||typeof readLocal!=="function")return hold();
 try{
  const proof=await reviewVerifiedScopedHistory({...readers,enabled:true,includePrivateHistory:true});
  need(proof.status==="history-reviewed");
  const local=structuredClone(await readLocal());
  const result=await reviewScopedConflict({enabled:true,domain:readers.domain,readScope:readers.readScope,readBase:async()=>proof.privateHistory.base,readCloud:async()=>proof.privateHistory.current,readLocal:async()=>{const current=structuredClone(await readLocal());need(same(local,current));return current;},includePrivatePreview});
  need(same(local,await readLocal()));
  need(["cloud-already-matches","merge-preview-reviewed"].includes(result.status));
  const again=await reviewVerifiedScopedHistory({...readers,enabled:true});
  need(again.status==="history-reviewed"&&again.proofDigest===proof.proofDigest);
  need(same(local,await readLocal()));
  return {...result,historyProofDigest:proof.proofDigest,...(includePrivatePreview===true?{privateLocalDigest:local.digest}:{})};
 }catch{return hold();}
}
