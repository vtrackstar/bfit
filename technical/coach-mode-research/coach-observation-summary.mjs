// Research-only read projection. Context and evidence must be independently retrieved
// under authorized analytics access; never accept client-reported roster or results.
function coachObservationSummary(input,context,deps){
 const hold=()=>({status:"HOLD",authority:"none",summary:null,writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const day=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 try{
 if(!exact(input,["athletes","from","through"])||!Array.isArray(input.athletes)||!input.athletes.length||input.athletes.length>1000||new Set(input.athletes).size!==input.athletes.length||!input.athletes.every(id)||!day(input.from)||!day(input.through)||input.from>input.through||Date.parse(input.through)-Date.parse(input.from)>366*86400000||!exact(context,["roster","slots"])||context.roster.action!=="analytics"||!Array.isArray(context.slots)||context.slots.length>5000)return hold();
 const q=deps.rosterSelector({filters:[],search:"",selected:input.athletes,operation:{kind:"none",ids:[]},page:1,pageSize:1,selectedOnly:false},context.roster);
 if(q.status!=="REVIEW_REQUIRED")return hold();
 const selected=new Set(q.selected),seenSlots=new Set(),seenAttempts=new Set(),definitions=new Map(),byAthlete=new Map(q.selected.map(athlete=>[athlete,{athlete,assignedBlocks:0,notOpened:0,opened:0,plannedWork:0,recordedWork:0,skippedWork:0,unrecordedWork:0,classified:0,unclassified:0,estimated:0,methodChanged:0,series:[],unclassifiedObservations:[]}]));
 const series=new Map();let observationCount=0;
 for(const s of context.slots){
  if(!exact(s,["tenant","athlete","assignment","block","date","plannedWork","evidence"])||s.tenant!==context.roster.tenant||!selected.has(s.athlete)||!id(s.assignment)||!id(s.block)||!day(s.date)||s.date<input.from||s.date>input.through||!Number.isSafeInteger(s.plannedWork)||s.plannedWork<1||s.plannedWork>1999)return hold();
  const k=JSON.stringify([s.athlete,s.assignment,s.block]);if(seenSlots.has(k))return hold();seenSlots.add(k);
  const a=byAthlete.get(s.athlete);a.assignedBlocks++;a.plannedWork+=s.plannedWork;
  if(s.evidence===null){a.notOpened++;a.unrecordedWork+=s.plannedWork;continue;}
  const e=s.evidence,scope=e?.scope;
  if(!scope||scope.tenant!==s.tenant||scope.subject!==s.athlete||scope.assignment!==s.assignment||scope.block!==s.block||seenAttempts.has(scope.attempt)||e.manifest?.prescription?.date!==s.date)return hold();
  seenAttempts.add(scope.attempt);
  const r=deps.observationPreview(e);
  if(r.status!=="REVIEW_REQUIRED"||r.counts.planned!==s.plannedWork||(observationCount+=r.rows.length)>20000)return hold();
  a.opened++;a.recordedWork+=r.counts.recorded;a.skippedWork+=r.counts.skipped;a.unrecordedWork+=r.counts.unrecorded;a.classified+=r.counts.comparable;a.unclassified+=r.counts.unclassified;a.estimated+=r.counts.estimated;a.methodChanged+=r.counts.methodChanged;
  for(const v of r.rows){
   if(v.protocol){
    const key=JSON.stringify([v.protocol.tenant,v.protocol.id,v.protocol.version]),definition=JSON.stringify(v.protocol);
    if(definitions.has(key)&&definitions.get(key)!==definition)return hold();
    definitions.set(key,definition);
   }
   const point={date:s.date,assignment:s.assignment,block:s.block,step:v.step,head:v.head,value:v.value,corrected:v.corrected,source:v.source};
   if(v.comparisonKey===null){a.unclassifiedObservations.push({...point,metric:v.metric,unit:v.unit,actualMethod:v.actualMethod,quality:v.quality});continue;}
   const key=JSON.stringify([s.athlete,v.comparisonKey]);
   let b=series.get(key);
   if(!b){b={metric:v.metric,unit:v.unit,exercise:v.exercise,side:v.side,geometry:v.geometry,protocol:v.protocol,comparisonKey:v.comparisonKey,points:[]};series.set(key,b);a.series.push(b);}
   b.points.push(point);
  }
 }
 const athletes=[...byAthlete.values()];
 for(const a of athletes){
  if(a.plannedWork!==a.recordedWork+a.skippedWork+a.unrecordedWork||a.recordedWork!==a.classified+a.unclassified)return hold();
  const order=(x,y)=>x.date.localeCompare(y.date)||x.assignment.localeCompare(y.assignment)||x.block.localeCompare(y.block)||x.step.localeCompare(y.step);
  for(const b of a.series)b.points.sort(order);a.unclassifiedObservations.sort(order);
 }
 const totals={athletes:athletes.length,assignedBlocks:0,notOpened:0,opened:0,plannedWork:0,recordedWork:0,skippedWork:0,unrecordedWork:0,classified:0,unclassified:0,estimated:0,methodChanged:0};
 for(const a of athletes)for(const k of Object.keys(totals))if(k!=="athletes")totals[k]+=a[k];
 return {status:"REVIEW_REQUIRED",authority:"none",summary:{tenant:context.roster.tenant,from:input.from,through:input.through,totals,athletes,coverage:"supplied-authorized-slots-only"},writeAuthorized:false,deviceVerified:false,rankingAuthorized:false};
 }catch{return hold();}
}
function coachObservationTests(deps){
 const tenant="fixture-org",actor="fixture-coach",from="2027-01-01",date="2027-01-05",a=["fixture-a","fixture-b","fixture-hidden"];
 const f=()=>{
  const roster={tenant,actor,action:"analytics",asOf:date,rosterRevision:1,permissionRevision:1,athletes:a.map((id,i)=>({tenant,id,name:"Athlete "+i,active:true,memberships:[]})),grants:a.slice(0,2).map(athlete=>({tenant,actor,athlete,actions:["analytics"],from,through:null}))};
  const protocol={tenant,id:"fixture-gates",version:1,method:"electronic",metric:"sprint-time",unit:"ms",setup:"fixture-setup"};
  const slot=(i,manual=false,d=date)=>{
   const athlete=a[i],assignment="fixture-assignment-"+i+"-"+d,block="fixture-speed",scope={tenant,subject:athlete,program:"fixture-plan",assignment,block,revision:1,attempt:"fixture-attempt-"+i+"-"+d};
   const actual=manual?{...protocol,id:"fixture-hand",method:"manual"}:protocol,result={kind:"sprint",segmentMetres:20,elapsedMilliseconds:2100+i*100,measurementScope:"timed-zone-only",runInMetres:30,runOutMetres:10};
   return {tenant,athlete,assignment,block,date:d,plannedWork:1,evidence:{scope,plannedProtocol:{id:protocol.id,version:1,method:protocol.method,metric:protocol.metric,unit:protocol.unit},manifest:{scope,status:"REVIEW_REQUIRED",prescription:{date:d},geometry:{kind:"fly",measurementScope:"timed-zone-only"},steps:[{key:"step-1",kind:"work",dose:{kind:"sprint",sideBasis:"total"}}]},effective:[{step:"step-1",status:"recorded",originalEvent:"fixture-done",head:"fixture-done",originalResult:result,effectiveResult:{...result},correctionCount:0}],protocols:manual?[protocol,actual]:[protocol],observations:[{attempt:scope.attempt,step:"step-1",head:"fixture-done",method:actual.method,source:"coach-reported",protocol:{id:actual.id,version:1},quality:"measured"}]}};
  };
  return {input:{athletes:a.slice(0,2),from,through:"2027-01-10"},context:{roster,slots:[slot(0),slot(1,true),slot(0,false,"2027-01-06"),{tenant,athlete:a[1],assignment:"fixture-unopened",block:"fixture-lift",date,plannedWork:3,evidence:null}]}};
 };
 const run=x=>coachObservationSummary(x.input,x.context,deps);
 const cases=[
 ["separate athlete series and compatible longitudinal points",()=>{const r=run(f()).summary;return r.athletes[0].series[0].points.length===2&&r.athletes[1].series[0].points.length===1}],
 ["unopened assigned work visible without fabricated results",()=>{const r=run(f()).summary;return r.totals.plannedWork===6&&r.totals.recordedWork===3&&r.totals.notOpened===1&&r.totals.unrecordedWork===3}],
 ["manual and electronic remain separate",()=>{const r=run(f()).summary;return r.athletes[0].series[0].protocol.method==="electronic"&&r.athletes[1].series[0].protocol.method==="manual"&&r.totals.methodChanged===1}],
 ["unknown result remains visible outside series",()=>{const x=f();x.context.slots[0].evidence.observations=[];const r=run(x).summary;return r.totals.unclassified===1&&r.athletes[0].unclassifiedObservations.length===1}],
 ["unauthorized selected athlete held without disclosure",()=>{const x=f();x.input.athletes.push(a[2]);return run(x).status==="HOLD"&&!JSON.stringify(run(x)).includes(a[2])}],
 ["revoked analytics grant held",()=>{const x=f();x.context.roster.grants.pop();return run(x).status==="HOLD"}],
 ["assign grant does not authorize analytics",()=>{const x=f();x.context.roster.grants[0].actions=["assign"];return run(x).status==="HOLD"}],
 ["foreign slot fails closed",()=>{const x=f();x.context.slots[0].athlete=a[2];return run(x).status==="HOLD"}],
 ["duplicate slot held",()=>{const x=f();x.context.slots.push(x.context.slots[0]);return run(x).status==="HOLD"}],
 ["duplicate attempt held",()=>{const x=f();x.context.slots[2].evidence.scope.attempt=x.context.slots[0].evidence.scope.attempt;return run(x).status==="HOLD"}],
 ["mismatched planned count held",()=>{const x=f();x.context.slots[0].plannedWork=2;return run(x).status==="HOLD"}],
 ["conflicting protocol definition held",()=>{const x=f();x.context.slots[2].evidence.protocols[0]={...x.context.slots[2].evidence.protocols[0],setup:"fixture-other-setup"};return run(x).status==="HOLD"}],
 ["out-of-window slot held",()=>{const x=f();x.input.through=date;return run(x).status==="HOLD"}],
 ["zero assigned blocks distinguished",()=>{const x=f();x.context.slots=[];const r=run(x).summary;return r.totals.athletes===2&&r.totals.assignedBlocks===0&&r.athletes.every(a=>a.series.length===0)}],
 ["no device verification or rankings",()=>{const r=run(f());return !r.deviceVerified&&!r.rankingAuthorized&&!r.writeAuthorized}]
 ];
 return cases.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {coachObservationSummary,coachObservationTests};
