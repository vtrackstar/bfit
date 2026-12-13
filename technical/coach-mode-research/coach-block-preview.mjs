// Research-only shared coach block: station options, explicit visit order and relative formulas.
// Athlete-specific benchmark values and selected alternatives are NOT stored in the shared plan.
function coachBlockDose(p){
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const num=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=max&&Math.abs(x*1000-Math.round(x*1000))<1e-7;
 const text=(x,n)=>typeof x==="string"&&x.length<=n&&!/[\u0000-\u001f\u007f]/.test(x);
 const rest=x=>x===null||int(x,0,3600);
 try{
 if(!exact(p,["date","session","order","role","kind","dose"])||typeof p.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date||!id(p.session)||!int(p.order,1,10000)||!["warmup","main","supplemental","cooldown","recovery"].includes(p.role)||p.kind!=="coach-block")return null;
 const d=p.dose;
 if(!exact(d,["mode","rounds","traversal","stationRestSeconds","roundRestSeconds","stations"])||!["sequence","circuit","superset"].includes(d.mode)||!int(d.rounds,1,99)||!["round-major","station-major"].includes(d.traversal)||!rest(d.stationRestSeconds)||!rest(d.roundRestSeconds)||!Array.isArray(d.stations)||!d.stations.length||d.stations.length>40||d.stations.length*d.rounds>1000||d.mode==="sequence"&&d.rounds!==1||d.mode==="superset"&&(d.stations.length!==2||d.traversal!=="round-major"))return null;
 const stations=[],ids=new Set(),optionIds=new Set();
 for(const s of d.stations){
  if(!exact(s,["id","options"])||!id(s.id)||ids.has(s.id)||!Array.isArray(s.options)||!s.options.length||s.options.length>8)return null;
  ids.add(s.id);const options=[];
  for(const o of s.options){
   if(!exact(o,["id","exercise","label","kind","amount","sideBasis","load","notes"])||!id(o.id)||optionIds.has(o.id)||!id(o.exercise)||!text(o.label,300)||!o.label.trim()||!text(o.notes,1000)||!["reps","hold","activity","distance"].includes(o.kind)||!num(o.amount,o.kind==="reps"?999:o.kind==="distance"?10000:3600)||o.kind!=="distance"&&!Number.isSafeInteger(o.amount)||!["total","per-side","per-leg","per-arm"].includes(o.sideBasis))return null;
   if(o.kind==="activity"&&o.sideBasis!=="total")return null;
   optionIds.add(o.id);let load=null;
   if(o.load!==null){
    if(!["reps","hold"].includes(o.kind))return null;
    const l=o.load;
    if(l.kind==="mass"){
     if(!exact(l,["kind","value","unit","basis"])||!num(l.value,10000)||!["kg","lb"].includes(l.unit)||!["combined","per-implement"].includes(l.basis))return null;
     load={kind:l.kind,value:l.value,unit:l.unit,basis:l.basis};
    }else{
     if(!exact(l,["kind","value","basis","rounding"])||!["percent","bodyweight-multiple"].includes(l.kind)||!num(l.value,l.kind==="percent"?200:10)||!(l.kind==="percent"?["one-rep-max","training-max"].includes(l.basis):["external-load","total-system-load"].includes(l.basis))||!exact(l.rounding,["mode","increment","unit"])||!["none","down","nearest","up"].includes(l.rounding.mode)||!(l.rounding.mode==="none"?l.rounding.increment===null:num(l.rounding.increment,1000))||!["kg","lb"].includes(l.rounding.unit))return null;
     load={kind:l.kind,value:l.value,basis:l.basis,rounding:{mode:l.rounding.mode,increment:l.rounding.increment,unit:l.rounding.unit}};
    }
   }
   options.push({id:o.id,exercise:o.exercise,label:o.label,kind:o.kind,amount:o.amount,sideBasis:o.sideBasis,load,notes:o.notes});
  }
  stations.push({id:s.id,options});
 }
 return {date:p.date,session:p.session,order:p.order,role:p.role,kind:p.kind,dose:{mode:d.mode,rounds:d.rounds,traversal:d.traversal,stationRestSeconds:d.stationRestSeconds,roundRestSeconds:d.roundRestSeconds,stations}};
 }catch{return null;}
}
// Athlete-specific projection: explicit option and benchmark binding for every station.
// Retains unknown recovery and never treats a planned visit as a completed bout.
function coachBlockProjection(input,relativeLoadPreview){
 const hold=reason=>({status:"HOLD",reason,authority:"none",visits:[],writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 try{
 if(!exact(input,["tenant","subject","program","block","prescription","selections","benchmarks","acceptedBenchmarks","editableFrom"])||![input.tenant,input.subject,input.program,input.block].every(id)||!Array.isArray(input.selections)||!Array.isArray(input.benchmarks)||!Array.isArray(input.acceptedBenchmarks))return hold("invalid scope");
 const p=coachBlockDose(input.prescription);
 if(!p||input.selections.length!==p.dose.stations.length)return hold("explicit station selection required");
 const map=new Map(),next=[],selected=[];
 for(const x of input.selections){
  if(!exact(x,["station","option","benchmark"])||map.has(x.station))return hold("invalid station selection");
  const s=p.dose.stations.find(s=>s.id===x.station),o=s?.options.find(o=>o.id===x.option);
  if(!o)return hold("option not in station");
  const relative=o.load&&o.load.kind!=="mass";
  if(relative){
   if(!exact(x.benchmark,["id","version"]))return hold("relative benchmark must be selected");
   next.push({id:o.id,date:p.date,exercise:o.exercise,relative:{kind:o.load.kind,value:o.load.value,basis:o.load.basis},benchmark:x.benchmark,rounding:o.load.rounding});
  }else if(x.benchmark!==null)return hold("unexpected benchmark");
  map.set(x.station,{o,benchmark:x.benchmark});
 }
 const load=relativeLoadPreview({tenant:input.tenant,subject:input.subject,program:input.program,editableFrom:input.editableFrom,benchmarks:input.benchmarks,acceptedBenchmarks:input.acceptedBenchmarks,prior:[],next,locks:[]});
 if(load.status!=="REVIEW_REQUIRED")return hold("benchmark registry held");
 const loads=new Map(load.rows.map(r=>[r.id,r.projection]));
 for(const s of p.dose.stations){const {o,benchmark}=map.get(s.id);selected.push({station:s.id,option:o,benchmark,projection:loads.get(o.id)??null});}
 const visits=[];
 const visit=(s,i)=>visits.push({path:[input.block,s.station,i],station:s.station,option:s.option.id,round:i,dose:{kind:s.option.kind,amount:s.option.amount,sideBasis:s.option.sideBasis},load:s.option.load,projection:s.projection,actual:null});
 if(p.dose.traversal==="round-major"){for(let i=1;i<=p.dose.rounds;i++)for(const s of selected)visit(s,i);}
 else{for(const s of selected)for(let i=1;i<=p.dose.rounds;i++)visit(s,i);}
 // Rest fields are retained but no elapsed timing derived: boundary semantics differ by traversal.
 return {status:"REVIEW_REQUIRED",authority:"none",subject:input.subject,block:input.block,prescription:p,selected,visits,unresolved:load.unresolved,stationRestSeconds:p.dose.stationRestSeconds,roundRestSeconds:p.dose.roundRestSeconds,elapsedSeconds:null,executionAuthorized:false,actualHistoryChanged:false,writeAuthorized:false,assignmentAuthorized:false};
 }catch{return hold("invalid block projection");}
}
function coachBlockTests(relativeLoadPreview){
 const tenant="fixture-team",subject="fixture-athlete",exercise="fixture-squat";
 const o=(id,exercise,label,load=null,kind="reps",amount=5)=>({id,exercise,label,kind,amount,sideBasis:"total",load,notes:""});
 const relative={kind:"percent",value:80,basis:"one-rep-max",rounding:{mode:"none",increment:null,unit:"kg"}};
 const b={tenant,subject,id:"fixture-max",version:1,exercise,kind:"one-rep-max",value:100,unit:"kg",basis:"combined",recordedOn:"2027-01-01",effectiveFrom:"2027-01-01",validThrough:null};
 const f=()=>({tenant,subject,program:"fixture-program",block:"fixture-block",prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",kind:"coach-block",dose:{mode:"circuit",rounds:3,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:90,stations:[{id:"fixture-station-a",options:[o("fixture-option-a",exercise,"Squat",relative),o("fixture-option-b","fixture-box","Box squat")]},{id:"fixture-station-b",options:[o("fixture-option-c","fixture-row","Row",{kind:"mass",value:20,unit:"kg",basis:"per-implement"})]}]}},selections:[{station:"fixture-station-a",option:"fixture-option-a",benchmark:{id:b.id,version:1}},{station:"fixture-station-b",option:"fixture-option-c",benchmark:null}],benchmarks:[b],acceptedBenchmarks:[b],editableFrom:"2027-01-01"});
 const run=x=>coachBlockProjection(x,relativeLoadPreview);
 const tests=[
 ["shared template has no personal benchmark",()=>!JSON.stringify(coachBlockDose(f().prescription)).includes("fixture-max")],
 ["three rounds two stations six visits",()=>run(f()).visits.length===6],
 ["round-major order",()=>run(f()).visits.map(v=>v.round).join()==="1,1,2,2,3,3"],
 ["station-major order",()=>{const x=f();x.prescription.dose.traversal="station-major";return run(x).visits.map(v=>v.round).join()==="1,2,3,1,2,3"}],
 ["selected option relative projection",()=>run(f()).visits[0].projection.projected===80],
 ["second athlete distinct target same shared plan",()=>{const x=f();x.subject="fixture-other";x.benchmarks=[{...b,subject:x.subject,value:125}];x.acceptedBenchmarks=x.benchmarks;return run(x).visits[0].projection.projected===100&&JSON.stringify(run(x).prescription)===JSON.stringify(run(f()).prescription)}],
 ["alternative selected not both performed",()=>{const x=f();x.selections[0]={station:"fixture-station-a",option:"fixture-option-b",benchmark:null};return run(x).visits.filter(v=>v.station==="fixture-station-a").every(v=>v.option==="fixture-option-b"&&v.projection===null)}],
 ["missing selection held",()=>{const x=f();x.selections.pop();return run(x).status==="HOLD"}],
 ["foreign station option held",()=>{const x=f();x.selections[0].option="fixture-option-c";return run(x).status==="HOLD"}],
 ["wrong benchmark exercise unresolved",()=>{const x=f();x.benchmarks=[{...b,exercise:"fixture-other"}];x.acceptedBenchmarks=x.benchmarks;return run(x).unresolved.length===1}],
 ["missing benchmark held",()=>{const x=f();x.selections[0].benchmark=null;return run(x).status==="HOLD"}],
 ["unknown rest not zero",()=>run(f()).stationRestSeconds===null&&run(f()).elapsedSeconds===null],
 ["superset requires exactly two stations",()=>{const x=f();x.prescription.dose.mode="superset";x.prescription.dose.stations.pop();return coachBlockDose(x.prescription)===null}],
 ["station ID collision held",()=>{const x=f();x.prescription.dose.stations[1].id="fixture-station-a";return coachBlockDose(x.prescription)===null}],
 ["alternative ID collision held",()=>{const x=f();x.prescription.dose.stations[1].options[0].id="fixture-option-a";return coachBlockDose(x.prescription)===null}],
 ["activity is not hold",()=>{const x=f();const opt=x.prescription.dose.stations[1].options[0];opt.kind="activity";opt.amount=60;opt.load=null;return run(x).visits[1].dose.kind==="activity"}],
 ["actuals cannot enter plan",()=>{const x=f();x.prescription.dose.stations[0].options[0].actual=5;return coachBlockDose(x.prescription)===null}],
 ["stable visit paths",()=>new Set(run(f()).visits.map(v=>JSON.stringify(v.path))).size===6],
 ["no execution or writes",()=>{const r=run(f());return !r.executionAuthorized&&!r.writeAuthorized&&!r.assignmentAuthorized&&!r.actualHistoryChanged&&r.visits.every(v=>v.actual===null)}],
 ["inputs unchanged",()=>{const x=f(),s=JSON.stringify(x);run(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {coachBlockDose,coachBlockProjection,coachBlockTests};
