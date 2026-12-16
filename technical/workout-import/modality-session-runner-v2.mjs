// Versioned modality-aware runner candidate. Review/test only: no IDs, storage, assignment or UI authority.
const clone = value => JSON.parse(JSON.stringify(value));
const obj = value => !!value && typeof value === "object" && !Array.isArray(value);
const finite = (v, min = 0) => typeof v === "number" && Number.isFinite(v) && v >= min;
const integer = (v, min = 1, max = 10000) => Number.isSafeInteger(v) && v >= min && v <= max;
const timestamp = v => typeof v === "string" && Number.isFinite(Date.parse(v));
const range = v => Number.isSafeInteger(v) && v > 0 ? {min:v,max:v} :
  Array.isArray(v) && v.length===2 && integer(v[0]) && integer(v[1]) && v[0]<=v[1] ? {min:v[0],max:v[1]} : null;
const hold = (reason, details=[]) => ({status:"HOLD",reason,details,plan:null,runnerAuthorized:false,persistenceAuthorized:false});

function normalizeTarget(metric,p) {
  const sets=range(p.sets ?? p.bouts);
  if(!sets) throw new Error("Sets/bouts must be a positive integer or inclusive integer range.");
  const target={sets,metric};
  if(metric==="distance") {
    if(!obj(p.distance)||!finite(p.distance.value,0.001)||!["m","km","yd","mi"].includes(p.distance.unit))
      throw new Error("Distance work needs a positive distance and explicit m, km, yd or mi unit.");
    target.distance={value:p.distance.value,unit:p.distance.unit};
  } else if(metric==="timed"||metric==="hold") {
    const field=metric==="hold"?"hold":"duration";
    if(!obj(p[field])||!finite(p[field].value,0.001)||p[field].unit!=="sec")
      throw new Error(field+" work needs a positive duration in seconds.");
    target.durationSec=p[field].value;
  } else if(metric==="sprint") {
    if(!obj(p.distance)||!finite(p.distance.value,0.001)||!["m","yd"].includes(p.distance.unit))
      throw new Error("Sprint work needs a positive distance in m or yd.");
    if(!obj(p.time)||!finite(p.time.value,0.001)||p.time.unit!=="sec")
      throw new Error("Sprint work needs a target time in seconds.");
    target.distance={value:p.distance.value,unit:p.distance.unit};
    target.timeSec=p.time.value;
    target.protocol=typeof p.protocol==="string"&&p.protocol.length<=120?p.protocol:null;
  } else {
    throw new Error("Unsupported modality: "+String(metric));
  }
  return target;
}

export function prepareModalitySession(session) {
  try {
    if(!obj(session)||session.dayType!=="training"||!Array.isArray(session.movements)||!session.movements.length||session.movements.length>100)
      return hold("A training session with 1–100 movements is required.");
    const movements=session.movements.map((m,index)=>{
      if(!obj(m)||typeof m.name!=="string"||!m.name.trim()||m.name.length>160||!obj(m.prescription))
        throw new Error("Movement "+(index+1)+" needs a name and typed prescription.");
      const metric=m.executionMetric??m.metric;
      if(!["distance","timed","hold","sprint"].includes(metric))
        throw new Error("Movement "+(index+1)+" has no supported reviewed modality.");
      return {name:m.name.trim(),sourceRow:Number.isSafeInteger(m.sourceRow)?m.sourceRow:null,order:index,
        target:normalizeTarget(metric,m.prescription),source:clone(m)};
    });
    return {status:"READY_FOR_RUNNER_REVIEW",plan:{version:"bfit-modality-session-v2",
      sourceSessionLabel:session.sourceSessionLabel??null,sourceContext:clone(session.sourceContext??{}),movements},
      runnerAuthorized:false,persistenceAuthorized:false};
  } catch(error) { return hold("Session cannot be represented losslessly.",[{message:String(error)}]); }
}

export function startModalityRun(plan,{startedAt}={}) {
  if(!obj(plan)||plan.version!=="bfit-modality-session-v2"||!Array.isArray(plan.movements)||!plan.movements.length||!timestamp(startedAt))
    throw new Error("A reviewed modality plan and valid start timestamp are required.");
  return {version:"bfit-modality-run-v2",status:"active",startedAt,completedAt:null,
    movementIndex:0,setIndex:0,entries:[],skipped:[]};
}
function current(state,plan) {
  if(!obj(state)||state.version!=="bfit-modality-run-v2"||state.status!=="active") throw new Error("Run is not active.");
  const m=plan?.movements?.[state.movementIndex];
  if(!m||state.setIndex>=m.target.sets.max) throw new Error("No active set.");
  return m;
}
function advance(next,plan,at) {
  const m=plan.movements[next.movementIndex];
  if(++next.setIndex<m.target.sets.max) return;
  next.movementIndex++;next.setIndex=0;
  if(next.movementIndex===plan.movements.length){next.status="completed";next.completedAt=at;}
}
export function recordModalitySet(state,plan,actual,{recordedAt}={}) {
  const m=current(state,plan),t=m.target;
  if(!obj(actual)||!timestamp(recordedAt)) throw new Error("Typed actuals and valid timestamp are required.");
  const entry={movementIndex:state.movementIndex,setIndex:state.setIndex,metric:t.metric,movementName:m.name,recordedAt};
  if(t.metric==="distance") {
    if(!finite(actual.distance,0.001)||actual.distanceUnit!==t.distance.unit) throw new Error("Actual distance must use the prescribed unit.");
    entry.distance=actual.distance;entry.distanceUnit=actual.distanceUnit;
    entry.outsideTarget=actual.distance!==t.distance.value;
  } else if(t.metric==="timed"||t.metric==="hold") {
    if(!finite(actual.durationSec,0.001)) throw new Error("Actual duration in seconds is required.");
    entry.durationSec=actual.durationSec;entry.outsideTarget=actual.durationSec<t.durationSec;
  } else if(t.metric==="sprint") {
    if(!finite(actual.distance,0.001)||actual.distanceUnit!==t.distance.unit||!finite(actual.timeSec,0.001))
      throw new Error("Sprint actuals need distance in the prescribed unit and time in seconds.");
    entry.distance=actual.distance;entry.distanceUnit=actual.distanceUnit;entry.timeSec=actual.timeSec;
    entry.distanceMatchesTarget=actual.distance===t.distance.value;
    entry.outsideTimeTarget=actual.timeSec>t.timeSec;
    entry.protocol=t.protocol;
  }
  const next=clone(state);next.entries.push(entry);advance(next,plan,recordedAt);return next;
}
export function skipModalitySet(state,plan,reason,{recordedAt}={}) {
  const m=current(state,plan);
  if(typeof reason!=="string"||!reason.trim()||reason.length>240||!timestamp(recordedAt)) throw new Error("Explicit skip reason and timestamp required.");
  const next=clone(state);next.skipped.push({movementIndex:state.movementIndex,setIndex:state.setIndex,
    metric:m.target.metric,reason:reason.trim(),recordedAt});advance(next,plan,recordedAt);return next;
}
export function validateModalityHistory(state,plan) {
  if(!obj(state)||state.version!=="bfit-modality-run-v2"||!obj(plan)||plan.version!=="bfit-modality-session-v2"||
    !Array.isArray(state.entries)||!Array.isArray(state.skipped)) throw new Error("Invalid modality history.");
  const seen=new Set();
  for(const e of [...state.entries,...state.skipped]) {
    if(!Number.isSafeInteger(e.movementIndex)||!Number.isSafeInteger(e.setIndex)) throw new Error("Invalid movement/set reference.");
    const key=e.movementIndex+":"+e.setIndex;if(seen.has(key))throw new Error("Duplicate movement/set observation.");seen.add(key);
    const m=plan.movements[e.movementIndex];if(!m||m.target.metric!==e.metric)throw new Error("History modality does not match plan.");
    if(!timestamp(e.recordedAt))throw new Error("Invalid observation timestamp.");
    if("reason" in e) {if(typeof e.reason!=="string"||!e.reason.trim())throw new Error("Invalid skip reason.");continue;}
    if(e.movementName!==m.name)throw new Error("Movement identity mismatch.");
    if(e.metric==="distance"&&(!finite(e.distance,0.001)||e.distanceUnit!==m.target.distance.unit))throw new Error("Invalid distance history.");
    if((e.metric==="timed"||e.metric==="hold")&&!finite(e.durationSec,0.001))throw new Error("Invalid duration history.");
    if(e.metric==="sprint"&&(!finite(e.distance,0.001)||e.distanceUnit!==m.target.distance.unit||!finite(e.timeSec,0.001)))throw new Error("Invalid sprint history.");
  }
  return state;
}

export function runModalityRunnerTests() {
  const out=[],test=(name,fn)=>{try{if(!fn())throw Error("assertion failed");out.push({name,pass:true});}catch(e){out.push({name,pass:false,error:String(e)});}};
  const at="2026-12-15T20:00:00.000Z", later="2026-12-15T20:01:00.000Z";
  const s={dayType:"training",sourceSessionLabel:"PM",movements:[
    {name:"20m acceleration",sourceRow:2,metric:"sprint",prescription:{sets:2,distance:{value:20,unit:"m"},time:{value:3.2,unit:"sec"},protocol:"3-point start"}},
    {name:"Tempo run",sourceRow:3,metric:"distance",prescription:{sets:1,distance:{value:0.4,unit:"km"}}},
    {name:"Wall sit",sourceRow:4,metric:"hold",prescription:{sets:2,hold:{value:30,unit:"sec"}}},
    {name:"Bike intervals",sourceRow:5,metric:"timed",prescription:{sets:1,duration:{value:90,unit:"sec"}}}
  ]};
  const prepared=prepareModalitySession(s),plan=prepared.plan;
  test("prepares sprint, distance, hold and timed modalities without rep conversion",()=>prepared.status==="READY_FOR_RUNNER_REVIEW"&&plan.movements.map(m=>m.target.metric).join(",")==="sprint,distance,hold,timed");
  test("preserves session label and sprint protocol",()=>plan.sourceSessionLabel==="PM"&&plan.movements[0].target.protocol==="3-point start");
  test("holds sprint without explicit time or distance unit",()=>prepareModalitySession({...s,movements:[{...s.movements[0],prescription:{sets:1,distance:{value:20,unit:"m"}}}]}).status==="HOLD");
  test("records typed sprint actuals",()=>{let r=startModalityRun(plan,{startedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});return r.entries[0].metric==="sprint"&&r.entries[0].timeSec===3.1&&r.movementIndex===0&&r.setIndex===1;});
  test("rejects sprint distance unit mismatch",()=>{try{recordModalitySet(startModalityRun(plan,{startedAt:at}),plan,{distance:20,distanceUnit:"yd",timeSec:3.1},{recordedAt:at});return false;}catch{return true;}});
  test("records distance in its declared unit",()=>{const r=recordModalitySet(startModalityRun(plan,{startedAt:at}),plan,{distance:0.4,distanceUnit:"km"},{recordedAt:at});return r.entries[0].distanceUnit==="km"&&r.entries[0].distance===0.4;});
  test("records hold and timed durations as seconds",()=>{let r=startModalityRun(plan,{startedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.2},{recordedAt:at});r=recordModalitySet(r,plan,{distance:0.4,distanceUnit:"km"},{recordedAt:at});r=recordModalitySet(r,plan,{durationSec:30},{recordedAt:at});r=recordModalitySet(r,plan,{durationSec:90},{recordedAt:at});return r.entries[3].durationSec===30&&r.entries[4].durationSec===90;});
  test("does not treat distance, duration or sprint results as repetitions",()=>{const r=recordModalitySet(startModalityRun(plan,{startedAt:at}),plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});return !("reps" in r.entries[0]);});
  test("rejects writes after completion",()=>{let r=startModalityRun(plan,{startedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});r=recordModalitySet(r,plan,{distance:0.4,distanceUnit:"km"},{recordedAt:at});r=skipModalitySet(r,plan,"not available",{recordedAt:later});r=recordModalitySet(r,plan,{durationSec:30},{recordedAt:later});r=recordModalitySet(r,plan,{durationSec:90},{recordedAt:later});return r.status==="completed"&&r.completedAt===later;});
  test("validates typed history and rejects duplicate observations",()=>{let r=startModalityRun(plan,{startedAt:at});r=recordModalitySet(r,plan,{distance:20,distanceUnit:"m",timeSec:3.1},{recordedAt:at});validateModalityHistory(r,plan);const bad=clone(r);bad.entries.push(clone(bad.entries[0]));try{validateModalityHistory(bad,plan);return false;}catch{return true;}});
  test("keeps unsupported jump/throw metrics held",()=>prepareModalitySession({...s,movements:[{name:"Standing long jump",metric:"jump",prescription:{sets:3,contacts:5}}]}).status==="HOLD");
  return out;
}

if(typeof process!=="undefined"&&process.argv?.[1]&&new URL(import.meta.url).pathname.endsWith("/"+process.argv[1].split("/").pop())){
 const results=runModalityRunnerTests();console.log(JSON.stringify(results,null,2));if(results.some(x=>!x.pass))process.exitCode=1;
}
