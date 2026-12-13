// Research-only movement exposure accounting; no automatic performance, injury or authorization inference.
function movementPreview(input,attempt,projection){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const number=(x,max=10000)=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max;
 const count=x=>x===null||Number.isSafeInteger(x)&&x>=0&&x<=1000;
 const key=x=>JSON.stringify([x.session,x.line,x.bout]);
 const known=xs=>{const v=xs.filter(x=>x!==null);return v.length?v.reduce((n,x)=>n+x,0):null};
 try{
 if(!exact(input,["scope","plan","revision","from","to","bouts","observations"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||!Array.isArray(input.bouts)||!input.bouts.length||input.bouts.length>3000||!Array.isArray(input.observations))return hold("invalid fixture scope");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(x=>x.plan!==input.plan||x.revision!==input.revision))return hold("plan or revision mismatch");
 const actuals=new Map(heads.map(x=>[key(x),x])),seen=new Set(),sessions=new Map(),details=[],rows=[],bins=new Map();
 for(const b of input.bouts){
  if(!exact(b,["session","line","bout","date","protocol","kind","side","purpose","spec"])||![b.session,b.line,b.protocol].every(id)||!Number.isSafeInteger(b.bout)||b.bout<1||!date(b.date)||b.date<input.from||b.date>input.to||!["total","left","right"].includes(b.side)||!["develop","maintain","practice"].includes(b.purpose)||seen.has(key(b)))return hold("invalid or duplicate physical bout");
  if(sessions.has(b.session)&&sessions.get(b.session)!==b.date)return hold("session date conflict");
  sessions.set(b.session,b.date);seen.add(key(b));
  const o=actuals.get(key(b));
  if(o&&(o.kind!==b.kind||o.protocol!==b.protocol||o.basis!==b.side))return hold("incompatible observation");
  const active=Boolean(o&&["completed","partial"].includes(o.status));
  const raw=n=>o?attempt.metricValue(o,n):null;
  const metric=n=>active?raw(n):null;
  const s=b.spec;
  let measure,actualMetric,planned,actual,context,allowed,additional={};
  if(b.kind==="agility"){
   if(!exact(s,["task","plannedCount","cutAngleDegrees","cue","entrySpeedMps"])||!["braking","planned-cut","reactive"].includes(s.task)||!count(s.plannedCount)||s.task!=="planned-cut"&&s.plannedCount!==null&&s.plannedCount!==1||!number(s.cutAngleDegrees,180)||!number(s.entrySpeedMps,30)||!["none","visual","auditory","opponent","unknown"].includes(s.cue)||s.task==="planned-cut"&&s.cue!=="none"||s.task==="reactive"&&s.cue==="none")return hold("invalid agility convention");
   [measure,actualMetric]=({braking:["braking_trials","braking_trial"],"planned-cut":["planned_cuts","planned_cut_count"],reactive:["reactive_agility","reactive_trial"]})[s.task];
   planned=s.plannedCount;actual=metric(actualMetric);allowed=[actualMetric,"elapsed","distance"];
   if(!count(actual)||s.task!=="planned-cut"&&actual!==null&&actual>1)return hold("invalid actual agility count");
   context=[s.task,s.cutAngleDegrees,s.cue,s.entrySpeedMps];
   additional={elapsedSeconds:metric("elapsed"),distanceM:metric("distance"),prescribedEntrySpeedMps:s.entrySpeedMps,measuredEntrySpeedMps:null};
  }else if(b.kind==="mobility"){
   if(!exact(s,["mode","joint","plannedReps","plannedHoldSeconds","position"])||!["active","static"].includes(s.mode)||!id(s.joint)||!id(s.position)||!count(s.plannedReps)||!number(s.plannedHoldSeconds,3600)||s.mode==="active"&&s.plannedHoldSeconds!==null||s.mode==="static"&&s.plannedReps!==null)return hold("invalid mobility convention");
   [measure,actualMetric]=s.mode==="active"?["mobility_active","reps"]:["mobility_static","hold"];
   planned=s.mode==="active"?s.plannedReps:s.plannedHoldSeconds;actual=metric(actualMetric);allowed=[actualMetric,"elapsed"];
   if(s.mode==="active"?!count(actual):!number(actual,3600))return hold("invalid mobility observation");
   context=[s.mode,s.joint,s.position];additional={elapsedSeconds:metric("elapsed"),measuredRangeOfMotionDegrees:null};
  }else if(b.kind==="throw"||b.kind==="skill"){
   if(!exact(s,["task","plannedReps","implementKg","setting"])||!id(s.task)||!count(s.plannedReps)||!number(s.implementKg,1000)||!["technical","practice","competition","test"].includes(s.setting))return hold("invalid skill or throw convention");
   [measure,actualMetric]=b.kind==="throw"?["throw_repetitions","reps"]:["skill_practice","reps"];
   planned=s.plannedReps;actual=metric("reps");allowed=["reps","elapsed"];
   // Invalid attempts may retain reported exposure, but legacy qualified projection excludes them.
   const invalidReported=o?.status==="invalid"?raw("reps"):null;
   if(!count(actual)||!count(invalidReported))return hold("invalid recorded repetitions");
   context=[s.task,s.implementKg,s.setting];additional={invalidReportedReps:invalidReported,elapsedSeconds:metric("elapsed"),performanceResult:null};
  }else return hold("unsupported movement kind");
  if(o&&o.metrics.some(m=>!allowed.includes(m.key)))return hold("unmapped or conflicting observation metric");
  if(!number(additional.elapsedSeconds??null,86400)||!number(additional.distanceM??null,100000))return hold("actual metric bounds");
  const ctx=JSON.stringify([b.kind,b.protocol,b.side,b.purpose,measure,context]);
  if(!bins.has(ctx))bins.set(ctx,{id:"fixture-move-context-"+(bins.size+1),values:[]});
  const bin=bins.get(ctx);
  const item={session:b.session,line:b.line,bout:b.bout,date:b.date,kind:b.kind,protocol:b.protocol,side:b.side,purpose:b.purpose,measure,context,planned,actual,status:o?.status??"unlogged",...additional};
  details.push(item);bin.values.push(item);
  if(planned!==null&&planned>0)rows.push({id:"fixture-move-exp-"+(rows.length+1),...input.scope,plan:input.plan,revision:input.revision,session:b.session,line:b.line,bout:b.bout,date:b.date,measure,unit:projection.units[measure],amount:planned,role:b.purpose,context:bin.id,source:"planned",kind:b.kind,basis:b.side,protocol:b.protocol,mapping:"fixture-move-v1",actualMetric});
 }
 if(heads.some(x=>!seen.has(key(x))))return hold("unmatched observation");
 const mapped=new Set(rows.map(key));
 const projected=projection.project({scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to,rows,observations:input.observations.filter(x=>mapped.has(key(x))),complete:true});
 if(projected.status!=="fixture-projection")return hold("existing workload mapping rejected");
 return {status:"REVIEW_REQUIRED",authority:"none",details,views:[...bins].map(([k,b])=>{const [kind,protocol,side,purpose,measure,context]=JSON.parse(k),v=b.values;return {kind,protocol,side,purpose,measure,context,plannedKnown:known(v.map(x=>x.planned)),actualKnown:known(v.map(x=>x.actual)),actualCoverage:v.filter(x=>x.actual!==null).length,bouts:v.length,invalidReportedReps:known(v.map(x=>x.invalidReportedReps??null))};}),projection:projected,writeAuthorized:false};
 }catch{return hold("invalid or conflicting movement history")}
}
function movementTests(attempt,projection){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const b=(n=1,extra={})=>({session:"fixture-session",line:"fixture-movement",bout:n,date,protocol:"fixture-protocol",kind:"agility",side:"total",purpose:"develop",spec:{task:"planned-cut",plannedCount:3,cutAngleDegrees:90,cue:"none",entrySpeedMps:null},...extra});
 const mobility=(n,mode="active")=>b(n,{kind:"mobility",spec:{mode,joint:"fixture-hip",plannedReps:mode==="active"?8:null,plannedHoldSeconds:mode==="static"?30:null,position:"fixture-position"}});
 const skill=(n,kind="throw",kg=4)=>b(n,{kind,spec:{task:"fixture-task",plannedReps:5,implementKg:kg,setting:"technical"}});
 const obs=(x,metrics,extra={})=>({id:"fixture-obs-"+x.bout,...scope,plan,revision,session:x.session,line:x.line,bout:x.bout,kind:x.kind,status:"completed",basis:x.side,protocol:x.protocol,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...extra});
 const run=(bouts,observations=[])=>movementPreview({scope,plan,revision,from:date,to:"2027-01-10",bouts,observations},attempt,projection);
 const c=b(),br=b(2,{spec:{task:"braking",plannedCount:1,cutAngleDegrees:null,cue:"none",entrySpeedMps:5}}),re=b(3,{spec:{task:"reactive",plannedCount:1,cutAngleDegrees:null,cue:"visual",entrySpeedMps:null}});
 const tests=[
 ["separate cut braking reactive counts",()=>run([c,br,re]).views.map(x=>x.measure).join("|")==="planned_cuts|braking_trials|reactive_agility"],
 ["explicit cuts not inferred from elapsed",()=>run([c],[obs(c,[["elapsed",10,"s"]])]).views[0].actualKnown===null],
 ["recorded actual cuts independent from plan",()=>run([c],[obs(c,[["planned_cut_count",2,"cuts"]])]).views[0].actualKnown===2],
 ["braking count not inferred from distance",()=>run([br],[obs(br,[["distance",10,"m"]])]).views[0].actualKnown===null],
 ["reactive drill not automatic qualifying trial",()=>run([re],[obs(re,[])]).views[0].actualKnown===null],
 ["reactive cue retained",()=>run([re]).views[0].context[2]==="visual"],
 ["different cut angles separate",()=>run([c,b(2,{spec:{...c.spec,cutAngleDegrees:45}})]).views.length===2],
 ["side context separate",()=>run([c,b(2,{side:"left"})]).views.length===2],
 ["entry speed prescription not observation",()=>run([br]).details[0].measuredEntrySpeedMps===null],
 ["unknown count retained",()=>run([b(1,{spec:{...c.spec,plannedCount:null}})]).views[0].plannedKnown===null],
 ["mobility repetition versus hold",()=>run([mobility(1),mobility(2,"static")]).views.map(x=>x.measure).join("|")==="mobility_active|mobility_static"],
 ["mobility completion not ROM improvement",()=>run([mobility(1)],[obs(mobility(1),[["reps",8,"repetitions"]])]).details[0].measuredRangeOfMotionDegrees===null],
 ["static hold actual time",()=>run([mobility(1,"static")],[obs(mobility(1,"static"),[["hold",25,"s"]])]).views[0].actualKnown===25],
 ["mixed mobility doses held",()=>run([b(1,{...mobility(1),spec:{...mobility(1).spec,plannedHoldSeconds:30}})]).status==="HOLD"],
 ["different throw implements separate",()=>run([skill(1),skill(2,"throw",5)]).views.length===2],
 ["skill and throws not merged",()=>run([skill(1),skill(2,"skill")]).views.length===2],
 ["invalid throw exposure retained separately",()=>{const s=skill(1),x=run([s],[obs(s,[["reps",1,"repetitions"]],{status:"invalid"})]);return x.views[0].invalidReportedReps===1&&x.views[0].actualKnown===null&&x.projection.metrics[0].actualKnownSubtotal===null}],
 ["no performance result inferred",()=>run([skill(1)]).details[0].performanceResult===null],
 ["zero observed count preserved",()=>run([c],[obs(c,[["planned_cut_count",0,"cuts"]])]).views[0].actualKnown===0],
 ["partial actual count coverage",()=>{const x=run([c,b(2)],[obs(c,[["planned_cut_count",2,"cuts"]],{status:"partial"})]);return x.views[0].actualKnown===2&&x.views[0].actualCoverage===1&&x.views[0].bouts===2}],
 ["wrong metric held",()=>run([c],[obs(c,[["reactive_trial",1,"trials"]])]).status==="HOLD"],
 ["duplicate physical identity held",()=>run([c,c]).status==="HOLD"],
 ["unmatched observation held",()=>run([c],[obs(br,[])]).status==="HOLD"],
 ["correction replaces old count",()=>{const o=obs(c,[["planned_cut_count",2,"cuts"]]);return run([c],[o,{...o,id:"fixture-corrected",supersedes:o.id,metrics:[{key:"planned_cut_count",value:3,unit:"cuts"}]}]).views[0].actualKnown===3}],
 ["projection agrees",()=>run([c],[obs(c,[["planned_cut_count",2,"cuts"]])]).projection.metrics[0].actualKnownSubtotal===2],
 ["purpose independent",()=>run([c,b(2,{purpose:"maintain"})]).views.length===2],
 ["unsupported reactive cue held",()=>run([{...re,spec:{...re.spec,cue:"none"}}]).status==="HOLD"],
 ["no authorization",()=>run([c,br,re,mobility(4),skill(5)]).authority==="none"&&!run([c]).writeAuthorized]
 ];
 return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {movementPreview,movementTests};
