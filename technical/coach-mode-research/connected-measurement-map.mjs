// Narrow typed mapping. No workload qualification, no inferred sport/intensity,
// no per-implement multiplication. Source units/basis retained in provenance.
import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,40);
const doseMap={reps:{kind:'strength',metric:'reps',unit:'repetitions',sourceUnit:'count'},hold:{kind:'other',metric:'hold',unit:'s',sourceUnit:'s'},distance:{kind:'other',metric:'distance',unit:'m',sourceUnit:'m'}};
const finite=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const loadShape=l=>l&&['kg','lb'].includes(l.unit)&&l.basis==='combined'&&Array.isArray(l.range)&&l.range.length===2&&l.range.every(v=>finite(v,10000)&&v>0)&&l.range[0]<=l.range[1];
export function sourceModality(s){
 const work=s.steps.filter(x=>x.kind==='work'),rest=s.steps.filter(x=>x.kind==='rest'),m=s.prescription,metric=s.protocol.metric;
 if(!work.length||work.length>1000||s.steps.length!==work.length+rest.length)return null;
 if(metric==='sprint-time'){
  const scope=m.kind==='nested-fly'?'timed-zone-only':m.kind==='acceleration-series'?'prescribed-segment':null;
  if(!scope||!['manual','electronic'].includes(s.protocol.method)||s.protocol.unit!=='ms'||work.some(x=>x.dose?.kind!=='sprint'||x.dose.sideBasis!=='total'||x.dose.measurementScope!==scope||x.load!==null||x.side))return null;
  return {kind:'sprint',dose:'sprint',measurementScope:scope,loaded:false,bouts:work.length,basis:'total'};
 }
 if(!Object.hasOwn(doseMap,metric)||m.kind!=='sets-'+metric||!['total','per-side','per-leg','per-arm'].includes(m.sideBasis)||s.protocol.method!=='manual'||s.protocol.unit!==doseMap[metric].sourceUnit)return null;
 if(m.load!==null&&(metric!=='reps'||!loadShape(m.load)))return null;
 if(work.some(x=>x.dose?.kind!==metric||x.dose.sideBasis!==m.sideBasis||JSON.stringify(x.load)!==JSON.stringify(m.load)))return null;
 if(m.sideBasis==='total'){if(work.some(x=>x.side||x.parentStep))return null;}
 else{
  // Only explicit paired named-side repetition/hold steps with the same
  // parent set; no split of a combined observation or inferred side.
  if(!['reps','hold'].includes(metric)||work.length%2)return null;
  const parents=new Set();
  for(let i=0;i<work.length;i+=2){const [a,b]=work.slice(i,i+2);if(typeof a.parentStep!=='string'||a.parentStep!==b.parentStep||parents.has(a.parentStep)||a.set!==b.set||a.measurementScope!=='one-named-side'||b.measurementScope!=='one-named-side'||!['left','right'].includes(a.side)||!['left','right'].includes(b.side)||a.side===b.side)return null;parents.add(a.parentStep);}
 }
 return {...doseMap[metric],dose:metric,loaded:m.load!==null,bouts:work.length,basis:m.sideBasis};
}
// An explicit block mapping binds a deterministic line namespace. Project
// named sides into distinct stable IDs and protocol identities; preserve
// original order/range in the immutable source envelope.
export function destinationLines(modality,binding,sourceOrder){
 if(modality.basis==='total')return [{id:binding.line,order:sourceOrder*2-1,kind:modality.kind,basis:'total',protocol:binding.protocol,bouts:modality.bouts}];
 return ['left','right'].map((side,i)=>({id:'fixture-side-'+digest([binding.line,side]),order:sourceOrder*2-1+i,kind:modality.kind,basis:side,protocol:'fixture-side-protocol-'+digest([binding.protocol,side]),bouts:modality.bouts/2}));
}
export function measuredMetrics(modality,step,r){
 if(modality?.dose==='sprint'){
  if(r?.kind!=='sprint'||r.measurementScope!==modality.measurementScope||!finite(r.segmentMetres,100000)||r.segmentMetres<=0||!(r.elapsedMilliseconds===null||Number.isSafeInteger(r.elapsedMilliseconds)&&r.elapsedMilliseconds>0)||!(r.runInMetres===null||finite(r.runInMetres,100000))||!(r.runOutMetres===null||finite(r.runOutMetres,100000)))return null;
  const fly=modality.measurementScope==='timed-zone-only';
  if(!fly&&(r.runInMetres!==null||r.runOutMetres!==null))return null;
  const metrics=[{key:fly?'timed_zone':'distance',value:r.segmentMetres,unit:'m'}];
  if(r.elapsedMilliseconds!==null)metrics.push({key:'elapsed',value:r.elapsedMilliseconds/1000,unit:'s'});
  if(fly&&r.runInMetres!==null)metrics.push({key:'run_in',value:r.runInMetres,unit:'m'});
  // No consumer run-out field: retain original in provenance, never add to timed distance.
  return metrics;
 }
 if(!modality||r?.kind!==modality.dose||r.sideBasis!==modality.basis||!finite(r.amount,modality.dose==='distance'?100000:86400)||(modality.dose!=='distance'&&!Number.isSafeInteger(r.amount)))return null;
 const metrics=[{key:modality.metric,value:r.amount,unit:modality.unit}];
 if(modality.loaded){
  if(!r.load||!loadShape(step.load)||r.load.unit!==step.load.unit||r.load.basis!==step.load.basis||!finite(r.load.value,20000))return null;
  metrics.push({key:'load',value:r.load.value*(r.load.unit==='lb'?.45359237:1),unit:'kg'});
 }else if(r.load!==null)return null;
 return metrics;
}
