// Research-only pinned execution manifest. Rest is a planned boundary, not elapsed time.
function visitManifest(input,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",steps:[],writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 if(!exact(input,["projectionInput","assignment","revision","attempt","routine","restPolicy"])||![input.assignment,input.attempt].every(id)||!Number.isSafeInteger(input.revision)||input.revision<1||input.revision>1e9||!(input.routine===null||exact(input.routine,["library","id","version"])&&id(input.routine.library)&&id(input.routine.id)&&Number.isSafeInteger(input.routine.version)&&input.routine.version>0&&input.routine.version<=1e9)||!["outer-inner-boundaries"].includes(input.restPolicy))return hold("explicit pinned context required");
 const p=deps.coachBlockProjection(input.projectionInput,deps.relativeLoadPreview);
 if(p.status!=="REVIEW_REQUIRED"||p.unresolved.length)return hold("unresolved block projection");
 const c=input.projectionInput,d=p.prescription.dose,scope={tenant:c.tenant,subject:c.subject,program:c.program,assignment:input.assignment,block:c.block,revision:input.revision,attempt:input.attempt};
 const steps=[],keys=new Set();
 const append=(kind,path,fields)=>{
  const key=JSON.stringify([scope.tenant,scope.subject,scope.program,scope.assignment,scope.block,scope.revision,scope.attempt,kind,...path]);
  if(keys.has(key))throw Error("duplicate identity");keys.add(key);steps.push({key,kind,...fields});
 };
 for(let i=0;i<p.visits.length;i++){
  const v=p.visits[i],next=p.visits[i+1],path=[v.station,v.round,v.option];
  append("work",path,{station:v.station,option:v.option,round:v.round,dose:v.dose,load:v.load,projection:v.projection});
  if(next){
   // Round-major: same round = inner station transition; next round = outer transition.
   // Station-major: same station = inner repeated visit; next station = outer transition.
   // Do not reuse station/round rest fields under inverted meanings: require both unknown
   // for station-major until a separate explicit repetition/transition rest model exists.
   if(d.traversal==="station-major"&&(d.stationRestSeconds!==null||d.roundRestSeconds!==null))return hold("station-major rest semantics need explicit separate policy");
   const outer=d.traversal==="round-major"?next.round!==v.round:next.station!==v.station;
   const seconds=d.traversal==="round-major"?(outer?d.roundRestSeconds:d.stationRestSeconds):null;
   append("rest",[...path,next.station,next.round,next.option],{boundary:outer?"outer":"inner",seconds,afterWork:steps[steps.length-1].key,requiresReview:seconds===null});
  }
 }
 if(!steps.length||steps.length>1999)return hold("manifest bound");
 const unknownRest=steps.filter(s=>s.kind==="rest"&&s.seconds===null).length;
 const timed=steps.filter(s=>s.kind==="work"&&["hold","activity"].includes(s.dose.kind));
 // Known timed subtotal is not total elapsed time. Per-side holds need a separate side execution policy.
 const timedWorkSubtotalSeconds=timed.filter(s=>s.dose.sideBasis==="total").reduce((n,s)=>n+s.dose.amount,0);
 const knownRestSubtotalSeconds=steps.filter(s=>s.kind==="rest"&&s.seconds!==null).reduce((n,s)=>n+s.seconds,0);
 return {status:"REVIEW_REQUIRED",authority:"none",scope,routine:input.routine,prescription:p.prescription,steps,unknownRest,timedWorkSubtotalSeconds,knownRestSubtotalSeconds,totalElapsedSeconds:null,executionAuthorized:false,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid manifest");}
}
function visitManifestTests(deps){
 const tenant="fixture-org",subject="fixture-athlete";
 const option=(id,kind="reps",amount=5)=>({id,exercise:"fixture-exercise",label:"Exercise",kind,amount,sideBasis:"total",load:null,notes:""});
 const f=()=>({assignment:"fixture-assignment",revision:1,attempt:"fixture-attempt",routine:null,restPolicy:"outer-inner-boundaries",projectionInput:{tenant,subject,program:"fixture-plan",block:"fixture-block",editableFrom:"2027-01-01",benchmarks:[],acceptedBenchmarks:[],prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",kind:"coach-block",dose:{mode:"circuit",rounds:3,traversal:"round-major",stationRestSeconds:20,roundRestSeconds:90,stations:[{id:"fixture-a",options:[option("fixture-oa")]},{id:"fixture-b",options:[option("fixture-ob","hold",15)]}]}},selections:[{station:"fixture-a",option:"fixture-oa",benchmark:null},{station:"fixture-b",option:"fixture-ob",benchmark:null}]}});
 const run=x=>visitManifest(x,deps);
 const tests=[
 ["six work and five recovery steps",()=>run(f()).steps.length===11&&run(f()).steps.filter(x=>x.kind==="work").length===6],
 ["rest boundary order exact",()=>run(f()).steps.filter(x=>x.kind==="rest").map(x=>x.seconds).join()==="20,90,20,90,20"],
 ["no terminal rest invented",()=>run(f()).steps.at(-1).kind==="work"],
 ["known rest subtotal 240 seconds",()=>run(f()).knownRestSubtotalSeconds===240],
 ["timed subtotal not elapsed",()=>run(f()).timedWorkSubtotalSeconds===45&&run(f()).totalElapsedSeconds===null],
 ["unknown rest preserved",()=>{const x=f();x.projectionInput.prescription.dose.stationRestSeconds=null;return run(x).unknownRest===3}],
 ["zero rest distinct from unknown",()=>{const x=f();x.projectionInput.prescription.dose.stationRestSeconds=0;return run(x).unknownRest===0&&run(x).steps[1].seconds===0}],
 ["station-major explicit nonnull rest held",()=>{const x=f();x.projectionInput.prescription.dose.traversal="station-major";return run(x).status==="HOLD"}],
 ["station-major unknown boundaries not guessed",()=>{const x=f(),d=x.projectionInput.prescription.dose;d.traversal="station-major";d.stationRestSeconds=null;d.roundRestSeconds=null;return run(x).unknownRest===5&&run(x).steps.filter(s=>s.kind==="work").map(s=>s.round).join()==="1,2,3,1,2,3"}],
 ["attempt and revision namespaces distinct",()=>{const x=f(),a=run(x).steps[0].key;x.revision++;const b=run(x).steps[0].key;x.attempt="fixture-second";return new Set([a,b,run(x).steps[0].key]).size===3}],
 ["athletes never share step identity",()=>{const x=f(),a=run(x).steps[0].key;x.projectionInput.subject="fixture-other";return a!==run(x).steps[0].key}],
 ["all steps unique",()=>new Set(run(f()).steps.map(s=>s.key)).size===11],
 ["per-side holds excluded from timed subtotal",()=>{const x=f();x.projectionInput.prescription.dose.stations[1].options[0].sideBasis="per-leg";return run(x).timedWorkSubtotalSeconds===0}],
 ["missing alternative choice held",()=>{const x=f();x.projectionInput.selections.pop();return run(x).status==="HOLD"}],
 ["pinned routine metadata retained",()=>{const x=f();x.routine={library:"fixture-library",id:"fixture-routine",version:2};return run(x).routine.version===2}],
 ["no authority or actual elapsed",()=>{const r=run(f());return !r.executionAuthorized&&!r.writeAuthorized&&!r.assignmentAuthorized&&r.totalElapsedSeconds===null}],
 ["immutable inputs",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {visitManifest,visitManifestTests};
