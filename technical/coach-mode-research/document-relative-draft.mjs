// Local research only: fresh source decisions -> relative-load projection, retaining original formula.
// Does not convert a relative instruction to a permanent mass prescription or execute the workout.
function documentRelativeDraft(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",candidates:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
 try{
 if(!exact(input,["source","tenant","subject","program","editableFrom","benchmarks","acceptedBenchmarks","placements"])||![input.tenant,input.subject,input.program].every(id)||!Array.isArray(input.placements)||!input.placements.length||input.placements.length>5000||approval===null)return hold("explicit scoped source and benchmark selection required");
 const d=deps.documentDetailReview(input.source,deps.weekdayDocumentReview),q=deps.documentDecisionReview(input.source,approval,deps);
 if(d.status!=="REVIEW_REQUIRED"||q.status!=="REVIEW_REQUIRED")return hold("fresh source review held");
 const answers=new Map(q.decisions.map(a=>[a.id,a.value])),lines=new Map(d.lines.map(l=>[[l.location.row,l.location.column,l.location.line].join("-"),l])),used=new Set(),ids=new Set(),slots=new Set(),next=[],candidates=[];
 for(const p of input.placements){
  if(!exact(p,["row","column","line","id","date","session","order","role","exercise","benchmark","rounding"])||![p.row,p.column,p.line].every(x=>int(x,1,10000))||![p.id,p.session,p.exercise].every(id)||!int(p.order,1,10000)||!["warmup","main","supplemental","cooldown","recovery"].includes(p.role)||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date)return hold("invalid placement");
  const k=[p.row,p.column,p.line].join("-"),l=lines.get(k),slot=JSON.stringify([p.date,p.session,p.order]);
  if(!l||used.has(k)||ids.has(p.id)||slots.has(slot)||l.kind!=="sets-reps"||l.fragments.length!==1||l.context!==null||l.weekdays.length!==1||weekdays[new Date(p.date).getUTCDay()]!==l.weekdays[0]||d.lines.some(x=>x.location.row===p.row&&x.location.column===p.column&&x.location.line<p.line&&["group-heading","compound-group"].includes(x.kind)))return hold("independent single-day relative prescription required");
  const f=l.fragments[0].proposal,basis=answers.get("load-"+k+"-1"),side=f.side??answers.get("side-"+k+"-1");
  if(f.kind!=="sets-reps"||!f.load||!["percent","bodyweight-multiple"].includes(f.load.kind)||answers.get("tokens-"+p.row+"-"+p.column)!=="confirm"||!side||!basis||basis==="retain-instruction")return hold("unresolved relative dose or counting");
  // Percent of bodyweight alone does not say external vs total-system mass. Keep it held here.
  if(f.load.kind==="percent"&&basis==="bodyweight")return hold("bodyweight percentage load meaning needs review");
  const relative={kind:f.load.kind,value:f.load.value,basis};
  next.push({id:p.id,date:p.date,exercise:p.exercise,relative,benchmark:p.benchmark,rounding:p.rounding});
  candidates.push({id:p.id,date:p.date,session:p.session,order:p.order,role:p.role,exercise:p.exercise,sourceExercise:f.exercise,sets:[f.sets,f.sets],dose:f.dose,sideBasis:side,relative,source:{row:p.row,column:p.column,line:p.line,start:l.location.start,end:l.location.end,raw:l.raw}});
  used.add(k);ids.add(p.id);slots.add(slot);
 }
 const projection=deps.relativeLoadPreview({tenant:input.tenant,subject:input.subject,program:input.program,editableFrom:input.editableFrom,benchmarks:input.benchmarks,acceptedBenchmarks:input.acceptedBenchmarks,prior:[],next,locks:[]});
 if(projection.status!=="REVIEW_REQUIRED")return hold("benchmark projection held");
 const byId=new Map(projection.rows.map(r=>[r.id,r.projection]));
 return {status:"REVIEW_REQUIRED",authority:"none",candidates:candidates.map(c=>({...c,projection:byId.get(c.id)})),unresolved:projection.unresolved,unselectedMaterialLines:d.counts.material-candidates.length,remainingDecisions:q.remaining.length,wholeProgramReady:false,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 }catch{return hold("invalid relative document draft");}
}
function documentRelativeTests(deps){
 const tenant="fixture-org",subject="fixture-athlete",program="fixture-plan",exercise="fixture-squat";
 const fixture=(body,header="Monday")=>({table:{number:1,rows:2,columns:2,cells:["D",header,"",body].map((text,i)=>({row:Math.floor(i/2)+1,column:i%2+1,text,start:i*2000,end:i*2000+text.length}))},headerRow:1,labelColumn:1,columns:[{column:2,weekdays:header.toLowerCase().split("/"),reviewed:true}],rowRoles:[{row:2,role:"training-detail",reviewed:true}]});
 const b={tenant,subject,id:"fixture-max",version:1,exercise,kind:"one-rep-max",value:100,unit:"kg",basis:"combined",effectiveFrom:"2027-01-01",validThrough:null,recordedOn:"2027-01-01"};
 const f=()=>({source:fixture("Squat 3x5 @ 80%"),tenant,subject,program,editableFrom:"2027-01-01",benchmarks:[b],acceptedBenchmarks:[b],placements:[{row:2,column:2,line:1,id:"fixture-row",date:"2027-01-04",session:"fixture-am",order:1,role:"main",exercise,benchmark:{id:b.id,version:1},rounding:{mode:"none",increment:null,unit:"kg"}}]});
 const run=(x,extra=[{id:"side-2-2-1-1",value:"total"},{id:"load-2-2-1-1",value:"one-rep-max"}])=>documentRelativeDraft(x,{challenge:deps.documentDecisionReview(x.source,null,deps).challenge,decisions:[{id:"tokens-2-2",value:"confirm"},...extra]},deps);
 const cases=[
 ["source percentage preserved alongside projection",()=>{const r=run(f()).candidates[0];return r.relative.value===80&&r.projection.projected===80&&r.source.raw==="Squat 3x5 @ 80%"}],
 ["missing side not inferred",()=>run(f(),[{id:"load-2-2-1-1",value:"one-rep-max"}]).status==="HOLD"],
 ["missing basis not inferred",()=>run(f(),[{id:"side-2-2-1-1",value:"total"}]).status==="HOLD"],
 ["unknown bodyweight load meaning held",()=>run(f(),[{id:"side-2-2-1-1",value:"total"},{id:"load-2-2-1-1",value:"bodyweight"}]).status==="HOLD"],
 ["wrong benchmark exercise unresolved",()=>{const x=f();x.placements[0].exercise="fixture-other";return run(x).unresolved.length===1}],
 ["wrong weekday held",()=>{const x=f();x.placements[0].date="2027-01-05";return run(x).status==="HOLD"}],
 ["duplicate identity held",()=>{const x=f();x.placements.push({...x.placements[0],order:2});return run(x).status==="HOLD"}],
 ["grouped relative instruction held",()=>{const x=f();x.source=fixture("Circuit (3 rounds)\nSquat 3x5 @ 80%");x.placements[0].line=2;return run(x,[{id:"side-2-2-2-1",value:"total"},{id:"load-2-2-2-1",value:"one-rep-max"}]).status==="HOLD"}],
 ["relative loading never coerced to mass field",()=>{const r=run(f()).candidates[0];return !Object.hasOwn(r,"load")&&r.relative.kind==="percent"}],
 ["no assignment or full readiness",()=>{const r=run(f());return !r.writeAuthorized&&!r.assignmentAuthorized&&!r.wholeProgramReady&&!r.actualHistoryChanged}]
 ];return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {documentRelativeDraft,documentRelativeTests};
