// Research-only read model over accepted workout events and corrections.
// No estimated workload, adherence score, limb symmetry score, competition ranking or actual write.
function actualSummaryPreview(input,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",summary:null,writeAuthorized:false});
 try{
 if(!input||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.incoming.length||input.baseCorrectionCount!==input.accepted.length||input.baseWorkoutCount!==input.ledger?.accepted?.length)return hold("accepted snapshot only");
 const p=deps.actualCorrectionPreview(input,null,deps);
 if(p.status!=="REVIEW_REQUIRED")return hold("correction replay held");
 const q=deps.actualCorrectionPreview(input,{challenge:p.challenge,confirm:true},deps);
 if(q.status!=="REVIEWED_DRAFT_ONLY"||!q.draft)return hold("accepted replay held");
 const steps=new Map(input.ledger.acceptedManifest.steps.map(s=>[s.key,s]));
 const effective=new Map(q.draft.effective.map(a=>[a.step,a])),buckets=new Map(),sprint=new Map(),loadBuckets=new Map();
 const counts={plannedWork:0,recordedWork:0,skippedWork:0,unrecordedWork:0,plannedRest:0,recordedRest:0,skippedRest:0,unrecordedRest:0,correctedSteps:0};
 let restSeconds=0,knownRestCount=0;
 for(const step of steps.values()){
  const a=effective.get(step.key),kind=step.kind==="rest"?"Rest":"Work";
  counts["planned"+kind]++;
  if(!a){counts["unrecorded"+kind]++;continue;}
  if(a.correctionCount)counts.correctedSteps++;
  if(a.status==="skipped"){counts["skipped"+kind]++;continue;}
  counts["recorded"+kind]++;
  const r=a.effectiveResult;
  if(step.kind==="rest"){restSeconds+=r.seconds;knownRestCount++;continue;}
  if(r.kind==="sprint"){
   const key=JSON.stringify([r.measurementScope]),b=sprint.get(key)??{measurementScope:r.measurementScope,recorded:0,segmentMetres:0,measuredTimeCount:0,elapsedMilliseconds:0,runInCount:0,runInMetres:0,runOutCount:0,runOutMetres:0};
   b.recorded++;b.segmentMetres+=r.segmentMetres;
   if(r.elapsedMilliseconds!==null){b.measuredTimeCount++;b.elapsedMilliseconds+=r.elapsedMilliseconds;}
   if(r.runInMetres!==null){b.runInCount++;b.runInMetres+=r.runInMetres;}
   if(r.runOutMetres!==null){b.runOutCount++;b.runOutMetres+=r.runOutMetres;}
   sprint.set(key,b);continue;
  }
  const side=step.side??null;
  // A non-total aggregate without a named side is deliberately not multiplied.
  const key=JSON.stringify([r.kind,r.sideBasis,side]),b=buckets.get(key)??{kind:r.kind,sideBasis:r.sideBasis,side,recorded:0,amount:0};
  b.recorded++;b.amount+=r.amount;buckets.set(key,b);
  // Only directly recorded, combined mass on total-repetition work is eligible.
  // Per-implement, relative, bodyweight, unilateral and missing-load cases are excluded.
  if(r.kind==="reps"&&r.sideBasis==="total"&&side===null&&r.load?.basis==="combined"){
   const k=r.load.unit,v=loadBuckets.get(k)??{unit:k,recordedSetsOrBouts:0,repMassProduct:0};
   v.recordedSetsOrBouts++;v.repMassProduct+=r.amount*r.load.value;loadBuckets.set(k,v);
  }
 }
 const round=n=>Math.round(n*1000)/1000;
 const measurements=[...buckets.values()].map(b=>({...b,amount:round(b.amount)}));
 const sprintMeasurements=[...sprint.values()].map(b=>({...b,segmentMetres:round(b.segmentMetres),runInMetres:b.runInCount?round(b.runInMetres):null,runOutMetres:b.runOutCount?round(b.runOutMetres):null,elapsedMilliseconds:b.measuredTimeCount?b.elapsedMilliseconds:null}));
 return {status:"REVIEW_REQUIRED",authority:"none",scope:q.draft.scope,summary:{counts,measurements,sprintMeasurements,combinedRepMassSubtotals:[...loadBuckets.values()].map(b=>({...b,repMassProduct:round(b.repMassProduct)})),recordedRest:{count:knownRestCount,seconds:knownRestCount?restSeconds:null},totalElapsedSeconds:null},writeAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid accepted summary");}
}
function actualSummaryTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const ctx={date:"2027-01-04",session:"fixture-am",order:1,role:"main"};
 const f=(side="total",kind="sets-reps")=>{
  const manifestInput={mode:"typed-or-sprint",input:{scope:{...scope},prescription:{...ctx,exercise:"Squat",kind,sets:[2,2],dose:[5,8],sideBasis:side,load:null,notes:""},setCount:2,betweenSetsSeconds:60}};
  const base=deps.multimodalManifest(manifestInput,deps),m={manifestInput,policies:side==="total"?[]:base.steps.filter(s=>s.kind==="work").map(s=>({step:s.key,order:["left","right"],betweenSidesSeconds:15}))};
  return setup(m);
 };
 const setup=m=>({ledger:{manifestInput:m,acceptedManifest:deps.sidedManifest(m,deps),accepted:[],baseCount:0,incoming:[]},accepted:[],incoming:[],baseCorrectionCount:0,baseWorkoutCount:0});
 const e=(x,n,i,action,result=null)=>({id:"fixture-event-"+n,step:x.ledger.acceptedManifest.steps[i].key,action,result});
 const r=(amount,side="total",load={value:50,unit:"kg",basis:"combined"})=>({kind:"reps",amount,sideBasis:side,load});
 const accept=(x,events)=>{x.ledger.accepted=events;x.ledger.baseCount=events.length;x.baseWorkoutCount=events.length;return x;};
 const run=x=>actualSummaryPreview(x,deps);
 const two=()=>{const x=f();return accept(x,[e(x,1,0,"start"),e(x,2,0,"complete",r(6)),e(x,3,1,"start"),e(x,4,1,"complete",{seconds:50}),e(x,5,2,"start"),e(x,6,2,"complete",r(5))]);};
 const correction=x=>({id:"fixture-correction",step:x.ledger.acceptedManifest.steps[0].key,previous:"fixture-event-2",actor:"fixture-athlete",reason:"entry-error",result:r(8)});
 const cases=[
 ["accepted correction counted once instead of original",()=>{const x=two();x.accepted=[correction(x)];x.baseCorrectionCount=1;const s=run(x).summary;return s.measurements[0].amount===13&&s.counts.correctedSteps===1&&s.combinedRepMassSubtotals[0].repMassProduct===650}],
 ["unaccepted correction cannot enter accepted summary",()=>{const x=two();x.incoming=[correction(x)];return run(x).status==="HOLD"}],
 ["recorded rest separate from work and elapsed",()=>{const s=run(two()).summary;return s.recordedRest.seconds===50&&s.totalElapsedSeconds===null}],
 ["missing results not zero",()=>{const s=run(f()).summary;return s.counts.unrecordedWork===2&&!s.measurements.length&&s.recordedRest.seconds===null}],
 ["skip distinct from measured zero",()=>{const x=f();accept(x,[e(x,1,0,"skip"),e(x,2,1,"skip"),e(x,3,2,"start"),e(x,4,2,"complete",r(0))]);const s=run(x).summary;return s.counts.recordedWork===1&&s.counts.skippedWork===1&&s.measurements[0].amount===0}],
 ["mixed units not combined",()=>{const x=two();x.ledger.accepted[5].result.load.unit="lb";const a=run(x).summary.combinedRepMassSubtotals;return a.length===2&&a[0].unit==="kg"&&a[1].unit==="lb"}],
 ["per-implement mass not multiplied",()=>{const x=two();x.ledger.accepted[1].result.load.basis="per-implement";return run(x).summary.combinedRepMassSubtotals[0].repMassProduct===250}],
 ["unilateral sides separate without volume product",()=>{const x=f("per-leg");accept(x,[e(x,1,0,"start"),e(x,2,0,"complete",r(7,"per-leg")),e(x,3,1,"skip"),e(x,4,2,"start"),e(x,5,2,"complete",r(5,"per-leg"))]);const s=run(x).summary;return s.measurements.map(b=>b.side+":"+b.amount).join()==="left:7,right:5"&&s.combinedRepMassSubtotals.length===0}],
 ["corrected sprint time uses accepted head and no inferred geometry",()=>{const m={manifestInput:{mode:"typed-or-sprint",input:{scope:{...scope},prescription:{...ctx,kind:"nested-fly",dose:{outer:1,inner:2,timedMetres:20,statedAccelerationMetres:30,runInBasis:"per-repetition",runOutMetres:10,betweenRepsSeconds:90,betweenGroupsSeconds:null}},setCount:null,betweenSetsSeconds:null}},policies:[]},x=setup(m),v={kind:"sprint",segmentMetres:20,elapsedMilliseconds:2200,measurementScope:"timed-zone-only",runInMetres:null,runOutMetres:null};accept(x,[e(x,1,0,"start"),e(x,2,0,"complete",v)]);x.accepted=[{...correction(x),result:{...v,elapsedMilliseconds:2100}}];x.baseCorrectionCount=1;const s=run(x).summary.sprintMeasurements[0];return s.elapsedMilliseconds===2100&&s.runInMetres===null&&s.runOutMetres===null&&s.segmentMetres===20}],
 ["invalid correction never summarized",()=>{const x=two();x.accepted=[{...correction(x),previous:"fixture-other"}];x.baseCorrectionCount=1;return run(x).status==="HOLD"}],
 ["no plan or history writes",()=>{const a=run(two());return !a.writeAuthorized&&!a.actualHistoryChanged}],
 ["input unchanged",()=>{const x=two(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {actualSummaryPreview,actualSummaryTests};
