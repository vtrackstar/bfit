// Research-only grouped typed prescriptions; source review and portable JSON, not spreadsheet or actual history authority.
function groupedDose(p){
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const count=(n,max)=>Number.isSafeInteger(n)&&n>=1&&n<=max;
 const nullable=(n,max)=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=max;
 if(!exact(p,["date","session","order","role","kind","dose"])||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date||typeof p.session!=="string"||!/^fixture-[a-z0-9-]{1,80}$/.test(p.session)||!count(p.order,10000)||!["unknown","warmup","main","supplemental","recovery","cooldown"].includes(p.role))return null;
 const d=p.dose;let dose;
 if(p.kind==="acceleration-series"){
  if(!exact(d,["groups","betweenRepsSeconds","betweenGroupsSeconds","terrain","resistance"])||!Array.isArray(d.groups)||!d.groups.length||d.groups.length>40||!d.groups.every(g=>exact(g,["count","metres"])&&count(g.count,999)&&count(g.metres,10000))||d.groups.reduce((n,g)=>n+g.count,0)>1000||!nullable(d.betweenRepsSeconds,3600)||!nullable(d.betweenGroupsSeconds,3600)||d.terrain!==null||d.resistance!==null)return null;
  dose={groups:d.groups.map(g=>({count:g.count,metres:g.metres})),betweenRepsSeconds:d.betweenRepsSeconds,betweenGroupsSeconds:d.betweenGroupsSeconds,terrain:null,resistance:null};
 }else if(p.kind==="nested-fly"){
  if(!exact(d,["outer","inner","timedMetres","statedAccelerationMetres","runInBasis","runOutMetres","betweenRepsSeconds","betweenGroupsSeconds"])||![d.outer,d.inner].every(n=>count(n,999))||d.outer*d.inner>1000||!count(d.timedMetres,10000)||!count(d.statedAccelerationMetres,10000)||!["unknown","per-repetition"].includes(d.runInBasis)||!nullable(d.runOutMetres,10000)||!nullable(d.betweenRepsSeconds,3600)||!nullable(d.betweenGroupsSeconds,3600)||d.runInBasis==="unknown"&&d.runOutMetres!==null)return null;
  dose={outer:d.outer,inner:d.inner,timedMetres:d.timedMetres,statedAccelerationMetres:d.statedAccelerationMetres,runInBasis:d.runInBasis,runOutMetres:d.runOutMetres,betweenRepsSeconds:d.betweenRepsSeconds,betweenGroupsSeconds:d.betweenGroupsSeconds};
 }else if(p.kind==="isometric-circuit"){
  if(!exact(d,["statedCount","statedSeconds","basis","stationDefinitions","recoverySeconds"])||!count(d.statedCount,999)||!count(d.statedSeconds,3600)||!["unknown","whole-circuit","per-station"].includes(d.basis)||d.stationDefinitions!==null||!nullable(d.recoverySeconds,3600))return null;
  dose={statedCount:d.statedCount,statedSeconds:d.statedSeconds,basis:d.basis,stationDefinitions:null,recoverySeconds:d.recoverySeconds};
 }else return null;
 return {date:p.date,session:p.session,order:p.order,role:p.role,kind:p.kind,dose};
}
function groupedSourceLine(raw,heading,ctx){
 if(typeof raw!=="string"||raw.length>2000||typeof heading!=="string")return null;
 let m,p,unresolvedTail=null;
 if(heading==="Acceleration"&&/^[1-9]\d{0,2}x[1-9]\d{0,3}m(?:, [1-9]\d{0,2}x[1-9]\d{0,3}m)+$/.test(raw)){
  p={...ctx,kind:"acceleration-series",dose:{groups:[...raw.matchAll(/(\d+)x(\d+)m/g)].map(x=>({count:+x[1],metres:+x[2]})),betweenRepsSeconds:null,betweenGroupsSeconds:null,terrain:null,resistance:null}};
 }else if(heading==="Max Velocity Sprints"&&(m=/^([1-9]\d{0,2})x \(([1-9]\d{0,2})xFly ([1-9]\d{0,3})m\) w\/ ([1-9]\d{0,3})m Acceleration Zone$/.exec(raw))){
  p={...ctx,kind:"nested-fly",dose:{outer:+m[1],inner:+m[2],timedMetres:+m[3],statedAccelerationMetres:+m[4],runInBasis:"unknown",runOutMetres:null,betweenRepsSeconds:null,betweenGroupsSeconds:null}};
 }else if(m=/^([1-9]\d{0,2})x([1-9]\d{0,3})sec Isometric Circuit(, .+)?$/.exec(raw)){
  unresolvedTail=m[3]??null;
  p={...ctx,kind:"isometric-circuit",dose:{statedCount:+m[1],statedSeconds:+m[2],basis:"unknown",stationDefinitions:null,recoverySeconds:null}};
 }else return null;
 const prescription=groupedDose(p);
 return prescription?{prescription,raw,heading,unresolvedTail,sourceSelectionReviewed:false}:null;
}
function groupedProjection(p){
 const v=groupedDose(p);if(!v)return null;const d=v.dose;
 const base={kind:v.kind,actual:null,assignmentAuthorized:false};
 if(v.kind==="acceleration-series")return {...base,repetitions:d.groups.reduce((n,g)=>n+g.count,0),prescribedDistanceM:d.groups.reduce((n,g)=>n+g.count*g.metres,0),recoveryKnown:d.betweenRepsSeconds!==null&&d.betweenGroupsSeconds!==null};
 if(v.kind==="nested-fly"){
  const repetitions=d.outer*d.inner,timedZoneM=repetitions*d.timedMetres,runInM=d.runInBasis==="per-repetition"?repetitions*d.statedAccelerationMetres:null,runOutM=d.runOutMetres===null?null:repetitions*d.runOutMetres;
  return {...base,repetitions,timedZoneM,runInM,runOutM,knownDistanceSubtotalM:timedZoneM+(runInM??0)+(runOutM??0),totalDistanceM:runInM===null||runOutM===null?null:timedZoneM+runInM+runOutM,measuredHighSpeedM:null};
 }
 return {...base,statedCount:d.statedCount,statedSeconds:d.statedSeconds,circuitWorkSeconds:d.basis==="whole-circuit"?d.statedCount*d.statedSeconds:null,individualHoldSeconds:null,elapsedSeconds:null};
}
function groupedPlan(mode,value,typed){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 const v=mode==="import"?(typeof value==="string"&&value.length<=4000000?JSON.parse(value):null):value;
 if(!["export","import"].includes(mode)||!exact(v,["scope","revision","baseRevision","rows"])||!exact(v.scope,["tenant","program","lineage"])||!Object.values(v.scope).every(id)||![v.revision,v.baseRevision].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=1e9)||v.revision<v.baseRevision||!Array.isArray(v.rows)||!v.rows.length||v.rows.length>5000)return hold("invalid plan");
 const ids=new Set(),slots=new Set(),rows=[];
 for(const r of v.rows){
  if(!exact(r,["id","state","prescription"])||!id(r.id)||ids.has(r.id)||!["active","deleted"].includes(r.state))return hold("invalid record");ids.add(r.id);
  const p=r.state==="deleted"?null:groupedDose(r.prescription)??typed?.(r.prescription);
  if(r.state==="deleted"?r.prescription!==null:!p)return hold("unsupported prescription");
  if(p){const slot=JSON.stringify([p.date,p.session,p.order]);if(slots.has(slot))return hold("duplicate slot");slots.add(slot);}
  rows.push({id:r.id,state:r.state,prescription:p});
 }
 const state={scope:{tenant:v.scope.tenant,program:v.scope.program,lineage:v.scope.lineage},revision:v.revision,baseRevision:v.baseRevision,rows};
 const json=JSON.stringify(state);if(json.length>4000000)return hold("file limit");
 return {status:"REVIEW_REQUIRED",...(mode==="export"?{json}:{state}),writeAuthorized:false};
 }catch{return hold("invalid grouped interchange")}
}
function groupedMerge(input,merge,typed){
 const hold=reason=>({status:"HOLD",reason,writeAuthorized:false});
 try{
 if([input.base,input.app,input.sheet].some(s=>groupedPlan("export",s,typed).status!=="REVIEW_REQUIRED"))return hold("invalid grouped input");
 const r=merge(input,p=>groupedDose(p)??typed?.(p));
 if(r.draft&&groupedPlan("export",r.draft,typed).status!=="REVIEW_REQUIRED")return hold("merged placement collision");
 return r;
 }catch{return hold("invalid merge")}
}
function groupedTests(merge,typed){
 const ctx={date:"2027-01-04",session:"fixture-am",order:1,role:"unknown"},s=groupedSourceLine("4x15m, 2x25m","Acceleration",ctx),f=groupedSourceLine("2x (3xFly 15m) w/ 25m Acceleration Zone","Max Velocity Sprints",{...ctx,order:2}),i=groupedSourceLine("4x20sec Isometric Circuit, Other work","Weight Room",{...ctx,order:3});
 const scope={tenant:"fixture-team",program:"fixture-plan",lineage:"fixture-link"},rows=[s,f,i].map((x,j)=>({id:"fixture-"+j,state:"active",prescription:x.prescription})),base={scope,revision:1,baseRevision:1,rows};
 const patch=(j,dose)=>rows.map((r,k)=>k===j?{...r,prescription:{...r.prescription,dose:{...r.prescription.dose,...dose}}}:r);
 const run=(extra={})=>groupedMerge({scope,base,app:{...base,revision:2},sheet:base,editableFrom:"2027-01-01",locks:[],review:null,...extra},merge,typed);
 const tests=[
 ["ordered ladder distance and reps",()=>groupedProjection(s.prescription).prescribedDistanceM===110&&groupedProjection(s.prescription).repetitions===6],
 ["identical series not recognized in unknown context",()=>groupedSourceLine(s.raw,"Tempo",ctx)===null],
 ["nested groups retained",()=>f.prescription.dose.outer===2&&f.prescription.dose.inner===3],
 ["unknown run-in basis withheld",()=>groupedProjection(f.prescription).runInM===null&&groupedProjection(f.prescription).timedZoneM===90],
 ["reviewed per-rep run-in subtotal",()=>{const x=groupedProjection({...f.prescription,dose:{...f.prescription.dose,runInBasis:"per-repetition"}});return x.runInM===150&&x.knownDistanceSubtotalM===240&&x.totalDistanceM===null}],
 ["explicit zero runout makes total complete",()=>groupedProjection({...f.prescription,dose:{...f.prescription.dose,runInBasis:"per-repetition",runOutMetres:0}}).totalDistanceM===240],
 ["unknown recovery not zero",()=>f.prescription.dose.betweenRepsSeconds===null],
 ["isometric duration basis unknown",()=>groupedProjection(i.prescription).circuitWorkSeconds===null&&groupedProjection(i.prescription).individualHoldSeconds===null],
 ["whole circuit work time not individual hold",()=>{const x=groupedProjection({...i.prescription,dose:{...i.prescription.dose,basis:"whole-circuit"}});return x.circuitWorkSeconds===80&&x.individualHoldSeconds===null&&x.elapsedSeconds===null}],
 ["compound tail retained",()=>i.unresolvedTail===", Other work"],
 ["no role inferred",()=>i.prescription.role==="unknown"],
 ["group count limit",()=>groupedSourceLine("99x (99xFly 15m) w/ 25m Acceleration Zone","Max Velocity Sprints",ctx)===null],
 ["portable JSON roundtrip exact",()=>JSON.stringify(groupedPlan("import",groupedPlan("export",base,typed).json,typed).state)===JSON.stringify(base)],
 ["independent grouped edits merged",()=>{const r=run({app:{...base,revision:2,rows:patch(0,{betweenRepsSeconds:60})},sheet:{...base,rows:patch(1,{inner:4})}});return r.draft.rows[0].prescription.dose.betweenRepsSeconds===60&&r.draft.rows[1].prescription.dose.inner===4}],
 ["competing nested edits held",()=>run({app:{...base,revision:2,rows:patch(1,{inner:4})},sheet:{...base,rows:patch(1,{outer:3})}}).draft===null],
 ["protected circuit edit held",()=>run({sheet:{...base,rows:patch(2,{statedSeconds:30})},locks:[{id:rows[2].id,reason:"completed"}]}).draft===null],
 ["duplicate order held",()=>groupedPlan("export",{...base,rows:[...rows,{...rows[0],id:"fixture-dup"}]},typed).status==="HOLD"],
 ["typed strength and nested record same merge",()=>{const p=typed({date:ctx.date,session:ctx.session,order:4,role:"main",exercise:"Squat",kind:"sets-reps",sets:[2,2],dose:[5,5],sideBasis:"total",load:null,notes:""});const b={...base,rows:[...rows,{id:"fixture-strength",state:"active",prescription:p}]};return run({base:b,app:b,sheet:b}).draft.rows.length===4}],
 ["actual fields not accepted",()=>groupedDose({...s.prescription,actual:1})===null],
 ["no assignment authority",()=>!run().writeAuthorized&&!groupedProjection(s.prescription).assignmentAuthorized]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {groupedDose,groupedSourceLine,groupedProjection,groupedPlan,groupedMerge,groupedTests};
