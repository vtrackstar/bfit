// Research-only physical accounting adapter, uses exact pinned attempt heads and workload projection. All scope/measurement conventions are fictional, no authority or writes.
function physicalAccounting(input,attempt,projection){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const qty=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=1e6;
 const nullable=x=>x===null||qty(x);
 const sum=x=>x.reduce((n,v)=>n+v,0);
 const close=(a,b)=>Math.abs(a-b)<=1e-7;
 const key=x=>JSON.stringify([x.session,x.line,x.bout]);
 try{
 if(!exact(input,["scope","plan","revision","from","to","bouts","observations","externalOverlapResolved"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||input.externalOverlapResolved!==true||!Array.isArray(input.bouts)||input.bouts.length<1||input.bouts.length>3000||!Array.isArray(input.observations))return hold("bounded reconciled fixture scope required");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(x=>x.plan!==input.plan||x.revision!==input.revision))return hold("observation revision or plan mismatch");
 const actuals=new Map(heads.map(x=>[key(x),x])),seen=new Set(),sessions=new Map(),rows=[],running=[],strength=[];
 for(const b of input.bouts){
  if(!exact(b,["session","line","bout","date","protocol","kind","basis","spec"])||![b.session,b.line,b.protocol].every(id)||!Number.isSafeInteger(b.bout)||b.bout<1||!date(b.date)||b.date<input.from||b.date>input.to||b.basis!=="total"||seen.has(key(b)))return hold("duplicate or invalid physical bout");
  if(sessions.has(b.session)&&sessions.get(b.session)!==b.date)return hold("session date mismatch");
  sessions.set(b.session,b.date);seen.add(key(b));
  const o=actuals.get(key(b));
  if(o&&(o.kind!==b.kind||o.basis!==b.basis||o.protocol!==b.protocol))return hold("noncomparable observation");
  const observed=o&&["completed","partial"].includes(o.status);
  const metric=k=>observed?attempt.metricValue(o,k):null;
  const base={session:b.session,line:b.line,bout:b.bout,date:b.date};
  const emit=(measure,amount,actualMetric)=>{if(amount!==null&&amount>0)rows.push({id:"fixture-exp-"+(rows.length+1),...input.scope,plan:input.plan,revision:input.revision,...base,measure,unit:projection.units[measure],amount,role:"develop",context:"fixture-context-"+measure.replaceAll("_","-"),source:"planned",kind:b.kind,basis:b.basis,protocol:b.protocol,mapping:"fixture-map-v1",actualMetric})};
  const s=b.spec;
  if(b.kind==="sprint"){
   if(!exact(s,["mode","runInM","timedZoneM","runOutM","totalM","scopeComplete","actualDistanceScope"])||!["fly","acceleration"].includes(s.mode)||![s.runInM,s.timedZoneM,s.runOutM,s.totalM].every(nullable)||typeof s.scopeComplete!=="boolean"||!["unknown","total-reviewed","components-only-reviewed"].includes(s.actualDistanceScope))return hold("unsupported sprint scope");
   let knownPlan,knownActual,completePlan,completeActual,runIn=null,zone=null;
   if(s.mode==="fly"){
    if(s.runInM===null||s.runInM<=0||s.timedZoneM===null||s.timedZoneM<=0)return hold("explicit fly segments required");
    const parts=[s.runInM,s.timedZoneM,s.runOutM];knownPlan=sum(parts.filter(x=>x!==null));
    if(s.scopeComplete&&s.runOutM===null)return hold("complete planned scope cannot omit run-out");
    if(s.totalM!==null&&(!s.scopeComplete||!close(s.totalM,knownPlan)))return hold("parent distance unresolved or conflicting");
    completePlan=s.scopeComplete;
    runIn=metric("run_in");zone=metric("timed_zone");const total=metric("distance");
    // Existing attempt contract has no run-out measure. Do not derive it or add parent to children.
    const knownChildren=sum([runIn,zone].filter(x=>x!==null));
    if([runIn,zone,total].some(x=>x!==null&&!qty(x)))return hold("actual distance out of bounds");
    if(total!==null&&(total+1e-7<knownChildren||(s.actualDistanceScope==="components-only-reviewed"&&runIn!==null&&zone!==null&&!close(total,knownChildren))))return hold("actual parent/child conflict");
    // Total metric is only a same-bout aggregate under explicit planned scope convention; actual completion not inferred.
    knownActual=total!==null?total:runIn!==null||zone!==null?knownChildren:null;
    completeActual=Boolean(observed&&o.status==="completed"&&((s.actualDistanceScope==="total-reviewed"&&total!==null)||(s.actualDistanceScope==="components-only-reviewed"&&runIn!==null&&zone!==null)));
    emit("sprint_run_in",s.runInM,"run_in");emit("max_velocity_fast_zone",s.timedZoneM,"timed_zone");
   }else{
    if(s.runInM!==null||s.timedZoneM!==null||s.runOutM!==null||s.totalM===null||s.totalM<=0||s.scopeComplete!==true)return hold("explicit acceleration distance required");
    knownPlan=s.totalM;completePlan=true;knownActual=metric("distance");if(knownActual!==null&&!qty(knownActual))return hold("actual distance out of bounds");completeActual=Boolean(observed&&o.status==="completed"&&knownActual!==null&&s.actualDistanceScope==="total-reviewed");
    emit("acceleration_distance",s.totalM,"distance");
   }
   running.push({...base,mode:s.mode,plannedKnownM:knownPlan,plannedComplete:completePlan,actualKnownM:knownActual,actualComplete:completeActual,actualRunInM:runIn,actualTimedZoneM:zone,measuredHighSpeedM:null});
  }else if(b.kind==="strength"){
   if(!exact(s,["reps","loadKg","implements","loadBasis","setClass","executionBasis"])||!Number.isSafeInteger(s.reps)||s.reps<1||s.reps>1000||!nullable(s.loadKg)||!["combined","per-implement"].includes(s.loadBasis)||!Number.isSafeInteger(s.implements)||s.implements<1||s.implements>2||!["work","warmup"].includes(s.setClass)||s.executionBasis!=="simultaneous-total-reps")return hold("explicit resistance counting convention required");
   // Only bilateral simultaneous total repetitions; sequential/unilateral, bodyweight and assistance excluded.
   const factor=s.loadBasis==="per-implement"?s.implements:1;
   const ar=metric("reps"),al=metric("load");if(ar!==null&&(!Number.isSafeInteger(ar)||ar<0||ar>1000)||al!==null&&!qty(al))return hold("actual resistance metric bounds");
   if(metric("assistance")!==null)return hold("assisted work requires separate accounting");
   const planned=s.loadKg===null?null:s.reps*s.loadKg*factor,actual=ar===null||al===null?null:ar*al*factor;
   if(s.setClass==="work")emit("strength_direct_sets",1,"strength_direct_set");
   strength.push({...base,setClass:s.setClass,plannedReps:s.reps,plannedVolumeLoadKg:planned,actualVolumeLoadKg:actual,actualQualifyingSet:s.setClass==="work"?metric("strength_direct_set"):null,actualStatus:o?.status??"unlogged"});
  }else return hold("unsupported modality");
 }
 if(heads.some(x=>!seen.has(key(x))))return hold("unmatched observation");
 const projected=projection.project({scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to,rows,observations:input.observations,complete:true});
 if(projected.status!=="fixture-projection")return hold("existing workload projection rejected mapping");
 const known=(list,k)=>{const xs=list.map(x=>x[k]).filter(x=>x!==null);return xs.length?sum(xs):null;};
 return {status:"REVIEW_REQUIRED",authority:"none",running:{bouts:running,plannedKnownM:known(running,"plannedKnownM"),plannedComplete:running.length>0&&running.every(x=>x.plannedComplete),actualKnownM:known(running,"actualKnownM"),actualComplete:running.length>0&&running.every(x=>x.actualComplete),measuredHighSpeedM:null},strength:{bouts:strength,plannedPhysicalWorkSets:strength.filter(x=>x.setClass==="work").length,plannedVolumeLoadKg:known(strength,"plannedVolumeLoadKg"),plannedVolumeCoverage:strength.filter(x=>x.plannedVolumeLoadKg!==null).length,actualKnownVolumeLoadKg:known(strength,"actualVolumeLoadKg"),actualVolumeCoverage:strength.filter(x=>x.actualVolumeLoadKg!==null).length,actualQualifyingWorkSets:known(strength,"actualQualifyingSet")},projection:projected,writeAuthorized:false};
 }catch{return hold("invalid accounting input")}
}
function accountingTests(attempt,projection){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const fly=(n=1,extra={})=>({session:"fixture-track",line:"fixture-fly",bout:n,date,protocol:"fixture-fly-protocol",kind:"sprint",basis:"total",spec:{mode:"fly",runInM:25,timedZoneM:15,runOutM:null,totalM:null,scopeComplete:false,actualDistanceScope:"unknown",...extra}});
 const lift=(n=1,extra={})=>({session:"fixture-gym",line:"fixture-lift",bout:n,date,protocol:"fixture-lift-protocol",kind:"strength",basis:"total",spec:{reps:10,loadKg:20,implements:2,loadBasis:"per-implement",setClass:"work",executionBasis:"simultaneous-total-reps",...extra}});
 const obs=(b,metrics,extra={})=>({id:"fixture-obs-"+b.line.slice(8)+"-"+b.bout,...scope,plan,revision,session:b.session,line:b.line,bout:b.bout,kind:b.kind,status:"completed",basis:b.basis,protocol:b.protocol,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...extra});
 const run=(bouts,observations=[],extra={})=>physicalAccounting({scope,plan,revision,from:date,to:"2027-01-10",bouts,observations,externalOverlapResolved:true,...extra},attempt,projection);
 const six=Array.from({length:6},(_,i)=>fly(i+1));
 const m=(x,k)=>x.projection.metrics.find(y=>y.measure===k);
 const cases=[
 ["240m known planned physical subtotal",()=>run(six).running.plannedKnownM===240],
 ["run-in 150 and timed zone 90 separate",()=>{const x=run(six);return m(x,"sprint_run_in").planned===150&&m(x,"max_velocity_fast_zone").planned===90}],
 ["six physical bouts not twelve",()=>run(six).running.bouts.length===6],
 ["unknown run-out means incomplete",()=>!run(six).running.plannedComplete],
 ["unlogged actual remains null",()=>run(six).running.actualKnownM===null],
 ["no inferred measured speed threshold",()=>run(six).running.measuredHighSpeedM===null],
 ["parent aggregate not added to components",()=>run([fly()],[obs(fly(),[["run_in",25,"m"],["timed_zone",15,"m"],["distance",42,"m"]])]).running.actualKnownM===42],
 ["parent conflict held",()=>run([fly()],[obs(fly(),[["run_in",25,"m"],["timed_zone",15,"m"],["distance",35,"m"]])]).status==="HOLD"],
 ["planned parent conflict held",()=>run([fly(1,{scopeComplete:true,runOutM:0,totalM:45})]).status==="HOLD"],
 ["explicit zero run-out complete plan",()=>run([fly(1,{scopeComplete:true,runOutM:0,totalM:40})]).running.plannedComplete],
 ["complete planned scope requires run-out",()=>run([fly(1,{scopeComplete:true})]).status==="HOLD"],
 ["partial actual no completion",()=>{const b=fly(1,{scopeComplete:true,runOutM:0});return !run([b],[obs(b,[["run_in",25,"m"],["timed_zone",15,"m"],["distance",40,"m"]],{status:"partial"})]).running.actualComplete}],
 ["complete planned scope does not establish actual scope",()=>{const b=fly(1,{scopeComplete:true,runOutM:0});return !run([b],[obs(b,[["run_in",25,"m"],["timed_zone",15,"m"],["distance",40,"m"]])]).running.actualComplete}],
 ["actual total explicitly reviewed independent of planned scope",()=>{const b=fly(1,{actualDistanceScope:"total-reviewed"});return run([b],[obs(b,[["distance",42,"m"]])]).running.actualComplete}],
 ["reviewed components-only scope conflict held",()=>{const b=fly(1,{actualDistanceScope:"components-only-reviewed"});return run([b],[obs(b,[["run_in",25,"m"],["timed_zone",15,"m"],["distance",42,"m"]])]).status==="HOLD"}],
 ["sequential unilateral convention held",()=>run([lift(1,{executionBasis:"sequential-per-side"})]).status==="HOLD"],
 ["unknown planned load coverage",()=>{const x=run([lift(),lift(2,{loadKg:null})]);return x.strength.plannedVolumeLoadKg===400&&x.strength.plannedVolumeCoverage===1}],
 ["correction replaces old head",()=>{const b=fly(),o=obs(b,[["run_in",25,"m"],["timed_zone",15,"m"]]);return run([b],[o,{...o,id:"fixture-correction",supersedes:o.id,metrics:[{key:"run_in",value:23,unit:"m"},{key:"timed_zone",value:14,unit:"m"}]}]).running.actualKnownM===37}],
 ["duplicate physical bout held",()=>run([fly(),fly()]).status==="HOLD"],
 ["unresolved external overlap held",()=>run([fly()],[],{externalOverlapResolved:false}).status==="HOLD"],
 ["three sets 20kg each hand 1200 kg-reps",()=>run([lift(1),lift(2),lift(3)]).strength.plannedVolumeLoadKg===1200],
 ["combined 40kg equivalent accounting",()=>run([lift(1,{loadBasis:"combined",loadKg:40})]).strength.plannedVolumeLoadKg===400],
 ["physical set count independent of implements",()=>run([lift(1),lift(2),lift(3)]).strength.plannedPhysicalWorkSets===3],
 ["warmup not counted as working set",()=>run([lift(),lift(2,{setClass:"warmup"})]).strength.plannedPhysicalWorkSets===1],
 ["actual load times actual reps",()=>{const b=lift();return run([b],[obs(b,[["reps",8,"repetitions"],["load",18,"kg"],["strength_direct_set",1,"sets"]])]).strength.actualKnownVolumeLoadKg===288}],
 ["missing reps not prescribed fallback",()=>{const b=lift();return run([b],[obs(b,[["load",20,"kg"]])]).strength.actualKnownVolumeLoadKg===null}],
 ["explicit zero load preserved",()=>{const b=lift();return run([b],[obs(b,[["reps",10,"repetitions"],["load",0,"kg"]])]).strength.actualKnownVolumeLoadKg===0}],
 ["no inferred qualifying set",()=>{const b=lift();return run([b],[obs(b,[["reps",10,"repetitions"],["load",20,"kg"]])]).strength.actualQualifyingWorkSets===null}],
 ["assistance held",()=>{const b=lift();return run([b],[obs(b,[["assistance",10,"kg"]])]).status==="HOLD"}],
 ["mixed sessions preserve dimensions",()=>{const x=run([...six,lift()]);return x.running.plannedKnownM===240&&x.strength.plannedVolumeLoadKg===400&&x.projection.sessions.length===2&&!x.writeAuthorized}],
 ["foreign protocol held",()=>run([lift()],[obs(lift(),[],{protocol:"fixture-wrong"})]).status==="HOLD"],
 ["unmatched observation held",()=>run([lift()],[obs(lift(2),[])]).status==="HOLD"]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {physicalAccounting,accountingTests};
