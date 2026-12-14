// Research-only append-only workout event replay. No real timer, persistence, auth,
// database transaction, actual history write or sync receipt. Accepted manifest/log must
// be independently retrieved and atomically compared in the eventual service.
export function normalizeMeasuredResult(step,r){
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const num=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max&&Math.abs(x*1000-Math.round(x*1000))<1e-7;
  if(step.kind==="rest")return exact(r,["seconds"])&&int(r.seconds,0,86400)?{seconds:r.seconds}:null;
  // Sprint results record the measured target segment only. Never infer actual distance
  // from the planned run-in, timed zone or run-out, or infer split time from elapsed work.
  if(step.dose.kind==="sprint"){
   if(!exact(r,["kind","segmentMetres","elapsedMilliseconds","measurementScope","runInMetres","runOutMetres"])||r.kind!=="sprint"||r.measurementScope!==step.dose.measurementScope||!num(r.segmentMetres,100000)||!(r.elapsedMilliseconds===null||int(r.elapsedMilliseconds,1,86400000))||!(r.runInMetres===null||num(r.runInMetres,100000))||!(r.runOutMetres===null||num(r.runOutMetres,100000))||r.segmentMetres===0&&r.elapsedMilliseconds!==null||r.measurementScope==="prescribed-segment"&&(r.runInMetres!==null||r.runOutMetres!==null))return null;
   return {kind:r.kind,segmentMetres:r.segmentMetres,elapsedMilliseconds:r.elapsedMilliseconds,measurementScope:r.measurementScope,runInMetres:r.runInMetres,runOutMetres:r.runOutMetres};
  }
  if(!exact(r,["kind","amount","sideBasis","load"])||r.kind!==step.dose.kind||r.sideBasis!==step.dose.sideBasis||!num(r.amount,r.kind==="distance"?100000:86400)||r.kind!=="distance"&&!Number.isSafeInteger(r.amount))return null;
  let load=null;
  if(r.load!==null){
   const l=r.load;
   if(!["reps","hold"].includes(r.kind)||!exact(l,["value","unit","basis"])||!num(l.value,20000)||!["kg","lb"].includes(l.unit)||!["combined","per-implement","external-load","total-system-load"].includes(l.basis))return null;
   load={value:l.value,unit:l.unit,basis:l.basis};
  }
  // Amount is explicitly recorded in the given counting basis. Do not double per-side
  // values, infer work from timer expiry, or equate recorded load with planned target.
  return {kind:r.kind,amount:r.amount,sideBasis:r.sideBasis,load};
 }

function workoutLedgerPreview(input,approval,deps){
 const hold=reason=>({status:"HOLD",reason,authority:"none",draft:null,writeAuthorized:false,assignmentAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x);
 const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
 const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 try{
 if(!exact(input,["manifestInput","acceptedManifest","accepted","baseCount","incoming"])||!Array.isArray(input.accepted)||!Array.isArray(input.incoming)||input.accepted.length>3998||input.incoming.length>3998||!int(input.baseCount,0,input.accepted.length))return hold("bounded accepted log and batch required");
 const m=deps.visitManifest(input.manifestInput,deps);
 if(m.status!=="REVIEW_REQUIRED"||!eq(input.acceptedManifest,m))return hold("pinned manifest changed or missing");
 const steps=m.steps,events=[],ids=new Map(),actuals=[];let index=0,started=false;
 function normalize(e){
  if(!exact(e,["id","step","action","result"])||!id(e.id)||typeof e.step!=="string"||e.step.length>1200||!["start","complete","skip"].includes(e.action))throw Error("invalid event");
  const step=steps.find(s=>s.key===e.step);
  if(!step)throw Error("foreign step");
  if(e.action!=="complete"&&e.result!==null)throw Error("unexpected result");
  const r=e.action==="complete"?normalizeMeasuredResult(step,e.result):null;
  if(e.action==="complete"&&!r)throw Error("invalid measured result");
  return {id:e.id,step:e.step,action:e.action,result:r};
 }
 function append(e){
  if(ids.has(e.id)||index>=steps.length||e.step!==steps[index].key)throw Error("duplicate event or out of order step");
  if(e.action==="start"){
   if(started)throw Error("already started");started=true;
  }else{
   if(e.action==="complete"&&!started)throw Error("completion requires start");
   actuals.push({step:e.step,status:e.action==="complete"?"recorded":"skipped",result:e.result,event:e.id});
   index++;started=false;
  }
  ids.set(e.id,e);events.push(e);
 }
 for(const raw of input.accepted)append(normalize(raw));
 const batchIds=new Set(),retries=[],fresh=[];
 let lastRetry=-1,seenFresh=false;
 const acceptedOrder=new Map(events.map((e,i)=>[e.id,i]));
 for(const raw of input.incoming){
  const e=normalize(raw);
  if(batchIds.has(e.id))return hold("duplicate batch event");batchIds.add(e.id);
  if(ids.has(e.id)){
   if(seenFresh||!eq(ids.get(e.id),e)||acceptedOrder.get(e.id)<=lastRetry)return hold("event identity collision or replay order");
   lastRetry=acceptedOrder.get(e.id);retries.push(e.id);
  }else{seenFresh=true;fresh.push(e);}
 }
 // A stale client may retry already accepted identical events; new events require
 // the exact current log length. No automatic interleaving between writers.
 if(fresh.length&&input.baseCount!==input.accepted.length)return hold("stale writer; reload accepted log");
 for(const e of fresh)append(e);
 if(events.length>3998)return hold("log limit");
 const cursor={index,step:index<steps.length?steps[index].key:null,state:index===steps.length?"finished":started?"started":"ready"};
 const challenge=JSON.stringify(["bfit-workout-ledger-v1",m,input.accepted,input.baseCount,input.incoming]);
 const common={status:"REVIEW_REQUIRED",authority:"none",challenge,cursor,counts:{accepted:input.accepted.length,retries:retries.length,proposed:fresh.length,terminalSteps:actuals.length},draft:null,writeAuthorized:false,assignmentAuthorized:false,actualHistoryChanged:false};
 if(approval===null)return common;
 if(!exact(approval,["challenge","confirm"])||approval.challenge!==challenge||approval.confirm!==true)return hold("stale or missing review");
 return {...common,status:"REVIEWED_DRAFT_ONLY",draft:{scope:m.scope,events,actuals,cursor},idempotent:fresh.length===0};
 }catch{return hold("invalid event replay or result");}
}
function workoutLedgerTests(deps){
 const option=(id,kind="reps",amount=5)=>({id,exercise:"fixture-exercise",label:"Exercise",kind,amount,sideBasis:"total",load:null,notes:""});
 const manifestInput=()=>({assignment:"fixture-assignment",revision:1,attempt:"fixture-attempt",routine:null,restPolicy:"outer-inner-boundaries",projectionInput:{tenant:"fixture-org",subject:"fixture-athlete",program:"fixture-plan",block:"fixture-block",editableFrom:"2027-01-01",benchmarks:[],acceptedBenchmarks:[],prescription:{date:"2027-01-04",session:"fixture-am",order:1,role:"main",kind:"coach-block",dose:{mode:"sequence",rounds:1,traversal:"round-major",stationRestSeconds:null,roundRestSeconds:null,stations:[{id:"fixture-a",options:[option("fixture-oa")]},{id:"fixture-b",options:[option("fixture-ob","hold",15)]}]}},selections:[{station:"fixture-a",option:"fixture-oa",benchmark:null},{station:"fixture-b",option:"fixture-ob",benchmark:null}]}});
 const f=()=>{const mi=manifestInput(),m=deps.visitManifest(mi,deps);return {manifestInput:mi,acceptedManifest:m,accepted:[],baseCount:0,incoming:[]};};
 const e=(x,id,index,action,result=null)=>({id:"fixture-event-"+id,step:x.acceptedManifest.steps[index].key,action,result});
 const reps={kind:"reps",amount:4,sideBasis:"total",load:{value:25,unit:"kg",basis:"combined"}};
 const start=x=>e(x,1,0,"start"),finish=x=>e(x,2,0,"complete",reps);
 const run=(x,a=null)=>workoutLedgerPreview(x,a,deps);
 const confirm=x=>run(x,{challenge:run(x).challenge,confirm:true});
 const tests=[
 ["start persisted candidate reconstructs interrupted cursor",()=>{const x=f();x.incoming=[start(x)];const r=confirm(x);return r.draft.cursor.state==="started"&&r.draft.actuals.length===0}],
 ["resume accepted start then record actual",()=>{const x=f();x.accepted=[start(x)];x.baseCount=1;x.incoming=[finish(x)];const r=confirm(x);return r.draft.actuals[0].result.amount===4&&r.draft.cursor.index===1}],
 ["actual differs from plan without rewriting it",()=>{const x=f();x.incoming=[start(x),finish(x)];const r=confirm(x);return r.draft.actuals[0].result.amount===4&&x.acceptedManifest.steps[0].dose.amount===5}],
 ["identical accepted retry no duplicate",()=>{const x=f();x.accepted=[start(x),finish(x)];x.incoming=x.accepted;const r=confirm(x);return r.idempotent&&r.draft.events.length===2&&r.draft.actuals.length===1}],
 ["stale writer adding new event held",()=>{const x=f();x.accepted=[start(x)];x.incoming=[finish(x)];return run(x).status==="HOLD"}],
 ["accepted retry plus fresh at current base",()=>{const x=f();x.accepted=[start(x)];x.baseCount=1;x.incoming=[start(x),finish(x)];const r=confirm(x);return r.counts.retries===1&&r.counts.proposed===1&&r.draft.events.length===2}],
 ["duplicate event ID changed result rejected",()=>{const x=f();x.accepted=[start(x),finish(x)];x.incoming=[{...finish(x),result:{...reps,amount:6}}];return run(x).status==="HOLD"}],
 ["completion without start held",()=>{const x=f();x.incoming=[finish(x)];return run(x).status==="HOLD"}],
 ["out of order work held",()=>{const x=f();x.incoming=[e(x,1,2,"start")];return run(x).status==="HOLD"}],
 ["unknown rest actual explicitly recorded",()=>{const x=f();x.incoming=[start(x),finish(x),e(x,3,1,"start"),e(x,4,1,"complete",{seconds:37})];const r=confirm(x);return r.draft.actuals[1].result.seconds===37&&x.acceptedManifest.steps[1].seconds===null}],
 ["skip distinct from completed",()=>{const x=f();x.incoming=[e(x,1,0,"skip")];return confirm(x).draft.actuals[0].status==="skipped"&&confirm(x).draft.actuals[0].result===null}],
 ["wrong dose kind held",()=>{const x=f();x.incoming=[start(x),{...finish(x),result:{...reps,kind:"hold"}}];return run(x).status==="HOLD"}],
 ["wrong side basis held",()=>{const x=f();x.incoming=[start(x),{...finish(x),result:{...reps,sideBasis:"per-leg"}}];return run(x).status==="HOLD"}],
 ["foreign attempt held",()=>{const x=f();x.manifestInput.attempt="fixture-other";return run(x).status==="HOLD"}],
 ["revised prescription cannot overwrite pinned attempt",()=>{const x=f();x.manifestInput.projectionInput.prescription.dose.stations[0].options[0].amount=6;return run(x).status==="HOLD"}],
 ["all steps terminal yields finished",()=>{const x=f();x.incoming=[start(x),finish(x),e(x,3,1,"skip"),e(x,4,2,"start"),e(x,5,2,"complete",{kind:"hold",amount:12,sideBasis:"total",load:null})];return confirm(x).draft.cursor.state==="finished"}],
 ["stale approval rejected after log change",()=>{const x=f(),r=run(x);x.incoming=[start(x)];return run(x,{challenge:r.challenge,confirm:true}).status==="HOLD"}],
 ["accepted log duplicate held",()=>{const x=f();x.accepted=[start(x),start(x)];x.baseCount=2;return run(x).status==="HOLD"}],
 ["duplicate batch held",()=>{const x=f();x.incoming=[start(x),start(x)];return run(x).status==="HOLD"}],
 ["no actual write or authority",()=>{const x=f();x.incoming=[start(x),finish(x)];const r=confirm(x);return !r.actualHistoryChanged&&!r.writeAuthorized&&!r.assignmentAuthorized}],
 ["input unchanged",()=>{const x=f();x.incoming=[start(x),finish(x)];const s=JSON.stringify(x);confirm(x);return JSON.stringify(x)===s}]
 ];return tests.map(([name,fn])=>{try{return{name,pass:!!fn()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {workoutLedgerPreview,workoutLedgerTests};
