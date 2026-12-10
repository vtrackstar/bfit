// Integration review contract only. No authentication, network, persistence or write authority.
// observed must be assembled independently by the trusted shared runtime, not from request fields.
import {replayWorkspace} from "./durable-workspace-replay.fixture.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,62}$/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const hex=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const bytes=x=>JSON.stringify(canon(x));
const clone=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>bytes(a)===bytes(b);
const denied=(reason)=>({status:"review-required",reason,writeAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
const candidate=(status,fields)=>({...denied(null),status,...fields});
const SCOPE="advanced-self-training-v1";
const requestKeys=["schema","intent","scope","expectedRevision","baseDigest","commands"];
const observedKeys=["schema","account","subject","session","tenant","device","epoch","identityRevision","consentRevision","sharedRevision","advancedRevision","enabled","active","consent","safetyHold","deletionPending","namespace","validatorSeal","history","receipt"];
const bindingKeys=["schema","intent","scope","account","subject","session","tenant","device","epoch","identityRevision","consentRevision","sharedRevision","advancedRevision","baseDigest","candidateDigest","commandDigest","validatorSeal"];
function observedOK(o){
 return exact(o,observedKeys)&&o.schema===1&&[o.account,o.subject,o.session,o.tenant,o.device].every(id)&&o.epoch===1&&[o.identityRevision,o.consentRevision,o.sharedRevision,o.advancedRevision].every(nat)&&o.identityRevision>0&&o.consentRevision>0&&o.enabled===true&&o.active===true&&o.consent===true&&o.safetyHold===false&&o.deletionPending===false&&o.namespace==="self-authored"&&hex(o.validatorSeal)&&Array.isArray(o.history)&&o.history.length===o.advancedRevision&&o.history.length<=1000;
}
function bindingOK(b){
 return exact(b,bindingKeys)&&b.schema===1&&b.scope===SCOPE&&[b.intent,b.account,b.subject,b.session,b.tenant,b.device].every(id)&&b.epoch===1&&[b.identityRevision,b.consentRevision,b.sharedRevision,b.advancedRevision].every(nat)&&[b.baseDigest,b.candidateDigest,b.commandDigest,b.validatorSeal].every(hex);
}
const context=o=>Object.fromEntries(["account","subject","session","tenant","device","epoch","identityRevision","consentRevision","sharedRevision","advancedRevision","validatorSeal"].map(k=>[k,o[k]]));
const scope=o=>({tenant:o.tenant,subject:o.subject,epoch:o.epoch});
export function reviewAdvancedAppend(request,observed,{digest,replay=replayWorkspace,fictional=false}={}){
 try{
  if(fictional!==true||typeof digest!=="function"||!observedOK(observed))return denied("shared authority unavailable");
  const o=clone(observed),r=clone(request);
  if(!exact(r,requestKeys)||r.schema!==1||r.scope!==SCOPE||!id(r.intent)||!nat(r.expectedRevision)||!hex(r.baseDigest)||!Array.isArray(r.commands)||r.commands.length<1||r.commands.length>20||bytes(r.commands).length>262144)return denied("request shape or bound");
  const hash=x=>{const h=digest(bytes(x));if(!hex(h))throw Error("digest");return h;};
  if(o.history.length+r.commands.length>1020||bytes(o.history).length>8000000)return denied("history bound");
  const before=replay({scope:scope(o),history:o.history});
  if(before.status!=="fixture-workspace-report"||before.version!==o.advancedRevision||!same(before.scope,scope(o)))return denied("authoritative history invalid");
  const commandDigest=hash(r.commands),base=hash(o.history);
  // An exact committed receipt is only a readback candidate; never resend or append.
  if(o.receipt!==null){
   const proof=o.receipt,b=proof?.binding;
   if(!exact(proof,["binding","state","committedRevision"])||!bindingOK(b)||proof.state!=="committed"||b.intent!==r.intent||b.commandDigest!==commandDigest||b.baseDigest!==r.baseDigest||b.advancedRevision!==r.expectedRevision||proof.committedRevision!==b.advancedRevision+r.commands.length||proof.committedRevision>o.advancedRevision||!["account","subject","tenant","device","epoch","identityRevision","consentRevision","validatorSeal"].every(k=>b[k]===o[k])||hash(o.history.slice(0,b.advancedRevision))!==b.baseDigest||hash(o.history.slice(0,proof.committedRevision))!==b.candidateDigest||!same(o.history.slice(b.advancedRevision,proof.committedRevision),r.commands))return denied("receipt mismatch");
   return candidate("exact-committed-readback-candidate",{binding:clone(b),committedRevision:proof.committedRevision,requiresAtomicRecheck:true});
  }
  if(r.expectedRevision!==o.advancedRevision||r.baseDigest!==base||o.history.length+r.commands.length>1000)return denied("stale or changed baseline");
  const seen=new Set(o.history.map(c=>c.id));
  for(const [i,c] of r.commands.entries()){
   if(!c||!id(c.id)||seen.has(c.id)||c.epoch!==o.epoch||c.expectedVersion!==o.advancedRevision+i)return denied("duplicate or stale command");
   // Shared safety actions must use the native authority; no second independent safety writer.
   if(["pause","resume"].includes(c.type))return denied("shared safety action required");
   seen.add(c.id);
  }
  const history=[...o.history,...r.commands],after=replay({scope:scope(o),history});
  if(after.status!=="fixture-workspace-report"||after.version!==history.length||!same(after.scope,scope(o)))return denied("advanced domain rejected");
  const binding={schema:1,intent:r.intent,scope:SCOPE,...context(o),baseDigest:base,candidateDigest:hash(history),commandDigest};
  return candidate("advanced-append-review-candidate",{binding,commandCount:r.commands.length,requiresAtomicRecheck:true,requiresSharedReceipt:true});
 }catch{return denied("invalid evidence");}
}
// Re-evaluate against current independently read context and bytes; compare the entire reviewed binding.
export function recheckAdvancedAppend(review,request,current,options){
 const next=reviewAdvancedAppend(request,current,options);
 if(review?.status!=="advanced-append-review-candidate"||next.status!==review.status||!same(review.binding,next.binding)||review.commandCount!==next.commandCount)return denied("review changed before commit");
 return candidate("atomic-recheck-candidate",{binding:next.binding,commandCount:next.commandCount,requiresSharedReceipt:true});
}
