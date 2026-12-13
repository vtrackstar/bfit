// Research-only mixed program with first-class pinned routine references.
// The portable plan holds references, not duplicated routine bodies or athlete-specific values.
// The receiving service must independently obtain the exact authorized library and accepted versions.
function routineProgramReview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const version=x=>Number.isSafeInteger(x)&&x>=1&&x<=1e9;
 const key=r=>JSON.stringify([r.id,r.version]);
 try{
 if(!exact(input,["scope","library","accepted","registry","base","app","sheet","editableFrom","locks"])||!exact(input.scope,["tenant","program","lineage"])||!Object.values(input.scope).every(id)||!id(input.library))return hold("invalid scope");
 const validated=deps.routineLibraryPreview({tenant:input.scope.tenant,library:input.library,program:input.scope.program,editableFrom:input.editableFrom,accepted:input.accepted,registry:input.registry,prior:[],next:[],locks:[]},null,deps);
 if(validated.status!=="REVIEW_REQUIRED")return hold("routine registry held");
 const accepted=new Map(input.accepted.map(r=>[key(r),r])),registry=new Map(input.registry.map(r=>[key(r),r]));
 const ref=(p,reg)=>{
  if(!exact(p,["date","session","order","role","kind","routine"])||p.kind!=="routine-ref"||!exact(p.routine,["library","id","version"])||p.routine.library!==input.library||!id(p.routine.id)||!version(p.routine.version))return null;
  const r=reg.get(key(p.routine));if(!r||r.role!==p.role)return null;
  const expanded=deps.coachBlockDose({date:p.date,session:p.session,order:p.order,role:p.role,kind:"coach-block",dose:r.dose});
  if(!expanded)return null;
  return {date:expanded.date,session:expanded.session,order:expanded.order,role:expanded.role,kind:"routine-ref",routine:{library:input.library,id:r.id,version:r.version}};
 };
 const normalize=reg=>p=>ref(p,reg)??deps.coachBlockDose(p)??deps.typedDose(p);
 for(const [plan,reg] of [[input.base,accepted],[input.app,accepted],[input.sheet,registry]]){
  if(deps.groupedPlan("export",plan,normalize(reg)).status!=="REVIEW_REQUIRED")return hold("invalid or unaccepted program routine reference");
 }
 const mergeInput={scope:input.scope,base:input.base,app:input.app,sheet:input.sheet,editableFrom:input.editableFrom,locks:input.locks,review:null};
 const first=deps.groupedMerge(mergeInput,deps.roundtripMerge,normalize(registry));
 if(first.status!=="REVIEW_REQUIRED")return hold("mixed program merge held");
 // The prior merge snapshot binds references, but not unaccepted definition content. Bind the entire registry too.
 const challenge=JSON.stringify(["bfit-routine-program-v1",validated.challenge,first.snapshot]);
 if(approval!==null&&(!exact(approval,["challenge","choices"])||approval.challenge!==challenge||!Array.isArray(approval.choices)))return hold("stale routine program review");
 const merged=approval===null?first:deps.groupedMerge({...mergeInput,review:{snapshot:first.snapshot,choices:approval.choices}},deps.roundtripMerge,normalize(registry));
 if(merged.status!=="REVIEW_REQUIRED")return hold("mixed routine program resolution held");
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,merge:merged,draft:null,portable:null,expanded:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(!merged.draft)return common;
 const portable=deps.groupedPlan("export",merged.draft,normalize(registry));
 const parsed=deps.groupedPlan("import",portable.json,normalize(registry));
 if(parsed.status!=="REVIEW_REQUIRED"||JSON.stringify(parsed.state)!==JSON.stringify(merged.draft))return hold("portable reference roundtrip mismatch");
 const expanded=merged.draft.rows.filter(r=>r.state==="active").map(r=>{
  const p=r.prescription;
  if(p.kind!=="routine-ref")return {id:r.id,prescription:p,routine:null};
  const v=registry.get(key(p.routine)),prescription=deps.coachBlockDose({date:p.date,session:p.session,order:p.order,role:p.role,kind:"coach-block",dose:v.dose});
  return {id:r.id,prescription,routine:p.routine};
 });
 if(expanded.some(r=>!r.prescription))return hold("unresolved reference");
 return {...common,draft:merged.draft,portable:{schema:"bfit-routine-program-v1",json:portable.json,library:input.library,externalRegistryRequired:true},expanded,executionAuthorized:false};
 }catch{return hold("invalid routine program");}
}
function routineProgramTests(deps){
 const scope={tenant:"fixture-org",program:"fixture-plan",lineage:"fixture-link"},library="fixture-library";
 const option={id:"fixture-opt",exercise:"fixture-row",label:"Row",kind:"reps",amount:8,sideBasis:"total",load:null,notes:""};
 const routine=(version,amount)=>({tenant:scope.tenant,library,id:"fixture-routine",version,name:"Preparation",role:"warmup",dose:{mode:"sequence",rounds:1,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:null,stations:[{id:"fixture-station",options:[{...option,amount}]}]}});
 const a={id:"fixture-a",state:"active",prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"warmup",kind:"routine-ref",routine:{library,id:"fixture-routine",version:1}}};
 const b={id:"fixture-b",state:"active",prescription:{date:"2027-01-04",session:"fixture-am",order:2,role:"main",exercise:"Squat",kind:"sets-reps",sets:[3,3],dose:[5,5],sideBasis:"total",load:null,notes:""}};
 const rev=(n)=>({...a,prescription:{...a.prescription,routine:{...a.prescription.routine,version:n}}});
 const plan=(rows,revision=1)=>({scope,revision,baseRevision:1,rows});
 const f=()=>({scope,library,accepted:[routine(1,8)],registry:[routine(1,8),routine(2,10)],base:plan([a,b]),app:plan([a,b],2),sheet:plan([rev(2),b]),editableFrom:"2027-01-01",locks:[]});
 const run=(x,a=null)=>routineProgramReview(x,a,deps);
 const amount=r=>r.expanded.find(x=>x.id===a.id).prescription.dose.stations[0].options[0].amount;
 const cases=[
 ["routine and main lift share a plan",()=>{const r=run(f());return r.draft.rows.length===2&&amount(r)===10}],
 ["portable retains pinned reference without routine body",()=>{const r=run(f());return r.portable.externalRegistryRequired&&r.portable.json.includes("routine-ref")&&!r.portable.json.includes("fixture-opt")}],
 ["expanded occurrence retains original row ID and reference",()=>{const r=run(f()).expanded[0];return r.id===a.id&&r.routine.version===2}],
 ["independent main lift edit merged with routine revision",()=>{const x=f();x.app=plan([a,{...b,prescription:{...b.prescription,dose:[6,6]}}],2);const r=run(x);return amount(r)===10&&r.draft.rows[1].prescription.dose[0]===6}],
 ["completed reference change protected",()=>{const x=f();x.locks=[{id:a.id,reason:"completed"}];const r=run(x);return r.draft===null&&amount(run(x,{challenge:r.challenge,choices:[{id:a.id,choice:"app"}]}))===8}],
 ["pending offline reference protected",()=>{const x=f();x.locks=[{id:a.id,reason:"pending-offline"}];return run(x).merge.conflicts[0].reason==="pending-offline"}],
 ["routine version must exist",()=>{const x=f();x.sheet=plan([rev(3),b]);return run(x).status==="HOLD"}],
 ["app cannot claim unaccepted routine version",()=>{const x=f();x.app=plan([rev(2),b],2);return run(x).status==="HOLD"}],
 ["cross-library reference held",()=>{const x=f();x.sheet=plan([{...a,prescription:{...a.prescription,routine:{...a.prescription.routine,library:"fixture-other"}}},b]);return run(x).status==="HOLD"}],
 ["conflicting lift slot held",()=>{const x=f();x.sheet=plan([rev(2),{...b,prescription:{...b.prescription,order:1}}]);return run(x).status==="HOLD"}],
 ["stale definition change invalidates choices",()=>{const x=f();x.locks=[{id:a.id,reason:"completed"}];const r=run(x);x.registry[1].dose.stations[0].options[0].amount=11;return run(x,{challenge:r.challenge,choices:[{id:a.id,choice:"app"}]}).status==="HOLD"}],
 ["missing routine occurrence not deletion",()=>{const x=f();x.sheet=plan([b]);return run(x).status==="HOLD"}],
 ["no assignment or history authority",()=>{const r=run(f());return !r.executionAuthorized&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged}],
 ["input unchanged",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {routineProgramReview,routineProgramTests};
