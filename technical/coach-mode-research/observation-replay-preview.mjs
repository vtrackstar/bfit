// Accepted ledger replay boundary: derive effective results rather than trusting a
// caller-supplied result summary. Observation claims remain independently sourced.
function replayObservation(input,deps){
 const hold=()=>({status:"HOLD",authority:"none",evidence:null,writeAuthorized:false});
 try{
 if(!input||Object.keys(input).sort().join()!=="correction,observations,plannedProtocol,protocols")return hold();
 const c=input.correction,l=c?.ledger;
 if(!Array.isArray(c?.accepted)||!Array.isArray(c.incoming)||c.incoming.length||!Array.isArray(l?.accepted)||!Array.isArray(l.incoming)||l.incoming.length||c.baseCorrectionCount!==c.accepted.length||c.baseWorkoutCount!==l.accepted.length||l.baseCount!==l.accepted.length)return hold();
 const r=deps.actualCorrectionPreview(c,null,deps);
 if(r.status!=="REVIEW_REQUIRED")return hold();
 const a=deps.actualCorrectionPreview(c,{challenge:r.challenge,confirm:true},deps);
 if(a.status!=="REVIEWED_DRAFT_ONLY")return hold();
 const evidence={scope:a.draft.scope,plannedProtocol:input.plannedProtocol,manifest:l.acceptedManifest,effective:a.draft.effective,protocols:input.protocols,observations:input.observations};
 const v=deps.observationPreview(evidence);
 if(v.status!=="REVIEW_REQUIRED")return hold();
 return {status:"REVIEW_REQUIRED",authority:"none",evidence,counts:v.counts,writeAuthorized:false,deviceVerified:false};
 }catch{return hold();}
}
function observationReplayTests(deps){
 const tenant="fixture-org",subject="fixture-athlete",date="2027-01-05",scope={tenant,subject,program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-speed",revision:1,attempt:"fixture-attempt"};
 function f(){
  const prescription={date,session:"fixture-am",order:1,role:"main",kind:"nested-fly",dose:{outer:1,inner:1,timedMetres:20,statedAccelerationMetres:30,runInBasis:"per-repetition",runOutMetres:10,betweenRepsSeconds:null,betweenGroupsSeconds:null}};
  const manifestInput={manifestInput:{mode:"typed-or-sprint",input:{scope,prescription,setCount:null,betweenSetsSeconds:null}},policies:[]};
  const acceptedManifest=deps.sidedManifest(manifestInput,deps),step=acceptedManifest.steps[0].key,result={kind:"sprint",segmentMetres:20,elapsedMilliseconds:2100,measurementScope:"timed-zone-only",runInMetres:30,runOutMetres:10};
  const accepted=[{id:"fixture-start",step,action:"start",result:null},{id:"fixture-done",step,action:"complete",result}];
  const p={tenant,id:"fixture-gates",version:1,method:"electronic",metric:"sprint-time",unit:"ms",setup:"fixture-setup"};
  return {correction:{ledger:{manifestInput,acceptedManifest,accepted,baseCount:2,incoming:[]},accepted:[],incoming:[],baseCorrectionCount:0,baseWorkoutCount:2},plannedProtocol:{id:p.id,version:1,method:p.method,metric:p.metric,unit:p.unit},protocols:[p],observations:[{attempt:scope.attempt,step,head:"fixture-done",method:"electronic",source:"athlete-reported",protocol:{id:p.id,version:1},quality:"measured"}]};
 }
 const run=x=>replayObservation(x,deps);
 const corrected=x=>{const e=x.correction.ledger.accepted[1];x.correction.accepted=[{id:"fixture-correction",step:e.step,previous:e.id,actor:subject,reason:"entry-error",result:{...e.result,elapsedMilliseconds:2200}}];x.correction.baseCorrectionCount=1;return x;};
 const cases=[
 ["actual generator and ledger supply measured result",()=>{const r=run(f());return r.evidence.effective[0].effectiveResult.elapsedMilliseconds===2100&&r.counts.comparable===1}],
 ["tampered manifest denied",()=>{const x=f();x.correction.ledger.acceptedManifest.steps[0].dose.segmentMetres=40;return run(x).status==="HOLD"}],
 ["invalid measured sprint scope denied",()=>{const x=f();x.correction.ledger.accepted[1].result.measurementScope="prescribed-segment";return run(x).status==="HOLD"}],
 ["uncommitted events denied",()=>{const x=f();x.correction.ledger.incoming.push(x.correction.ledger.accepted[0]);return run(x).status==="HOLD"}],
 ["stale provenance head denied after correction",()=>run(corrected(f())).status==="HOLD"],
 ["corrected value visible but unclassified without attribution",()=>{const x=corrected(f());x.observations=[];const r=run(x);return r.evidence.effective[0].effectiveResult.elapsedMilliseconds===2200&&r.counts.unclassified===1}],
 ["corrected value reattested under exact head",()=>{const x=corrected(f());x.observations[0].head="fixture-correction";const r=run(x);return r.counts.comparable===1&&r.evidence.effective[0].originalResult.elapsedMilliseconds===2100}],
 ["replayed result enters authorized coach view",()=>{const e=run(f()).evidence,roster={tenant,actor:"fixture-coach",action:"analytics",asOf:date,rosterRevision:1,permissionRevision:1,athletes:[{tenant,id:subject,name:"Athlete",active:true,memberships:[]}],grants:[{tenant,actor:"fixture-coach",athlete:subject,actions:["analytics"],from:date,through:null}]};const r=deps.coachObservationSummary({athletes:[subject],from:date,through:date},{roster,slots:[{tenant,athlete:subject,assignment:scope.assignment,block:scope.block,date,plannedWork:1,evidence:e}]},deps);return r.summary.athletes[0].series[0].points[0].value===2100}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {replayObservation,observationReplayTests};
