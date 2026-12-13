// Research-only explicit parent set-group and child segment accounting. No physiological equivalence, authenticated review, execution or write authority.
function resistanceGroupPreview(input,attempt,projection){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,70}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const qty=x=>x===null||typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=10000;
 const reps=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000;
 const key=(session,line,bout)=>JSON.stringify([session,line,bout]);
 const known=(values)=>{const xs=values.filter(x=>x!==null);return xs.length?xs.reduce((n,x)=>n+x,0):null};
 try{
 if(!exact(input,["scope","plan","revision","from","to","creditVersion","groups","observations"])||!exact(input.scope,["tenant","subject"])||!Object.values(input.scope).every(id)||!id(input.plan)||!id(input.creditVersion)||!Number.isSafeInteger(input.revision)||input.revision<1||!date(input.from)||!date(input.to)||input.from>input.to||!Array.isArray(input.groups)||input.groups.length<1||input.groups.length>1000||!Array.isArray(input.observations))return hold("invalid fixture scope");
 const heads=attempt.observationHeads(input.observations,input.scope);
 if(heads.some(x=>x.plan!==input.plan||x.revision!==input.revision))return hold("plan or revision mismatch");
 const actuals=new Map(heads.map(x=>[key(x.session,x.line,x.bout),x])),seen=new Set(),parents=new Set(),sessions=new Map(),groups=[],rows=[],muscles=new Map();
 let totalSegments=0;
 const get=(g,r,basis)=>{
  const k=key(g.session,r.line,r.bout);
  if(!id(r.line)||!id(r.protocol)||!Number.isSafeInteger(r.bout)||r.bout<1||seen.has(k))throw Error("duplicate or invalid physical identity");
  seen.add(k);
  const o=actuals.get(k);
  if(o&&(o.kind!=="strength"||o.protocol!==r.protocol||o.basis!==basis))throw Error("noncomparable observation");
  return {k,o,metric:n=>o&&["completed","partial"].includes(o.status)?attempt.metricValue(o,n):null};
 };
 for(const g of input.groups){
  if(!exact(g,["session","date","parent","structure","setClass","segments","credits"])||!id(g.session)||!date(g.date)||g.date<input.from||g.date>input.to||!exact(g.parent,["line","bout","protocol"])||!["straight","paired-sides","drop","cluster","rest-pause"].includes(g.structure)||!["work","warmup"].includes(g.setClass)||!Array.isArray(g.segments)||g.segments.length<1||g.segments.length>30||!Array.isArray(g.credits)||g.credits.length>20)return hold("invalid group");
  if(sessions.has(g.session)&&sessions.get(g.session)!==g.date)return hold("session date mismatch");
  sessions.set(g.session,g.date);
  totalSegments+=g.segments.length;if(totalSegments>5000)return hold("segment limit");
  if(g.structure==="straight"&&g.segments.length!==1||g.structure==="paired-sides"&&(g.segments.length!==2||g.segments.map(x=>x.side).sort().join("|")!=="left|right")||["drop","cluster","rest-pause"].includes(g.structure)&&g.segments.length<2)return hold("group structure mismatch");
  if(g.structure!=="paired-sides"&&new Set(g.segments.map(x=>x.side)).size!==1)return hold("mixed side segments need reviewed mapping");
  const parent=get(g,g.parent,"total");parents.add(parent.k);
  if(parent.o&&parent.o.metrics.some(x=>x.key!=="strength_direct_set"))return hold("parent must not repeat child quantities");
  const qualifying=parent.metric("strength_direct_set");
  if(g.setClass==="warmup"&&(g.credits.length||qualifying!==null&&qualifying!==0))return hold("warmup cannot claim working set credit");
  const credits=new Set();
  for(const c of g.credits){
   if(!exact(c,["muscle","weight","role"])||!id(c.muscle)||credits.has(c.muscle)||!["direct","indirect"].includes(c.role)||typeof c.weight!=="number"||!Number.isFinite(c.weight)||c.weight<0||c.weight>1)return hold("invalid explicit muscle credit");
   credits.add(c.muscle);
  }
  const segments=[];
  for(const s of g.segments){
   if(!exact(s,["line","bout","protocol","side","reps","loadKg","implements","loadBasis","assistanceKg","mode"])||!["total","left","right"].includes(s.side)||!reps(s.reps)||s.reps===0||!qty(s.loadKg)||!qty(s.assistanceKg)||!["combined","per-implement"].includes(s.loadBasis)||!Number.isSafeInteger(s.implements)||s.implements<1||s.implements>2||!["external-load","assisted","bodyweight"].includes(s.mode))return hold("unsupported segment convention");
   // Each child describes only its own performed repetitions, not paired-side counts.
   if(s.side!=="total"&&s.implements!==1)return hold("side load basis requires one implement");
   if(s.mode==="external-load"&&s.assistanceKg!==null||s.mode==="bodyweight"&&(s.loadKg!==null||s.assistanceKg!==null)||s.mode==="assisted"&&s.loadKg!==null)return hold("mixed load/assistance convention unresolved");
   const x=get(g,s,s.side);
   if(x.o&&x.o.metrics.some(m=>!["reps","load","assistance"].includes(m.key)))return hold("child contains unsupported or parent metrics");
   if(parent.o?.status==="skipped"&&x.o&&["completed","partial"].includes(x.o.status))return hold("parent and child status conflict");
   const ar=x.metric("reps"),al=x.metric("load"),aa=x.metric("assistance");
   if(ar!==null&&!reps(ar)||!qty(al)||!qty(aa)||s.mode==="external-load"&&aa!==null||s.mode==="bodyweight"&&(al!==null||aa!==null)||s.mode==="assisted"&&al!==null)return hold("actual segment convention mismatch");
   const factor=s.loadBasis==="per-implement"?s.implements:1;
   const pv=s.mode==="external-load"&&s.loadKg!==null?s.reps*s.loadKg*factor:null;
   const av=s.mode==="external-load"&&ar!==null&&al!==null?ar*al*factor:null;
   segments.push({line:s.line,bout:s.bout,side:s.side,mode:s.mode,plannedReps:s.reps,actualReps:ar,plannedVolumeLoadKgReps:pv,actualVolumeLoadKgReps:av,plannedAssistanceKg:s.assistanceKg,actualAssistanceKg:aa,actualStatus:x.o?.status??"unlogged"});
  }
  if(g.setClass==="work"){
   rows.push({id:"fixture-group-exp-"+(rows.length+1),...input.scope,plan:input.plan,revision:input.revision,session:g.session,line:g.parent.line,bout:g.parent.bout,date:g.date,measure:"strength_direct_sets",unit:"sets",amount:1,role:"develop",context:"fixture-reviewed-group-count",source:"planned",kind:"strength",basis:"total",protocol:g.parent.protocol,mapping:"fixture-group-v1",actualMetric:"strength_direct_set"});
   for(const c of g.credits){
    const k=JSON.stringify([c.muscle,c.role]);let b=muscles.get(k);
    if(!b){b={muscle:c.muscle,role:c.role,plannedCredit:0,actualKnownCredit:null,mappedGroups:0,observedGroups:0};muscles.set(k,b);}
    b.plannedCredit+=c.weight;b.mappedGroups++;
    if(qualifying!==null){b.actualKnownCredit=(b.actualKnownCredit??0)+qualifying*c.weight;b.observedGroups++;}
   }
  }
  groups.push({session:g.session,date:g.date,parent:{...g.parent},structure:g.structure,setClass:g.setClass,plannedGroupCount:1,actualQualifyingWorkSet:g.setClass==="work"?qualifying:null,segments});
 }
 if(heads.some(x=>!seen.has(key(x.session,x.line,x.bout))))return hold("unmatched observation");
 // Use complete correction chains for parent records only; child quantities belong to the separate physical segment view.
 const parentObservations=input.observations.filter(x=>parents.has(key(x.session,x.line,x.bout)));
 const projected=projection.project({scope:input.scope,plan:input.plan,revision:input.revision,from:input.from,to:input.to,rows,observations:parentObservations.filter(x=>rows.some(r=>key(r.session,r.line,r.bout)===key(x.session,x.line,x.bout))),complete:true});
 if(projected.status!=="fixture-projection")return hold("existing projection rejected parent mapping");
 const segments=groups.flatMap(g=>g.segments),work=groups.filter(g=>g.setClass==="work");
 const external=segments.filter(x=>x.mode==="external-load");
 return {status:"REVIEW_REQUIRED",authority:"none",countingConvention:"one reviewed top-level set group",creditVersion:input.creditVersion,groups,physical:{plannedWorkGroups:work.length,plannedWarmupGroups:groups.length-work.length,plannedSegments:segments.length,plannedReps:known(segments.map(s=>s.plannedReps)),actualKnownReps:known(segments.map(s=>s.actualReps)),actualRepsCoverage:segments.filter(s=>s.actualReps!==null).length,plannedKnownExternalVolumeLoadKgReps:known(external.map(s=>s.plannedVolumeLoadKgReps)),actualKnownExternalVolumeLoadKgReps:known(external.map(s=>s.actualVolumeLoadKgReps)),plannedExternalVolumeCoverage:external.filter(s=>s.plannedVolumeLoadKgReps!==null).length,actualExternalVolumeCoverage:external.filter(s=>s.actualVolumeLoadKgReps!==null).length,externalSegments:external.length,actualQualifyingWorkGroups:known(work.map(g=>g.actualQualifyingWorkSet)),actualQualifyingCoverage:work.filter(g=>g.actualQualifyingWorkSet!==null).length},muscleCredits:[...muscles.values()].map(b=>({...b,actualCompleteCredit:b.observedGroups===b.mappedGroups?b.actualKnownCredit:null})),projection:projected,writeAuthorized:false};
 }catch{return hold("invalid or conflicting group history")}
}
function groupAccountingTests(attempt,projection){
 const scope={tenant:"fixture-team",subject:"fixture-person"},plan="fixture-plan",revision=1,date="2027-01-04";
 const seg=(n,extra={})=>({line:"fixture-segment",bout:n,protocol:"fixture-protocol",side:"total",reps:10,loadKg:20,implements:2,loadBasis:"per-implement",assistanceKg:null,mode:"external-load",...extra});
 const group=(n=1,extra={})=>({session:"fixture-gym",date,parent:{line:"fixture-parent",bout:n,protocol:"fixture-group-protocol"},structure:"straight",setClass:"work",segments:[seg(n)],credits:[{muscle:"fixture-chest",role:"direct",weight:1},{muscle:"fixture-triceps",role:"indirect",weight:.5}],...extra});
 const obs=(g,r,metrics,extra={})=>({id:"fixture-obs-"+r.line.slice(8)+"-"+r.bout,...scope,plan,revision,session:g.session,line:r.line,bout:r.bout,kind:"strength",status:"completed",basis:r.side??"total",protocol:r.protocol,metrics:metrics.map(([key,value,unit])=>({key,value,unit})),supersedes:null,...extra});
 const run=(groups,observations=[],extra={})=>resistanceGroupPreview({scope,plan,revision,from:date,to:"2027-01-10",creditVersion:"fixture-credit-v1",groups,observations,...extra},attempt,projection);
 const pair=group(1,{structure:"paired-sides",segments:[seg(1,{side:"left",implements:1}),seg(2,{side:"right",implements:1,reps:8,loadKg:15})]});
 const drop=group(1,{structure:"drop",segments:[seg(1),seg(2,{loadKg:10,reps:6})]});
 const g=group(),pobs=obs(g,g.parent,[["strength_direct_set",1,"sets"]]),sobs=obs(g,g.segments[0],[["reps",8,"repetitions"],["load",18,"kg"]]);
 const cases=[
 ["three top-level groups, not muscle totals",()=>run([group(1),group(2),group(3)]).physical.plannedWorkGroups===3],
 ["versioned fractional muscle views",()=>{const x=run([group(1),group(2),group(3)]);return x.muscleCredits[0].plannedCredit===3&&x.muscleCredits[1].plannedCredit===1.5&&x.creditVersion==="fixture-credit-v1"}],
 ["no automatic actual muscle credit",()=>run([g],[sobs]).muscleCredits.every(x=>x.actualKnownCredit===null)],
 ["explicit parent actual credit",()=>run([g],[pobs,sobs]).muscleCredits[1].actualCompleteCredit===.5],
 ["actual zero distinct",()=>run([g],[obs(g,g.parent,[["strength_direct_set",0,"sets"]])]).muscleCredits[0].actualKnownCredit===0],
 ["actual child load and reps",()=>run([g],[sobs]).physical.actualKnownExternalVolumeLoadKgReps===288],
 ["paired sides different doses",()=>{const x=run([pair]);return x.physical.plannedReps===18&&x.physical.plannedKnownExternalVolumeLoadKgReps===320&&x.physical.plannedWorkGroups===1&&x.physical.plannedSegments===2}],
 ["paired-side partial actual",()=>{const x=run([pair],[obs(pair,pair.segments[0],[["reps",9,"repetitions"],["load",20,"kg"]],{status:"partial"})]);return x.physical.actualKnownReps===9&&x.physical.actualRepsCoverage===1&&x.physical.actualQualifyingWorkGroups===null}],
 ["drop group volume, one group two segments",()=>{const x=run([drop]);return x.physical.plannedKnownExternalVolumeLoadKgReps===520&&x.physical.plannedWorkGroups===1&&x.physical.plannedSegments===2}],
 ["cluster group explicit",()=>run([{...drop,structure:"cluster"}]).groups[0].structure==="cluster"],
 ["rest pause explicit",()=>run([{...drop,structure:"rest-pause"}]).physical.plannedWorkGroups===1],
 ["assisted reps not net load",()=>{const s=seg(1,{mode:"assisted",loadKg:null,assistanceKg:25,implements:1});const h=group(1,{segments:[s]});const x=run([h],[obs(h,s,[["reps",8,"repetitions"],["assistance",20,"kg"]])]);return x.physical.actualKnownReps===8&&x.physical.actualKnownExternalVolumeLoadKgReps===null&&x.groups[0].segments[0].actualAssistanceKg===20}],
 ["bodyweight not assumed zero load",()=>run([group(1,{segments:[seg(1,{mode:"bodyweight",loadKg:null,implements:1})]})]).physical.plannedKnownExternalVolumeLoadKgReps===null],
 ["warmup excluded from group credits",()=>{const x=run([g,group(2,{setClass:"warmup",credits:[]})]);return x.physical.plannedWorkGroups===1&&x.physical.plannedWarmupGroups===1&&x.muscleCredits[0].plannedCredit===1}],
 ["warmup volume included in physical subtotal",()=>run([g,group(2,{setClass:"warmup",credits:[]})]).physical.plannedKnownExternalVolumeLoadKgReps===800],
 ["parent cannot repeat reps",()=>run([g],[obs(g,g.parent,[["reps",10,"repetitions"]])]).status==="HOLD"],
 ["child cannot count parent set",()=>run([g],[obs(g,g.segments[0],[["strength_direct_set",1,"sets"]])]).status==="HOLD"],
 ["duplicate child identity denied",()=>run([g,group(2,{segments:[seg(1)]})]).status==="HOLD"],
 ["duplicate parent denied",()=>run([g,g]).status==="HOLD"],
 ["duplicate muscle credit denied",()=>run([{...g,credits:[g.credits[0],g.credits[0]]}]).status==="HOLD"],
 ["unknown actual load not replaced by plan",()=>run([g],[obs(g,g.segments[0],[["reps",10,"repetitions"]])]).physical.actualKnownExternalVolumeLoadKgReps===null],
 ["actual zero external load preserved",()=>run([g],[obs(g,g.segments[0],[["reps",10,"repetitions"],["load",0,"kg"]])]).physical.actualKnownExternalVolumeLoadKgReps===0],
 ["correction replaces child record",()=>run([g],[sobs,{...sobs,id:"fixture-corrected",supersedes:sobs.id,metrics:[{key:"reps",value:9,unit:"repetitions"},{key:"load",value:18,unit:"kg"}]}]).physical.actualKnownExternalVolumeLoadKgReps===324],
 ["foreign protocol held",()=>run([g],[{...sobs,protocol:"fixture-wrong"}]).status==="HOLD"],
 ["incompatible side held",()=>run([pair],[obs(pair,pair.segments[0],[],{basis:"right"})]).status==="HOLD"],
 ["skipped parent cannot have completed child",()=>run([g],[{...pobs,status:"skipped",metrics:[]},sobs]).status==="HOLD"],
 ["partial group credit coverage",()=>{const x=run([g,group(2)],[pobs]);return x.muscleCredits[0].actualKnownCredit===1&&x.muscleCredits[0].actualCompleteCredit===null}],
 ["existing parent projection agrees",()=>run([g],[pobs,sobs]).projection.metrics[0].actualKnownSubtotal===1],
 ["unsupported muscle weight denied",()=>run([{...g,credits:[{...g.credits[0],weight:2}]}]).status==="HOLD"],
 ["unmatched observation held",()=>run([g],[obs(g,seg(2),[])]).status==="HOLD"],
 ["no write authority",()=>!run([g]).writeAuthorized&&run([g]).authority==="none"]
 ];return cases.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {resistanceGroupPreview,groupAccountingTests};
