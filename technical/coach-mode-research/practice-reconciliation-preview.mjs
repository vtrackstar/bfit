// Research-only exact step reconciliation. No automatic history writes or athlete impersonation.
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
function reconcilePracticeRecord(record,canonical,selection){
 const held=reason=>({state:"held",reason,historyPublished:false,writeAuthorized:false});
 try{
  if(!exact(selection,["stream","slot","step","attemptRevision","protocol","measurementScope","confirmed"])||selection.confirmed!==true||!id(selection.stream)||!id(selection.slot)||typeof selection.step!=="string"||selection.step.length>1200||selection.stream!==record.stream||selection.slot!==record.id||selection.attemptRevision!==canonical.attemptRevision)return held("stale-or-unconfirmed-mapping");
  const step=canonical.steps.find(s=>s.key===selection.step&&s.kind==="work"),ordinal=record.recordType==="heat"?record.repetition:record.attempt;
  if(!step||canonical.steps.filter(s=>s.kind==="work")[ordinal-1]?.key!==step.key)return held("wrong-work-step");
  if(!exact(selection.protocol,["id","version","method"])||selection.protocol.id!==canonical.protocol.id||selection.protocol.version!==canonical.protocol.version||selection.protocol.method!==canonical.protocol.method)return held("protocol-mismatch");
  // Heat clocks are manually captured, not electronic timing gates. A coach must
  // attest the actual measurement scope; no assumption from planned run-in/out.
  if(record.recordType!=="heat"||step.dose.kind!=="sprint"||canonical.protocol.metric!=="sprint-time"||canonical.protocol.unit!=="ms"||canonical.protocol.method!=="manual")return held("unsupported-measurement");
  const finish=record.splits?.at(-1);
  if(record.state!=="finished"||!Number.isSafeInteger(record.finishMilliseconds)||record.finishMilliseconds<=0||!finish?.capture||!finish.attributionHead||finish.cumulativeMilliseconds!==record.finishMilliseconds)return held("unresolved-timing");
  if(record.distanceUnit!=="m"||finish.distance!==step.dose.segmentMetres||selection.measurementScope!==step.dose.measurementScope)return held("geometry-mismatch");
  const proposed={kind:"sprint",segmentMetres:finish.distance,elapsedMilliseconds:record.finishMilliseconds,measurementScope:selection.measurementScope,runInMetres:null,runOutMetres:null};
  const actual=canonical.actuals.find(a=>a.step===step.key);
  let state,reason;
  if(actual?.status==="recorded"){
   state=JSON.stringify(actual.effectiveResult)===JSON.stringify(proposed)?"matching-actual":"conflicting-actual";
   reason=state==="matching-actual"?"retain-existing-no-duplicate":"explicit-resolution-required";
  }else if(actual){state="held";reason="existing-skipped-step";}
  else if(canonical.cursor.step!==step.key){state="held";reason="prior-steps-unresolved";}
  else{state="candidate";reason="explicit-athlete-admission-required";}
  return {state,reason,attempt:canonical.attempt,attemptRevision:canonical.attemptRevision,step:step.key,proposed,existing:actual?{status:actual.status,head:actual.head,result:actual.effectiveResult}:null,provenance:{capture:finish.capture,attributionHead:finish.attributionHead,protocol:selection.protocol,measurementScope:selection.measurementScope,source:"coach-manual-clock"},historyPublished:false,writeAuthorized:false};
 }catch{return held("invalid-mapping");}
}
export {reconcilePracticeRecord};
