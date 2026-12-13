// Research-only typed and sprint execution manifest. No live timing or measurement.
// Scope and selected set count must come from an independently verified assignment.
function modalityManifest(input,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",steps:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const rest=x=>x===null||int(x,0,3600);
 try{
 if(!exact(input,["scope","prescription","setCount","betweenSetsSeconds"])||!exact(input.scope,["tenant","subject","program","assignment","block","revision","attempt"])||!["tenant","subject","program","assignment","block","attempt"].every(k=>id(input.scope[k]))||!int(input.scope.revision,1,1e9)||!rest(input.betweenSetsSeconds))return hold("explicit assignment and recovery required");
 const p=deps.typedDose(input.prescription)??deps.groupedDose(input.prescription);
 if(!p||p.role==="unknown")return hold("unresolved prescription");
 const s=input.scope,scope={tenant:s.tenant,subject:s.subject,program:s.program,assignment:s.assignment,block:s.block,revision:s.revision,attempt:s.attempt};
 const steps=[],keys=new Set();
 function append(kind,path,fields){
  const key=JSON.stringify([scope.tenant,scope.subject,scope.program,scope.assignment,scope.block,scope.revision,scope.attempt,kind,...path]);
  if(keys.has(key))throw Error("duplicate step");keys.add(key);steps.push({key,kind,...fields});
 }
 function recovery(path,boundary,seconds){
  append("rest",path,{boundary,seconds,afterWork:steps.at(-1).key,requiresReview:seconds===null});
 }
 let geometry=null;
 if(Object.hasOwn(p,"sets")){
  if(p.kind==="total-reps"){
   if(input.setCount!==null||input.betweenSetsSeconds!==null)return hold("total reps has no inferred sets or rest");
  }else if(!int(input.setCount,p.sets[0],p.sets[1]))return hold("explicit set count within prescribed range required");
  const count=p.kind==="total-reps"?1:input.setCount,kind=p.kind==="sets-hold"?"hold":p.kind==="sets-distance"?"distance":"reps";
  for(let i=1;i<=count;i++){
   append("work",["typed",i],{exercise:p.exercise,set:p.kind==="total-reps"?null:i,dose:{kind,range:[...p.dose],sideBasis:p.sideBasis,scope:p.kind==="total-reps"?"total":"per-set"},load:p.load,notes:p.notes});
   if(i<count)recovery(["typed",i,i+1],"between-sets",input.betweenSetsSeconds);
  }
 }else{
  if(input.setCount!==null||input.betweenSetsSeconds!==null)return hold("sprint structure cannot use strength set overrides");
  const d=p.dose,groups=[];
  if(p.kind==="acceleration-series"){
   for(const g of d.groups)groups.push({count:g.count,metres:g.metres,runInMetres:null,runOutMetres:null});
   geometry={kind:"acceleration",terrain:d.terrain,resistance:d.resistance,measurementScope:"prescribed-segment"};
  }else if(p.kind==="nested-fly"){
   // Unknown acceleration basis must never silently become a per-rep distance.
   if(d.runInBasis!=="per-repetition"||d.runOutMetres===null)return hold("fly run-in or run-out geometry unresolved");
   for(let i=0;i<d.outer;i++)groups.push({count:d.inner,metres:d.timedMetres,runInMetres:d.statedAccelerationMetres,runOutMetres:d.runOutMetres});
   geometry={kind:"fly",measurementScope:"timed-zone-only"};
  }else return hold("isometric circuit station definitions unresolved");
  for(let g=0;g<groups.length;g++){
   const v=groups[g];
   for(let i=1;i<=v.count;i++){
    append("work",["sprint",g+1,i],{group:g+1,repetition:i,dose:{kind:"sprint",sideBasis:"total",segmentMetres:v.metres,runInMetres:v.runInMetres,runOutMetres:v.runOutMetres,measurementScope:geometry.measurementScope},load:null});
    if(i<v.count)recovery(["sprint",g+1,i,g+1,i+1],"between-repetitions",d.betweenRepsSeconds);
    else if(g+1<groups.length)recovery(["sprint",g+1,i,g+2,1],"between-groups",d.betweenGroupsSeconds);
   }
  }
 }
 if(!steps.length||steps.length>1999)return hold("manifest bound");
 return {status:"REVIEW_REQUIRED",authority:"none",scope,prescription:p,steps,geometry,unknownRest:steps.filter(s=>s.kind==="rest"&&s.seconds===null).length,knownRestSubtotalSeconds:steps.filter(s=>s.kind==="rest"&&s.seconds!==null).reduce((n,s)=>n+s.seconds,0),totalElapsedSeconds:null,executionAuthorized:false,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid modality manifest");}
}
function modalityManifestTests(deps){
 const scope={tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",assignment:"fixture-assignment",block:"fixture-block",revision:1,attempt:"fixture-attempt"};
 const ctx={date:"2027-01-04",session:"fixture-am",order:1,role:"main"};
 const lift={...ctx,exercise:"Squat",kind:"sets-reps",sets:[3,4],dose:[5,8],sideBasis:"total",load:{range:[50,60],unit:"kg",basis:"combined"},notes:""};
 const acc={...ctx,kind:"acceleration-series",dose:{groups:[{count:2,metres:10},{count:3,metres:20}],betweenRepsSeconds:60,betweenGroupsSeconds:180,terrain:null,resistance:null}};
 const fly={...ctx,kind:"nested-fly",dose:{outer:2,inner:3,timedMetres:20,statedAccelerationMetres:30,runInBasis:"per-repetition",runOutMetres:10,betweenRepsSeconds:120,betweenGroupsSeconds:240}};
 const f=(p=lift,count=3,rest=90)=>({scope:{...scope},prescription:JSON.parse(JSON.stringify(p)),setCount:count,betweenSetsSeconds:rest});
 const run=x=>modalityManifest(x,deps),work=r=>r.steps.filter(s=>s.kind==="work");
 const cases=[
 ["strength range retained per selected set",()=>{const r=run(f());return work(r).length===3&&work(r).every(s=>s.dose.range.join()==="5,8"&&s.load.range.join()==="50,60")}],
 ["explicit four-set selection",()=>work(run(f(lift,4))).length===4],
 ["set count outside range held",()=>run(f(lift,5)).status==="HOLD"],
 ["set count not guessed",()=>run(f(lift,null)).status==="HOLD"],
 ["strength recovery exact",()=>run(f()).knownRestSubtotalSeconds===180],
 ["total reps not converted to sets",()=>{const r=run(f({...lift,kind:"total-reps",sets:null},null,null));return work(r).length===1&&work(r)[0].set===null&&work(r)[0].dose.scope==="total"}],
 ["total reps cannot invent rest",()=>run(f({...lift,kind:"total-reps",sets:null},null,30)).status==="HOLD"],
 ["per-side hold preserved",()=>work(run(f({...lift,kind:"sets-hold",sideBasis:"per-leg"})))[0].dose.sideBasis==="per-leg"],
 ["distance dose not reps",()=>work(run(f({...lift,kind:"sets-distance",load:null,dose:[10,15]})))[0].dose.kind==="distance"],
 ["acceleration ladder distances preserved",()=>work(run(f(acc,null,null))).map(s=>s.dose.segmentMetres).join()==="10,10,20,20,20"],
 ["acceleration rest boundaries",()=>run(f(acc,null,null)).steps.filter(s=>s.kind==="rest").map(s=>s.seconds).join()==="60,180,60,60"],
 ["unknown terrain and resistance retained",()=>{const r=run(f(acc,null,null));return r.geometry.terrain===null&&r.geometry.resistance===null}],
 ["fly zones remain distinct",()=>{const w=work(run(f(fly,null,null)));return w.length===6&&w.every(s=>s.dose.segmentMetres===20&&s.dose.runInMetres===30&&s.dose.runOutMetres===10&&s.dose.measurementScope==="timed-zone-only")}],
 ["fly group boundaries exact",()=>run(f(fly,null,null)).steps.filter(s=>s.kind==="rest").map(s=>s.seconds).join()==="120,120,240,120,120"],
 ["unknown fly geometry held",()=>run(f({...fly,dose:{...fly.dose,runInBasis:"unknown",runOutMetres:null}},null,null)).status==="HOLD"],
 ["undefined iso circuit held",()=>run(f({...ctx,kind:"isometric-circuit",dose:{statedCount:3,statedSeconds:20,basis:"unknown",stationDefinitions:null,recoverySeconds:null}},null,null)).status==="HOLD"],
 ["no strength override on sprint",()=>run(f(acc,3,null)).status==="HOLD"],
 ["no final recovery",()=>run(f(fly,null,null)).steps.at(-1).kind==="work"],
 ["unique scoped identities",()=>{const x=f(fly,null,null),a=run(x);x.scope.attempt="fixture-new";return new Set([...a.steps,...run(x).steps].map(s=>s.key)).size===a.steps.length*2}],
 ["no execution or elapsed inference",()=>{const r=run(f());return !r.executionAuthorized&&!r.writeAuthorized&&!r.assignmentAuthorized&&r.totalElapsedSeconds===null}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {modalityManifest,modalityManifestTests};
