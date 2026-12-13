// Research-only explicit jump/contact and hold-group accounting. No physiological equivalence, automatic validity adjudication, authenticated scope or writes.
function jumpHoldPreview(input,attempt,projection){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const qty=(x,max=10000)=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max;
 const whole=(x,max=10000)=>x===null||Number.isSafeInteger(x)&&x>=0&&x<=max;
 const known=xs=>{const v=xs.filter(x=>x!==null);return v.length?v.reduce((n,x)=>n+x,0):null};
 const key=(s,l,b)=>JSON.stringify([s,l,b]);
 try{
 if(!exact(input,["scope","plan","revision","from","to","jumps","holdGroups","observations"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||!Array.isArray(input.jumps)||input.jumps.length>3000||!Array.isArray(input.holdGroups)||input.holdGroups.length>1000||!Array.isArray(input.observations))return hold("bounded fixture scope required");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(x=>x.plan!==input.plan||x.revision!==input.revision))return hold("plan or revision mismatch");
 const actuals=new Map(heads.map(x=>[key(x.session,x.line,x.bout),x])),seen=new Set(),sessions=new Map(),rows=[],jumps=[],groups=[],contactBins=new Map(),marks=new Map();
 const bind=(r,kind,basis,allowed)=>{
  if(![r.session,r.line,r.protocol].every(id)||!Number.isSafeInteger(r.bout)||r.bout<1||!date(r.date)||r.date<input.from||r.date>input.to)throw Error("invalid physical identity");
  if(sessions.has(r.session)&&sessions.get(r.session)!==r.date)throw Error("session date conflict");
  sessions.set(r.session,r.date);
  const k=key(r.session,r.line,r.bout);if(seen.has(k))throw Error("duplicate physical identity");seen.add(k);
  const o=actuals.get(k);if(o&&(o.kind!==kind||o.basis!==basis||o.protocol!==r.protocol||o.metrics.some(m=>!allowed.includes(m.key))))throw Error("incompatible observation");
  const active=Boolean(o&&["completed","partial"].includes(o.status));
  return {o,metric:n=>active?attempt.metricValue(o,n):null,rawMetric:n=>o?attempt.metricValue(o,n):null};
 };
 const token=n=>n===null?"unknown":String(n).replace(".","p");
 const emit=(r,kind,basis,measure,amount,actualMetric,context)=>{
  if(amount!==null&&amount>0)rows.push({id:"fixture-jh-exp-"+(rows.length+1),...input.scope,plan:input.plan,revision:input.revision,session:r.session,line:r.line,bout:r.bout,date:r.date,measure,unit:projection.units[measure],amount,role:"develop",context,source:"planned",kind,basis,protocol:r.protocol,mapping:"fixture-jh-v1",actualMetric});
 };
 for(const j of input.jumps){
  if(!exact(j,["session","line","bout","date","protocol","kind","side","contactConvention","plannedReps","plannedContacts","plannedApproachSteps","markProtocol","direction"])||!["jump","plyometric"].includes(j.kind)||!["total","left","right"].includes(j.side)||!["landing-events","foot-contacts","unknown"].includes(j.contactConvention)||!whole(j.plannedReps)||!whole(j.plannedContacts)||!whole(j.plannedApproachSteps,100)||!(j.markProtocol===null||id(j.markProtocol))||!["horizontal","vertical","lateral","multidirectional","unknown"].includes(j.direction)||j.contactConvention==="unknown"&&j.plannedContacts!==null||j.kind==="plyometric"&&j.markProtocol!==null)return hold("unsupported jump convention");
  const x=bind(j,j.kind,j.side,["reps","contacts","approach_steps","jump_mark","wind"]);
  const invalid=x.o?.status==="invalid";
  const observedContacts=invalid?x.rawMetric("contacts"):x.metric("contacts");
  const reps=invalid?x.rawMetric("reps"):x.metric("reps");
  const steps=invalid?x.rawMetric("approach_steps"):x.metric("approach_steps");
  const mark=x.rawMetric("jump_mark");
  if(!whole(observedContacts)||!whole(reps)||!whole(steps,100)||!qty(mark,100)||observedContacts!==null&&j.contactConvention==="unknown"||mark!==null&&j.markProtocol===null)return hold("unmapped observed jump quantity");
  const validMark=x.o?.status==="completed"&&mark!==null?mark:null;
  const item={session:j.session,line:j.line,bout:j.bout,kind:j.kind,side:j.side,direction:j.direction,contactConvention:j.contactConvention,plannedReps:j.plannedReps,plannedContacts:j.plannedContacts,actualReps:reps,actualContacts:observedContacts,plannedApproachSteps:j.plannedApproachSteps,actualApproachSteps:steps,status:x.o?.status??"unlogged",reportedMarkM:mark,validMarkM:validMark,markProtocol:j.markProtocol};
  jumps.push(item);
  if(j.contactConvention!=="unknown"){
   const k=JSON.stringify([j.contactConvention,j.kind,j.protocol,j.side,j.direction]);if(!contactBins.has(k))contactBins.set(k,[]);contactBins.get(k).push(item);
   emit(j,j.kind,j.side,"plyometric_contacts",j.plannedContacts,"contacts","fixture-"+j.contactConvention+"-"+j.direction);
  }
  if(j.markProtocol!==null){
   // Explicit protocol and observed approach required to pool marks. Wind comparability is not established.
   const k=JSON.stringify([j.markProtocol,j.protocol,j.side,j.direction,steps,x.rawMetric("wind")]);
   if(!marks.has(k))marks.set(k,[]);
   marks.get(k).push(item);
  }
 }
 let totalHolds=0;
 for(const g of input.holdGroups){
  if(!exact(g,["session","date","parent","structure","mode","intensity","holds"])||!exact(g.parent,["line","bout","protocol"])||!["single","sequential","simultaneous"].includes(g.structure)||!["yielding","overcoming","unknown"].includes(g.mode)||!exact(g.intensity,["percent","reference"])||!qty(g.intensity.percent,100)||!["mvc","1rm","perceived-effort","unknown"].includes(g.intensity.reference)||g.intensity.percent===null&&g.intensity.reference!=="unknown"||!Array.isArray(g.holds)||g.holds.length<1||g.holds.length>30||g.structure==="single"&&g.holds.length!==1||g.structure!=="single"&&g.holds.length<2)return hold("invalid hold group");
  totalHolds+=g.holds.length;if(totalHolds>5000)return hold("hold limit");
  const parent={session:g.session,date:g.date,...g.parent};
  const p=bind(parent,"isometric","total",["isometric_set","elapsed"]);
  const elapsed=p.metric("elapsed"),qualifying=p.metric("isometric_set");if(!qty(elapsed,86400))return hold("invalid parent duration");
  const children=[];
  for(const h of g.holds){
   if(!exact(h,["line","bout","protocol","side","plannedSeconds","jointAngleDegrees"])||!["total","left","right"].includes(h.side)||!qty(h.plannedSeconds,3600)||!qty(h.jointAngleDegrees,360))return hold("invalid hold segment");
   if(g.structure==="simultaneous"&&(!["left","right"].includes(h.side)||g.holds.length!==2||new Set(g.holds.map(v=>v.side)).size!==2))return hold("only reviewed paired simultaneous holds supported");
   const r={session:g.session,date:g.date,...h},x=bind(r,"isometric",h.side,["hold"]);
   const actual=x.metric("hold");if(!qty(actual,3600))return hold("invalid hold duration");
   if(p.o?.status==="skipped"&&x.o&&["completed","partial"].includes(x.o.status))return hold("parent-child status conflict");
   children.push({line:h.line,bout:h.bout,side:h.side,plannedSeconds:h.plannedSeconds,actualSeconds:actual,jointAngleDegrees:h.jointAngleDegrees,status:x.o?.status??"unlogged"});
   emit(r,"isometric",h.side,"isometric_hold",h.plannedSeconds,"hold","fixture-"+g.mode+"-"+g.intensity.reference+"-"+token(g.intensity.percent)+"-angle-"+token(h.jointAngleDegrees));
  }
  const actualKnown=known(children.map(h=>h.actualSeconds)),plannedKnown=known(children.map(h=>h.plannedSeconds));
  const actualMin=actualKnown===null?null:g.structure==="simultaneous"?Math.max(...children.map(h=>h.actualSeconds??0)):actualKnown;
  if(elapsed!==null&&actualMin!==null&&elapsed<actualMin)return hold("parent elapsed shorter than known hold exposure");
  emit(parent,"isometric","total","isometric_sets",1,"isometric_set","fixture-hold-group");
  groups.push({session:g.session,date:g.date,parent:{...g.parent},structure:g.structure,mode:g.mode,intensity:{...g.intensity},children,plannedKnownHoldSeconds:plannedKnown,actualKnownHoldSeconds:actualKnown,actualHoldCoverage:children.filter(h=>h.actualSeconds!==null).length,plannedMinimumActiveSeconds:plannedKnown===null?null:g.structure==="simultaneous"?Math.max(...children.map(h=>h.plannedSeconds??0)):plannedKnown,actualMinimumActiveSeconds:actualMin,actualElapsedSeconds:elapsed,actualQualifyingSet:qualifying,forceTimeIntegral:null});
 }
 if(heads.some(x=>!seen.has(key(x.session,x.line,x.bout))))return hold("unmatched observation");
 const mapped=new Set(rows.map(x=>key(x.session,x.line,x.bout)));
 const projected=projection.project({scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to,rows,observations:input.observations.filter(x=>mapped.has(key(x.session,x.line,x.bout))),complete:true});
 if(projected.status!=="fixture-projection")return hold("existing workload mapping rejected");
 return {status:"REVIEW_REQUIRED",authority:"none",jumps,contactViews:[...contactBins].map(([k,v])=>{const [convention,kind,protocol,side,direction]=JSON.parse(k);return {convention,kind,protocol,side,direction,plannedKnownContacts:known(v.map(x=>x.plannedContacts)),actualKnownContacts:known(v.map(x=>x.actualContacts)),actualCoverage:v.filter(x=>x.actualContacts!==null).length,attempts:v.length,invalidAttemptKnownContacts:known(v.filter(x=>x.status==="invalid").map(x=>x.actualContacts))};}),markViews:[...marks].map(([k,v])=>{const [markProtocol,protocol,side,direction,approachSteps,wind]=JSON.parse(k);const valid=v.map(x=>x.validMarkM).filter(x=>x!==null);return {markProtocol,protocol,side,direction,approachSteps,wind,validCount:valid.length,bestRecordedM:valid.length?Math.max(...valid):null,comparisonQualified:false};}),holdGroups:groups,isometrics:{plannedGroups:groups.length,plannedKnownHoldSeconds:known(groups.map(g=>g.plannedKnownHoldSeconds)),actualKnownHoldSeconds:known(groups.map(g=>g.actualKnownHoldSeconds)),actualKnownElapsedSeconds:known(groups.map(g=>g.actualElapsedSeconds)),actualQualifyingSets:known(groups.map(g=>g.actualQualifyingSet)),actualHoldCoverage:groups.reduce((n,g)=>n+g.actualHoldCoverage,0),holdSegments:totalHolds,forceTimeIntegral:null},projection:projected,writeAuthorized:false};
 }catch{return hold("invalid or conflicting jump/hold history")}
}
function jumpHoldTests(attempt,projection){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const j=(n=1,extra={})=>({session:"fixture-track",line:"fixture-jump",bout:n,date,protocol:"fixture-jump-protocol",kind:"jump",side:"total",contactConvention:"landing-events",plannedReps:1,plannedContacts:1,plannedApproachSteps:8,markProtocol:"fixture-mark",direction:"horizontal",...extra});
 const h=(n,side,extra={})=>({line:"fixture-hold",bout:n,protocol:"fixture-hold-protocol",side,plannedSeconds:30,jointAngleDegrees:90,...extra});
 const g=(n=1,extra={})=>({session:"fixture-gym",date,parent:{line:"fixture-parent",bout:n,protocol:"fixture-group-protocol"},structure:"sequential",mode:"yielding",intensity:{percent:70,reference:"mvc"},holds:[h(2*n-1,"left"),h(2*n,"right")],...extra});
 const obs=(r,kind,basis,metrics,extra={})=>({id:"fixture-obs-"+r.line.slice(8)+"-"+r.bout,...scope,plan,revision,session:r.session,line:r.line,bout:r.bout,kind,status:"completed",basis,protocol:r.protocol,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...extra});
 const jo=(r,metrics,extra={})=>obs(r,r.kind,r.side,metrics,extra);
 const ho=(group,child,metrics,extra={})=>obs({session:group.session,...child},"isometric",child.side??"total",metrics,extra);
 const run=(jumps=[],holdGroups=[],observations=[])=>jumpHoldPreview({scope,plan,revision,from:date,to:"2027-01-10",jumps,holdGroups,observations},attempt,projection);
 const a=j(),b=j(2),p=g(),left=ho(p,p.holds[0],[["hold",30,"s"]]),right=ho(p,p.holds[1],[["hold",25,"s"]]);
 const tests=[
 ["landing event and foot contacts not pooled",()=>run([a,j(2,{contactConvention:"foot-contacts",plannedContacts:2})]).contactViews.length===2],
 ["no contacts inferred from repetitions",()=>run([j(1,{plannedContacts:null,plannedReps:10})]).contactViews[0].plannedKnownContacts===null],
 ["unknown convention no credit",()=>run([j(1,{contactConvention:"unknown",plannedContacts:null})]).contactViews.length===0],
 ["unknown convention rejects measured contact mapping",()=>{const r=j(1,{contactConvention:"unknown",plannedContacts:null});return run([r],[],[jo(r,[["contacts",2,"contacts"]])]).status==="HOLD"}],
 ["invalid attempt retains recorded exposure",()=>run([a],[],[jo(a,[["contacts",3,"contacts"]],{status:"invalid"})]).contactViews[0].invalidAttemptKnownContacts===3],
 ["invalid mark not best",()=>{const x=run([a,b],[],[jo(a,[["jump_mark",5,"m"],["approach_steps",8,"steps"]]),jo(b,[["jump_mark",7,"m"],["approach_steps",8,"steps"]],{status:"invalid"})]);return x.markViews[0].bestRecordedM===5&&x.markViews[0].validCount===1}],
 ["partial mark not valid",()=>run([a],[],[jo(a,[["jump_mark",5,"m"]],{status:"partial"})]).markViews[0].bestRecordedM===null],
 ["approach steps independent from planned",()=>run([a],[],[jo(a,[["jump_mark",5,"m"]])]).jumps[0].actualApproachSteps===null],
 ["different observed approach separated",()=>run([a,b],[],[jo(a,[["jump_mark",5,"m"],["approach_steps",6,"steps"]]),jo(b,[["jump_mark",6,"m"],["approach_steps",8,"steps"]])]).markViews.length===2],
 ["wind context separated",()=>run([a,b],[],[jo(a,[["jump_mark",5,"m"],["wind",1,"m/s"]]),jo(b,[["jump_mark",6,"m"],["wind",2,"m/s"]])]).markViews.length===2],
 ["no comparison qualification",()=>!run([a]).markViews[0].comparisonQualified],
 ["unlogged contacts unknown",()=>run([a]).contactViews[0].actualKnownContacts===null],
 ["explicit zero contacts preserved",()=>run([a],[],[jo(a,[["contacts",0,"contacts"]])]).contactViews[0].actualKnownContacts===0],
 ["foul not silently credited by legacy projection",()=>{const x=run([a],[],[jo(a,[["contacts",3,"contacts"]],{status:"invalid"})]);return x.contactViews[0].actualKnownContacts===3&&x.projection.metrics[0].actualKnownSubtotal===null}],
 ["three paired 30s groups 180 side-seconds",()=>run([],[g(1),g(2),g(3)]).isometrics.plannedKnownHoldSeconds===180],
 ["one paired group two child holds",()=>run([],[p]).isometrics.plannedGroups===1&&run([],[p]).isometrics.holdSegments===2],
 ["sequential active minimum sums holds",()=>run([],[p], [left,right]).holdGroups[0].actualMinimumActiveSeconds===55],
 ["simultaneous active minimum max not sum",()=>{const x=run([],[{...p,structure:"simultaneous"}],[left,right]);return x.holdGroups[0].actualKnownHoldSeconds===55&&x.holdGroups[0].actualMinimumActiveSeconds===30}],
 ["elapsed unknown without parent measurement",()=>run([],[p],[left,right]).isometrics.actualKnownElapsedSeconds===null],
 ["parent elapsed independent",()=>run([],[p],[left,right,ho(p,p.parent,[["elapsed",80,"s"],["isometric_set",1,"sets"]])]).isometrics.actualKnownElapsedSeconds===80],
 ["parent elapsed conflict rejected",()=>run([],[p],[left,right,ho(p,p.parent,[["elapsed",40,"s"]])]).status==="HOLD"],
 ["missing right duration not copied from plan",()=>{const x=run([],[p],[left]);return x.isometrics.actualKnownHoldSeconds===30&&x.isometrics.actualHoldCoverage===1}],
 ["no set inferred from hold completion",()=>run([],[p],[left,right]).isometrics.actualQualifyingSets===null],
 ["recorded set via existing projection",()=>{const x=run([],[p],[ho(p,p.parent,[["isometric_set",1,"sets"]])]);return x.projection.metrics.find(m=>m.measure==="isometric_sets").actualKnownSubtotal===1}],
 ["no force integral from percent",()=>run([],[p]).isometrics.forceTimeIntegral===null],
 ["70 percent MVC and perceived effort separate",()=>{const q=g(2,{intensity:{percent:70,reference:"perceived-effort"}});return run([],[p,q]).projection.metrics.filter(m=>m.measure==="isometric_hold").length===4}],
 ["different percentages separated in workload projection",()=>{const q=g(2,{intensity:{percent:95,reference:"mvc"}});return run([],[p,q]).projection.metrics.filter(m=>m.measure==="isometric_hold").length===4}],
 ["different joint angles separated in workload projection",()=>{const q=g(2);q.holds[0].jointAngleDegrees=45;return run([],[p,q]).projection.metrics.filter(m=>m.measure==="isometric_hold").length===3}],
 ["different jump directions separated in workload projection",()=>run([a,j(2,{direction:"lateral"})]).projection.metrics.filter(m=>m.measure==="plyometric_contacts").length===2],
 ["unknown intensity reference retained",()=>run([],[{...p,intensity:{percent:70,reference:"unknown"}}]).holdGroups[0].intensity.reference==="unknown"],
 ["child cannot duplicate parent set",()=>run([],[p],[ho(p,p.holds[0],[["isometric_set",1,"sets"]])]).status==="HOLD"],
 ["duplicate jump identity held",()=>run([a,a]).status==="HOLD"],
 ["duplicate hold identity held",()=>run([],[p,p]).status==="HOLD"],
 ["correction uses current head",()=>run([],[p],[left,{...left,id:"fixture-correction",supersedes:left.id,metrics:[{key:"hold",value:28,unit:"s"}]}]).isometrics.actualKnownHoldSeconds===28],
 ["wrong protocol held",()=>run([a],[],[jo(a,[],{protocol:"fixture-wrong"})]).status==="HOLD"],
 ["unmatched attempt held",()=>run([a],[],[jo(b,[])]).status==="HOLD"],
 ["mixed training separate dimensions",()=>{const x=run([a],[p]);return x.contactViews[0].plannedKnownContacts===1&&x.isometrics.plannedKnownHoldSeconds===60&&!x.writeAuthorized}]
 ];
 return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {jumpHoldPreview,jumpHoldTests};
