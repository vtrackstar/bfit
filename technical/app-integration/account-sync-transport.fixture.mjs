// Isolated authenticated transport for the account interface. No automatic requests,
// polling, upload, local writes or retry. Identity bound to server-derived UI scope.
import {snapshotDigest,reviewSync} from "./training-sync-contract.mjs";
export function createAccountSyncTransport(fetcher){
 if(typeof fetcher!=="function")throw Error("Fixture transport required");
 let ctx=null,active=null,busy=false,generation=0,controlState=null,controlRevision=0,privacyUncertain=false,acknowledged=null;
 const fail=()=>({status:"review-required",applyAuthorized:false});
 const prefix="/v1/private/training-sync";
 async function call(path,body,context=ctx){
  const headers=context?{"X-BFit-UI-Scope":context.scope,...(body?{"X-BFit-CSRF":context.csrf,"Content-Type":"application/json"}:{})}:{};
  const r=await fetcher(prefix+path,{method:body?"POST":"GET",headers,credentials:"same-origin",cache:"no-store",redirect:"error",...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error("Request requires review");
  const v=await r.json();if(v.environment!=="synthetic"||v.production_enabled!==false)throw Error("Fixture only");
  return v;
 }
 async function connect(){
  if(busy||active)return fail();busy=true;const g=++generation;ctx=null;acknowledged=null;
  try{const c=await call("/context",null,null);if(g!==generation||!/^fixture-[a-z0-9-]{1,62}$/.test(c.subject)||![c.csrf,c.scope].every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x))||c.snapshotAvailable!==true)return fail();ctx=c;const state=await call("/control");if(!acceptControl(state)){ctx=null;return fail();}return {status:"connected-fixture",subject:c.subject,control:controlState,pending:active?.phase==="uncertain"};}catch{return fail()}finally{busy=false;}
 }
 async function prepare(rows,intent){
  if(!ctx||busy||privacyUncertain||active||controlState!=="not-paused")return fail();busy=true;const g=generation;
  try{
   if(!/^fixture-[a-z0-9-]{1,62}$/.test(intent))return fail();
   const current=await call("/snapshot");
   if(!["no_snapshot","fictional_snapshot"].includes(current.status))return fail();
   const expected=current.status==="no_snapshot"?0:current.revision,prior=current.status==="no_snapshot"?[]:current.payload;
   if(current.status==="fictional_snapshot"&&!(expected>0))return fail();
   if(!Number.isSafeInteger(expected)||expected<0||!Array.isArray(prior)||g!==generation)return fail();
   const candidate=structuredClone(rows).sort(([a],[b])=>a<b?-1:a>b?1:0);
   const baseDigest=await snapshotDigest({subject:ctx.subject,revision:expected,quarantined:false,rows:prior});
   const localDigest=await snapshotDigest({subject:ctx.subject,revision:expected+1,quarantined:false,rows:candidate});
   if(g!==generation)return fail();
   const remote={subject:ctx.subject,revision:expected,quarantined:false,rows:prior};
   const identical=await snapshotDigest({...remote,rows:candidate})===baseDigest;
   if(identical)return {status:"unchanged",revision:expected};
   // A fetched remote snapshot is not evidence that local changes descend from it.
   // Only our own confirmed receipt within this session supplies a base; otherwise
   // require native review. Never infer deletion, merge safety, or auto-retry.
   if(expected!==0&&(!acknowledged||acknowledged.revision!==expected||acknowledged.digest!==baseDigest))return fail();
   if(expected===0&&acknowledged)return fail();
   const review=reviewSync({base:remote,remote,local:{...remote,revision:expected+1,rows:candidate},consent:{subject:ctx.subject,explicit:true,scope:"self-training-records"},expectedSubject:ctx.subject});
   if(review.status!=="candidate-for-native-review")return fail();
   active={intent,expected,rows:candidate,baseDigest,localDigest,remoteDigest:baseDigest,phase:"preview"};
   return {status:"consent-preview",intent,expected,recordCount:candidate.length,localDigest,subject:ctx.subject};
  }catch{return fail()}finally{busy=false;}
 }
 // A response or receipt alone is not proof of the exact saved records.
 async function verifyReadback(a,g){
  const v=await call("/snapshot");
  if(g!==generation||v.status!=="fictional_snapshot"||!Number.isSafeInteger(v.revision)||v.revision<1||!Array.isArray(v.payload)||a.expected!==undefined&&v.revision!==a.expected+1)return null;
  const digest=await snapshotDigest({subject:ctx.subject,revision:v.revision,quarantined:false,rows:v.payload});
  return g===generation&&digest===a.localDigest?{revision:v.revision,digest}:null;
 }
 async function confirm(consent){
  if(!ctx||busy||privacyUncertain||active?.phase!=="preview"||consent?.explicit!==true||consent.intent!==active.intent||consent.localDigest!==active.localDigest||consent.subject!==ctx.subject)return fail();
  busy=true;const g=generation,a=active;const {intent,baseDigest,localDigest,remoteDigest}=a;
  a.phase="uncertain";
  try{
   const r=await call("/receipt",{operation:"reserve",intent,baseDigest,localDigest,remoteDigest});
   if(g!==generation||r.status!=="reserved")return fail();
   const saved=await call("/snapshot",{intent,expected:a.expected,rows:a.rows,consent:true});
   if(g!==generation||!["fictional_snapshot_committed","replay_noop"].includes(saved.status)||saved.revision!==a.expected+1)return fail();
   const verified=await verifyReadback(a,g);if(!verified)return fail();
   acknowledged=verified;active=null;return {status:"fictional-synchronized",revision:verified.revision,applyAuthorized:false};
  }catch{return fail()}finally{busy=false;}
 }
 async function recover(operation="readback"){
  if(!ctx||busy||active?.phase!=="uncertain"||!["readback","abandon"].includes(operation))return fail();
  busy=true;const g=generation,{intent,baseDigest,localDigest,remoteDigest}=active;
  try{const r=await call("/receipt",{operation,intent,baseDigest,localDigest,remoteDigest});if(g!==generation)return fail();if(r.status==="already-committed"){const verified=await verifyReadback(active,g);if(!verified)return fail();acknowledged=verified;active=null;}else if(["already-abandoned","abandoned"].includes(r.status)){acknowledged=null;active=null;}return {status:r.status,applyAuthorized:false};}catch{return fail()}finally{busy=false;}
 }
 function acceptControl(v){
  if(!["not-paused","paused","deletion-review"].includes(v.state)||!Number.isSafeInteger(v.revision)||v.revision<0||v.deleted!==false||v.localRecordsChanged!==false)return false;
  if(v.pending!==null){const p=v.pending;if(v.state!=="not-paused"||!p||!/^fixture-[a-z0-9-]{1,62}$/.test(p.intent)||![p.base_digest,p.local_digest,p.remote_digest].every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)))return false;active={intent:p.intent,baseDigest:p.base_digest,localDigest:p.local_digest,remoteDigest:p.remote_digest,phase:"uncertain"};}
  else active=null;
  controlState=v.state;controlRevision=v.revision;return true;
 }
 async function privacy(operation,confirmed){
  if(!ctx||busy||privacyUncertain||confirmed!==true||!["pause","request-deletion","export","export-history","resume"].includes(operation)||active?.phase==="preview")return fail();busy=true;const g=generation;
  try{if(operation==="export"||operation==="export-history"){const history=operation==="export-history";const v=await call("/export",{confirmed:true,...(history?{scope:"history"}:{})});if(g!==generation||v.format!==(history?"bfit-fictional-training-history-v1":"bfit-fictional-training-export-v1")||v.completeAccountExport!==false)return fail();return {status:"export-ready",export:v};}
   if(operation==="resume"&&controlState!=="paused")return fail();
   privacyUncertain=true;
   const v=await call("/control",{operation,confirmed:true,...(operation==="resume"?{expected:controlRevision}:{})});if(g!==generation||!acceptControl(v))return fail();privacyUncertain=false;return {status:"control-confirmed",control:controlState};
  }catch{return fail()}finally{busy=false;}
 }
 async function reconcilePrivacy(){
  if(!ctx||busy||!privacyUncertain)return fail();busy=true;const g=generation;
  try{const v=await call("/control");if(g!==generation||!acceptControl(v))return fail();privacyUncertain=false;return {status:"control-reconciled",control:controlState,pending:active?.phase==="uncertain"};}catch{return fail()}finally{busy=false;}
 }
 return Object.freeze({connect,prepare,confirm,recover,privacy,reconcilePrivacy,cancelPreview(){if(busy||active?.phase!=="preview")return false;active=null;return true;},reset(){if(busy||privacyUncertain||active?.phase==="uncertain")return false;generation++;ctx=null;active=null;controlState=null;controlRevision=0;acknowledged=null;return true;}});
}
