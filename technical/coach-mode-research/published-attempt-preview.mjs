// Research-only immutable occurrence publication resolver. Trusted input must come
// from authorized storage; no athlete-supplied prescription or inferred substitution.
function publishedAttemptPreview(input,deps){
 const hold=()=>({status:"HOLD",authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function checks(v){
  if(!Array.isArray(v)||v.length>100)return null;
  const seen=new Set();
  for(const c of v){
   if(!exact(c,["requirement","capability","alternative","state"])||!id(c.requirement)||!id(c.capability)||!(c.alternative===null||id(c.alternative))||c.state!=="available"||seen.has(c.requirement))return null;
   seen.add(c.requirement);
  }
  return v.map(c=>({requirement:c.requirement,capability:c.capability,alternative:c.alternative,state:c.state})).sort((a,b)=>a.requirement.localeCompare(b.requirement));
 }
 try{
 if(!exact(input,["assignment","publication","scope","occurrence"])||!exact(input.occurrence,["id","date"])||!id(input.occurrence.id)||!date(input.occurrence.date))return hold();
 const {assignment:a,publication:p,scope:s,occurrence:o}=input;
 if(!exact(a,["athlete","assignment","programRevision","state","location","checks"])||a.state!=="scheduled"||!id(a.athlete)||!id(a.assignment)||!rev(a.programRevision)||!(a.location===null||id(a.location)))return hold();
 if(!exact(s,["tenant","subject","program","assignment","block","revision","attempt"])||![s.tenant,s.subject,s.program,s.assignment,s.block,s.attempt].every(id)||!rev(s.revision)||s.subject!==a.athlete||s.assignment!==a.assignment||s.revision!==a.programRevision)return hold();
 if(!exact(p,["tenant","program","version","occurrence","date","blocks"])||p.tenant!==s.tenant||p.program!==s.program||p.version!==s.revision||p.occurrence!==o.id||p.date!==o.date||!Array.isArray(p.blocks)||!p.blocks.length||p.blocks.length>100)return hold();
 const accepted=checks(a.checks);if(!accepted)return hold();
 const blockIds=new Set();let match=null;
 for(const b of p.blocks){
  if(!exact(b,["id","variants"])||!id(b.id)||blockIds.has(b.id)||!Array.isArray(b.variants)||!b.variants.length||b.variants.length>40)return hold();
  blockIds.add(b.id);
  const variants=new Set(),patterns=new Set();
  for(const v of b.variants){
   if(!exact(v,["id","checks","body","protocol"])||!id(v.id)||variants.has(v.id))return hold();
   variants.add(v.id);
   const c=checks(v.checks);if(!c||patterns.has(JSON.stringify(c)))return hold();patterns.add(JSON.stringify(c));
   const protocol=v.protocol;
   if(!exact(protocol,["id","version","method","metric","unit"])||!id(protocol.id)||!rev(protocol.version)||!["manual","electronic"].includes(protocol.method)||!["reps","hold","distance","sprint-time"].includes(protocol.metric)||({reps:"count",hold:"s",distance:"m","sprint-time":"ms"})[protocol.metric]!==protocol.unit)return hold();
   const body=v.body;
   if(!exact(body,["prescription","setCount","betweenSetsSeconds","sidePolicy"]))return hold();
   const dose=deps.typedDose(body.prescription)??deps.groupedDose(body.prescription);
   if(!dose||dose.date!==o.date)return hold();
   if(b.id!==s.block||!eq(c,accepted))continue;
   const manifestInput={mode:"typed-or-sprint",input:{scope:s,prescription:dose,setCount:body.setCount,betweenSetsSeconds:body.betweenSetsSeconds}};
   const base=deps.multimodalManifest(manifestInput,deps);if(base.status!=="REVIEW_REQUIRED")return hold();
   const work=base.steps.filter(x=>x.kind==="work");
   if(!work.length||work.some(x=>(x.dose.kind==="sprint"?"sprint-time":x.dose.kind)!==protocol.metric))return hold();
   const unilateral=work.filter(x=>x.dose.sideBasis!=="total");
   if(unilateral.length?!exact(body.sidePolicy,["order","betweenSidesSeconds"]):body.sidePolicy!==null)return hold();
   const policies=unilateral.map(x=>({step:x.key,...body.sidePolicy})),manifestRequest={manifestInput,policies};
   const manifest=deps.sidedManifest(manifestRequest,deps);if(manifest.status!=="REVIEW_REQUIRED"||match)return hold();
   match={variant:v.id,protocol:{...protocol},checks:accepted,manifestRequest,manifest};
  }
 }
 if(!match)return hold();
 return {status:"REVIEW_REQUIRED",authority:"none",draft:{publication:{tenant:p.tenant,program:p.program,version:p.version,occurrence:p.occurrence,date:p.date,block:s.block},assignment:a.assignment,athlete:a.athlete,location:a.location,...match},writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold();}
}
function publishedAttemptTests(deps){
 const tenant="fixture-org",subject="fixture-athlete",program="fixture-plan",assignment="fixture-assignment",block="fixture-speed",occurrence={id:"fixture-day",date:"2027-01-05"};
 const check=(alternative=null)=>({requirement:"fixture-timing",capability:alternative?"fixture-stopwatch":"fixture-gates",alternative,state:"available"});
 const f=()=>{
 const scope={tenant,subject,program,assignment,block,revision:1,attempt:"fixture-attempt"};
 const body={prescription:{date:occurrence.date,session:"fixture-am",order:1,role:"main",kind:"nested-fly",dose:{outer:1,inner:2,timedMetres:20,statedAccelerationMetres:30,runInBasis:"per-repetition",runOutMetres:10,betweenRepsSeconds:90,betweenGroupsSeconds:null}},setCount:null,betweenSetsSeconds:null,sidePolicy:null};
 const variant=manual=>({id:manual?"fixture-manual-version":"fixture-electronic-version",checks:[check(manual?"fixture-manual":null)],body:JSON.parse(JSON.stringify(body)),protocol:{id:manual?"fixture-hand-timing":"fixture-gate-timing",version:1,method:manual?"manual":"electronic",metric:"sprint-time",unit:"ms"}});
 return {scope,occurrence:{...occurrence},assignment:{athlete:subject,assignment,programRevision:1,state:"scheduled",location:"fixture-west",checks:[check("fixture-manual")]},publication:{tenant,program,version:1,occurrence:occurrence.id,date:occurrence.date,blocks:[{id:block,variants:[variant(false),variant(true)]}]}};
 };
 const run=x=>publishedAttemptPreview(x,deps),cases=[
 ["explicit manual variant selects distinct protocol",()=>{const r=run(f());return r.draft.variant==="fixture-manual-version"&&r.draft.protocol.method==="manual"&&r.draft.manifest.geometry.measurementScope==="timed-zone-only"}],
 ["original electronic selection stays electronic",()=>{const x=f();x.assignment.checks=[check()];return run(x).draft.protocol.method==="electronic"}],
 ["manual and electronic protocol IDs distinct",()=>{const x=f(),a=run(x);x.assignment.checks=[check()];return a.draft.protocol.id!==run(x).draft.protocol.id}],
 ["no automatic fallback on missing variant",()=>{const x=f();x.publication.blocks[0].variants.pop();return run(x).status==="HOLD"}],
 ["unknown equipment held",()=>{const x=f();x.assignment.checks[0].state="unknown";return run(x).status==="HOLD"}],
 ["duplicate requirement held",()=>{const x=f();x.assignment.checks.push(check("fixture-manual"));return run(x).status==="HOLD"}],
 ["partial capability match insufficient",()=>{const x=f();x.assignment.checks[0].capability="fixture-gates";return run(x).status==="HOLD"}],
 ["ambiguous variant held",()=>{const x=f();x.publication.blocks[0].variants.push({...x.publication.blocks[0].variants[1],id:"fixture-duplicate"});return run(x).status==="HOLD"}],
 ["unpublished block held",()=>{const x=f();x.scope.block="fixture-late-block";return run(x).status==="HOLD"}],
 ["wrong publication version held",()=>{const x=f();x.publication.version=2;return run(x).status==="HOLD"}],
 ["wrong occurrence held",()=>{const x=f();x.publication.occurrence="fixture-other-day";return run(x).status==="HOLD"}],
 ["other athlete held",()=>{const x=f();x.scope.subject="fixture-other";return run(x).status==="HOLD"}],
 ["protected assignment held",()=>{const x=f();x.assignment.state="pending-offline";return run(x).status==="HOLD"}],
 ["protocol metric mismatch held",()=>{const x=f();Object.assign(x.publication.blocks[0].variants[1].protocol,{metric:"reps",unit:"count"});return run(x).status==="HOLD"}],
 ["unresolved fly geometry held",()=>{const x=f();x.publication.blocks[0].variants[1].body.prescription.dose.runInBasis="unknown";return run(x).status==="HOLD"}],
 ["approved variant may explicitly change prescription",()=>{const x=f();x.publication.blocks[0].variants[1].body.prescription.dose.inner=1;return run(x).draft.manifest.steps.filter(s=>s.kind==="work").length===1}],
 ["equipment-free exact variant works",()=>{const x=f();x.assignment.checks=[];x.publication.blocks[0].variants[1].checks=[];return run(x).status==="REVIEW_REQUIRED"}],
 ["unilateral strength retains side and rest",()=>{const x=f(),v=x.publication.blocks[0].variants[1];v.body={prescription:{date:occurrence.date,session:"fixture-am",order:1,role:"main",exercise:"Split squat",kind:"sets-reps",sets:[1,1],dose:[6,8],sideBasis:"per-leg",load:null,notes:""},setCount:1,betweenSetsSeconds:null,sidePolicy:{order:["left","right"],betweenSidesSeconds:15}};v.protocol={id:"fixture-rep-count",version:1,method:"manual",metric:"reps",unit:"count"};return run(x).draft.manifest.steps.map(s=>s.side??s.seconds).join()==="left,15,right"}],
 ["no authority or mutation",()=>{const x=f(),before=JSON.stringify(x),r=run(x);return JSON.stringify(x)===before&&!r.writeAuthorized&&!r.assignmentAuthorized}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {publishedAttemptPreview,publishedAttemptTests};
