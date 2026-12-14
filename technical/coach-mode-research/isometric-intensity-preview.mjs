// Explicit intensity semantics for a pinned isometric hold, research only.
// This is a compatibility preview, not an extra writer, MVC assessment,
// prescription generator, or evidence of measured force from perceived effort.
import {createHash} from 'node:crypto';
import {normalizeMeasuredResult} from './workout-ledger-preview.mjs';
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(v=>Object.hasOwn(o,v));
const id=x=>typeof x==='string'&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const number=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max&&Math.abs(v*1000-Math.round(v*1000))<1e-7;
const percent=v=>number(v,100);
const held=reason=>({status:'held',reason,writeAuthorized:false,trainingAuthorized:false});
const validScope=s=>exact(s,['tenant','subject','attempt','revision','protocol'])&&[s.tenant,s.subject,s.attempt,s.protocol].every(id)&&Number.isSafeInteger(s.revision)&&s.revision>=1;
function stepOk(s){
 return s?.kind==='work'&&typeof s.key==='string'&&s.key.length>0&&s.key.length<=1200&&s.dose?.kind==='hold'&&s.load===null&&
 (s.dose.sideBasis==='total'&&!s.side||['per-side','per-arm','per-leg'].includes(s.dose.sideBasis)&&['left','right'].includes(s.side)&&s.measurementScope==='one-named-side');
}
// Force reference is deliberately scoped to a specific person, test protocol,
// named side and test identity. No force reference derived from body weight,
// prescribed percentage or a text note. This fixture does not verify a device.
function referenceOk(r,s,step){
 return exact(r,['id','tenant','subject','protocol','side','forceNewtons'])&&id(r.id)&&r.tenant===s.tenant&&r.subject===s.subject&&r.protocol===s.protocol&&r.side===(step.side??null)&&number(r.forceNewtons,100000)&&r.forceNewtons>0;
}
function targetOk(t,s,step){
 if(t===null)return true;
 if(!exact(t,['basis','range','reference'])||!Array.isArray(t.range)||t.range.length!==2||!t.range.every(percent)||t.range[0]<=0||t.range[0]>t.range[1])return false;
 return t.basis==='perceived-max-effort-percent'?t.reference===null:t.basis==='measured-mvc-percent'&&referenceOk(t.reference,s,step);
}
export function isometricIntensityPreview(input,scope,step){
 try{
  if(!validScope(scope)||!stepOk(step)||!exact(input,['scope','stepKey','target','confirmed'])||JSON.stringify(input.scope)!==JSON.stringify(scope)||input.stepKey!==step.key||input.confirmed!==true||!targetOk(input.target,scope,step))return held('explicit hold, scope and intensity basis required');
  const context={scope:structuredClone(scope),step:structuredClone(step),target:structuredClone(input.target)};
  return {status:'isometric-intensity-preview-only',context,digest:hash(context),writeAuthorized:false,trainingAuthorized:false};
 }catch{return held('invalid intensity target');}
}
export function isometricActualPreview(input,review,scope,step){
 try{
  if(!validScope(scope)||!stepOk(step)||review?.status!=='isometric-intensity-preview-only'||hash(review.context)!==review.digest||JSON.stringify(review.context.scope)!==JSON.stringify(scope)||JSON.stringify(review.context.step)!==JSON.stringify(step)||!targetOk(review.context.target,scope,step)||!exact(input,['reviewDigest','result','effort'])||input.reviewDigest!==review.digest)return held('stale or foreign review');
  const result=normalizeMeasuredResult(step,input.result);
  if(!result||result.kind!=='hold'||result.load!==null)return held('invalid measured duration');
  let effort=null;const e=input.effort;
  if(e!==null){
   if(result.amount===0)return held('no effort measurement for zero-duration hold');
   if(e?.basis==='perceived-max-effort-percent'&&exact(e,['basis','percent'])&&percent(e.percent))effort={basis:e.basis,percent:e.percent,source:'self-reported'};
   else if(e?.basis==='measured-mvc-percent'&&exact(e,['basis','forceNewtons','reference'])&&number(e.forceNewtons,100000)&&referenceOk(e.reference,scope,step)){
    // Ratios above 100% are possible relative to a prior test; retain them,
    // rather than clamping or re-labeling them as a perceived rating.
    effort={basis:e.basis,forceNewtons:e.forceNewtons,reference:structuredClone(e.reference),percent:e.forceNewtons/e.reference.forceNewtons*100,source:'force-input'};
   }else return held('unsupported or ambiguous effort');
  }
  const target=review.context.target,sameBasis=target&&effort&&target.basis===effort.basis&&(target.basis!=='measured-mvc-percent'||JSON.stringify(target.reference)===JSON.stringify(effort.reference));
  const comparison=sameBasis?{basis:target.basis,targetRange:[...target.range],actualPercent:effort.percent}:null;
  // Duration is representable in the pinned consumer ledger, but intensity
  // is not. Do NOT project a partial result as the whole measured observation.
  return {status:'isometric-actual-preview-only',result:{...result,effort},target:structuredClone(target),comparison,destination:{status:target===null&&effort===null?'duration-only-compatible':'held-intensity-schema-required',metrics:target===null&&effort===null?[{key:'hold',value:result.amount,unit:'s'}]:null},writeAuthorized:false,trainingAuthorized:false};
 }catch{return held('invalid intensity observation');}
}
