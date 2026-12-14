// Narrow typed mapping. No workload qualification, no inferred sport/intensity,
// no per-implement multiplication. Source units/basis retained in provenance.
const doseMap={reps:{kind:'strength',metric:'reps',unit:'repetitions',sourceUnit:'count'},hold:{kind:'other',metric:'hold',unit:'s',sourceUnit:'s'},distance:{kind:'other',metric:'distance',unit:'m',sourceUnit:'m'}};
const finite=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const loadShape=l=>l&&['kg','lb'].includes(l.unit)&&l.basis==='combined'&&Array.isArray(l.range)&&l.range.length===2&&l.range.every(v=>finite(v,10000)&&v>0)&&l.range[0]<=l.range[1];
export function sourceModality(s){
 const work=s.steps.filter(x=>x.kind==='work'),rest=s.steps.filter(x=>x.kind==='rest'),m=s.prescription,metric=s.protocol.metric;
 if(!Object.hasOwn(doseMap,metric)||m.kind!=='sets-'+metric||m.sideBasis!=='total'||s.protocol.method!=='manual'||s.protocol.unit!==doseMap[metric].sourceUnit||!work.length||work.length>1000||s.steps.length!==work.length+rest.length)return null;
 if(m.load!==null&&(metric!=='reps'||!loadShape(m.load)))return null;
 if(work.some(x=>x.dose?.kind!==metric||x.dose.sideBasis!=='total'||JSON.stringify(x.load)!==JSON.stringify(m.load)))return null;
 return {...doseMap[metric],dose:metric,loaded:m.load!==null,bouts:work.length};
}
export function measuredMetrics(modality,step,r){
 if(!modality||r?.kind!==modality.dose||r.sideBasis!=='total'||!finite(r.amount,modality.dose==='distance'?100000:86400)||(modality.dose!=='distance'&&!Number.isSafeInteger(r.amount)))return null;
 const metrics=[{key:modality.metric,value:r.amount,unit:modality.unit}];
 if(modality.loaded){
  if(!r.load||!loadShape(step.load)||r.load.unit!==step.load.unit||r.load.basis!==step.load.basis||!finite(r.load.value,20000))return null;
  metrics.push({key:'load',value:r.load.value*(r.load.unit==='lb'?.45359237:1),unit:'kg'});
 }else if(r.load!==null)return null;
 return metrics;
}
