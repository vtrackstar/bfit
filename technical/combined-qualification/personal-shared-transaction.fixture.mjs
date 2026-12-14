// PRIVATE loopback integration only. Uses the existing ledger reducer and the
// existing app's strict transaction. No production identity or training grant.
import * as ledger from "./workout-ledger.fixture.mjs";
import "../shared/safety-ledger.js";
export const ROW="bfit-personal-integration-fixture-v1";
const grant=Object.freeze({tenant:"fixture-local-integration",subject:"fixture-local-person",actor:"fixture-local-person",scope:"fixture-self-log",active:true,epoch:1});
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields={assign:["session"],start:["sessionId"],log:["attempt"],correct:["attempt"],close:["sessionId","completion"],reschedule:["sessionId","date","order"],cancel:["sessionId"]};
const cap=120, byteCap=180000;
// Typed display units are part of the immutable template. The canonical
// attempt contract keeps mass in kg and length/time in m/s.
const metric=(key,unit,label,max,step="0.001")=>Object.freeze({key,unit,label,max,step});
const reps=metric("reps","repetitions","Repetitions",86400,"1"),hold=metric("hold","s","Hold (seconds)",86400),dist=metric("distance","m","Distance (meters)",1000000),elapsed=metric("elapsed","s","Elapsed (seconds)",86400),kg=metric("load","kg","Load (kg)",20000),lb=metric("load","lb","Load (lb)",44092);
const type=(kind,label,...metrics)=>Object.freeze({kind,label,metrics:Object.freeze(metrics)});
export const metricTypes=Object.freeze({
 reps:type("strength","Repetitions",reps),
 "loaded-kg":type("strength","Reps + weight (kg)",reps,kg),
 "loaded-lb":type("strength","Reps + weight (lb)",reps,lb),
 hold:type("isometric","Hold (seconds)",hold),
 distance:type("other","Distance (meters)",dist),
 "timed-distance":type("endurance","Timed distance",dist,elapsed),
 duration:type("endurance","Duration (seconds)",elapsed),
 "mobility-duration":type("mobility","Mobility duration",elapsed),
 "sprint-flat":type("sprint","Flat sprint",dist,elapsed),
 "sprint-hill":type("sprint","Hill sprint",dist,elapsed),
 "sprint-sled-kg":type("sprint","Sled sprint (kg)",dist,elapsed,kg),
 "sprint-sled-lb":type("sprint","Sled sprint (lb)",dist,elapsed,lb)
});
const label=x=>typeof x==="string"&&x===x.trim()&&x.length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const bases=["total","left","right"];
export function movements(d){return d?.movements??[{movement:d.movement,metric:d.metric,basis:"total"}];}
// Optional prescriptions are display-unit values, never observation records.
// An omitted target is different from an explicitly prescribed zero.
// Intensity is prescription metadata, not a measured effort or a weight.
// Reference load is a user-supplied fixed value in the exercise display unit.
export function intensityFields(type){
 const load=type.kind==="strength"&&type.metrics.find(m=>m.key==="load");
 return [metric("effortPct","%","Planned effort (%)",100,"1"),...(load?[
  metric("loadPct","%","Reference load percentage (%)",100,"1"),
  metric("referenceLoad",load.unit,"Reference load ("+load.unit+")",load.max,load.step)
 ]:[])];
}
export function validTargets(targets,type){
 if(!targets||typeof targets!=="object"||Array.isArray(targets)||!type)return false;
 const specs=[...type.metrics,...intensityFields(type)],keys=Object.keys(targets);
 const pct=Object.hasOwn(targets,"loadPct"),reference=Object.hasOwn(targets,"referenceLoad");
 if(pct!==reference||pct&&(Object.hasOwn(targets,"load")||!(targets.referenceLoad>0)))return false;
 return keys.length>0&&keys.length<=specs.length&&keys.every(k=>{
  const m=specs.find(v=>v.key===k),n=targets[k];
  return !!m&&Number.isFinite(n)&&n>=0&&n<=m.max&&(m.step==="1"?Number.isSafeInteger(n):Math.abs(n*1000-Math.round(n*1000))<1e-6);
 });
}
// Variable prescriptions have exactly one entry per planned tracking slot.
// null represents an unspecified slot; zero is a real prescribed value.
function validSetTargets(list,type,bouts){
 return Array.isArray(list)&&Number.isInteger(bouts)&&bouts>=1&&bouts<=20&&list.length===bouts&&list.some(v=>v!==null)&&list.every(v=>v===null||validTargets(v,type));
}
export function targetsForSet(m,bout){
 return m.setTargets?m.setTargets[bout-1]??{}:m.targets??{};
}
function validDefinition(d,s){
 if(!label(d?.name)||!Array.isArray(s?.lines)||s.lines.length<1||s.lines.length>20)return false;
 const legacy=exact(d,["name","movement","metric"]);
 if(!legacy&&(!exact(d,["name","movements"])||!Array.isArray(d.movements)))return false;
 const list=movements(d);
 return list.length===s.lines.length&&list.every((m,i)=>{
  const l=s.lines[i],t=metricTypes[m?.metric];
  return (exact(m,["movement","metric","basis"])||exact(m,["movement","metric","basis","targets"])&&validTargets(m.targets,t)||exact(m,["movement","metric","basis","setTargets"])&&validSetTargets(m.setTargets,t,l.bouts))&&label(m.movement)&&Object.hasOwn(metricTypes,m.metric)&&bases.includes(m.basis)&&
   (m.basis==="total"||["strength","isometric"].includes(t.kind))&&l.order===i+1&&l.kind===t.kind&&l.basis===m.basis&&Number.isInteger(l.bouts)&&l.bouts>=1&&l.bouts<=20;
 })&&s.lines.reduce((n,l)=>n+l.bouts,0)<=60&&new Set(s.lines.map(l=>l.protocol)).size===s.lines.length;
}
const canonicalUnit=m=>m.unit==="lb"?"kg":m.unit;
export const toCanonical=(m,value)=>m.unit==="lb"?value*0.45359237:value;
export const displayValue=(m,value)=>m.unit==="lb"?Number((value/0.45359237).toFixed(3)):value;
function compatible(state,c){
 if(c.type==="assign"){
  const family=state.receipts.filter(r=>r.command.type==="assign"&&r.command.session.plan===c.session.plan);
  const prior=family.filter(r=>r.command.session.revision===c.session.revision);
  if(c.definition&&!prior.length){
   if(family.some(r=>!r.command.definition))return false;
   const latest=Math.max(0,...family.map(r=>r.command.session.revision));
   if(c.session.revision!==latest+1)return false;
   // A new revision is a distinct prescription/protocol cohort. No historical
   // occurrence is changed; comparisons across revised protocols stay separate.
   const used=new Set(family.flatMap(r=>r.command.session.lines.map(l=>l.protocol)));
   if(c.session.lines.some(l=>used.has(l.protocol)))return false;
  }
  const shape=s=>s.lines.map(({id,...line})=>line);
  return prior.every(r=>equal(r.command.definition??null,c.definition??null)&&(!c.definition||equal(shape(r.command.session),shape(c.session))));
 }
 if(c.type==="reschedule"||c.type==="cancel"){
  return state.receipts.some(r=>r.command.type==="assign"&&r.command.session.id===c.sessionId&&r.command.definition);
 }
 if(c.type==="add-extra"){
  const source=state.receipts.find(r=>r.command.type==="assign"&&r.command.session.id===c.sessionId)?.command;
  return !!source?.definition&&c.reason==="substitution"&&c.line.bouts===1&&
   !state.receipts.some(r=>(r.command.type==="assign"&&r.command.session.lines.some(l=>l.protocol===c.line.protocol))||(r.command.type==="add-extra"&&r.command.line.protocol===c.line.protocol));
 }
 if(c.type==="log"||c.type==="correct"){
  const a=c.attempt,source=state.receipts.find(r=>r.command.type==="assign"&&r.command.session.id===a?.session)?.command;
  if(!source?.definition)return true;
  const index=source.session.lines.findIndex(l=>l.id===a.line);
  const extra=state.receipts.find(r=>r.command.type==="add-extra"&&r.command.sessionId===a.session&&r.command.line.id===a.line)?.command;
  const d=index>=0?movements(source.definition)[index]:extra?.definition;
  if(!d||a.basis!==d.basis||!Array.isArray(a.metrics))return false;
  if(a.status==="skipped")return a.metrics.length===0;
  const metrics=metricTypes[d.metric].metrics;
  return a.metrics.length===metrics.length&&metrics.every((m,i)=>{
   const v=a.metrics[i],n=displayValue(m,v?.value);
   return v?.key===m.key&&v.unit===canonicalUnit(m)&&Number.isFinite(v.value)&&v.value>=0&&n<=m.max&&v.value<=toCanonical(m,m.max)+1e-9&&
    (m.step==="1"?Number.isSafeInteger(n):Math.abs(n*1000-Math.round(n*1000))<1e-6)&&Math.abs(toCanonical(m,n)-v.value)<1e-9;
  });
 }
 return true;
}
// Calendar arithmetic is date-only UTC, not elapsed local time (DST safe).
export function dateOffset(start,days){
 if(typeof start!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isInteger(days)||days<0||days>83)return null;
 const d=new Date(start+"T00:00:00Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==start)return null;
 d.setUTCDate(d.getUTCDate()+days);
 const result=d.toISOString().slice(0,10);
 return /^\d{4}-\d{2}-\d{2}$/.test(result)?result:null;
}
function validBlock(b,s){
 const custom=b?.mode==="custom";
 const keys=["id","name","phase","start","weeks","week","day","slot"];
 if(!exact(b,custom?[...keys,"mode","phases","counts"]:keys))return false;
 if(custom&&(!Array.isArray(b.phases)||!Array.isArray(b.counts)||b.phases.length!==b.weeks||b.counts.length!==b.weeks||
 !b.phases.every(label)||!b.counts.every(n=>Number.isInteger(n)&&n>=0&&n<=8)||b.counts.reduce((a,n)=>a+n,0)<1||b.counts.reduce((a,n)=>a+n,0)>32||b.phase!==b.phases[b.week-1]))return false;
 return typeof b.id==="string"&&/^fixture-[a-f0-9-]{36}$/.test(b.id)&&label(b.name)&&label(b.phase)&&
 Number.isInteger(b.weeks)&&b.weeks>=1&&b.weeks<=(custom?12:4)&&Number.isInteger(b.week)&&b.week>=1&&b.week<=b.weeks&&
 Number.isInteger(b.day)&&b.day>=1&&b.day<=7&&Number.isInteger(b.slot)&&b.slot>=1&&b.slot<=8&&
 dateOffset(b.start,(b.week-1)*7+b.day-1)===s.date;
}
function validCommand(c){
 if(c?.type==="add-extra"){
  const d=c.definition,l=c.line,t=metricTypes[d?.metric];
  return exact(c,["id","epoch","expectedVersion","type","sessionId","line","reason","replacesLineId","replacesBout","definition"])&&
   exact(d,["movement","metric","basis"])&&label(d.movement)&&Object.hasOwn(metricTypes,d.metric)&&bases.includes(d.basis)&&
   (d.basis==="total"||["strength","isometric"].includes(t.kind))&&l?.kind===t.kind&&l.basis===d.basis&&l.bouts===1&&c.reason==="substitution";
 }
 return c&&Object.hasOwn(fields,c.type)&&(exact(c,["id","epoch","expectedVersion","type",...fields[c.type]])||c.type==="assign"&&validDefinition(c.definition,c.session)&&(
 exact(c,["id","epoch","expectedVersion","type","session","definition"])||
 exact(c,["id","epoch","expectedVersion","type","session","definition","block"])&&validBlock(c.block,c.session)));
}
function validBatch(commands){
 if(!Array.isArray(commands)||commands.length<1||commands.length>32||!commands.every(c=>validCommand(c)&&c.type==="assign"&&c.block))return false;
 const first=commands[0],b=first.block;
 if(new Set(commands.map(c=>c.id)).size!==commands.length||!commands.every((c,i)=>c.expectedVersion===first.expectedVersion+i&&["id","name","start","weeks","mode"].every(k=>c.block[k]===b[k])))return false;
 if(b.mode==="custom"){
  if(!commands.every(c=>equal(c.block.phases,b.phases)&&equal(c.block.counts,b.counts)))return false;
  if(commands.length!==b.counts.reduce((a,n)=>a+n,0))return false;
  let cursor=0;
  for(let w=1;w<=b.weeks;w++){
   const rows=commands.slice(cursor,cursor+b.counts[w-1]);
   if(!rows.every((c,i)=>c.block.week===w&&c.block.slot===i+1&&(i===0||c.block.day>=rows[i-1].block.day)))return false;
   cursor+=rows.length;
  }
  return cursor===commands.length;
 }
 if(!commands.every(c=>c.block.phase===b.phase))return false;
 const pattern=commands.filter(c=>c.block.week===1);
 if(pattern.length<1||pattern.length>8||commands.length!==pattern.length*b.weeks)return false;
 return pattern.every((c,i)=>c.block.slot===i+1&&(i===0||c.block.day>=pattern[i-1].block.day))&&commands.every((c,i)=>{
  const p=pattern[i%pattern.length];
  return c.block.week===Math.floor(i/pattern.length)+1&&c.block.slot===p.block.slot&&c.block.day===p.block.day&&c.session.plan===p.session.plan&&c.session.revision===p.session.revision&&equal(c.definition,p.definition)&&equal(c.session.lines.map(({id,...l})=>l),p.session.lines.map(({id,...l})=>l));
 });
}
// Optional daily self-reported sleep is an editable observation, not a
// training command or readiness score. Date means the day waking up.
const validSleepDate=d=>typeof d==="string"&&dateOffset(d,0)===d;
const validSleepMinutes=n=>Number.isInteger(n)&&n>=0&&n<=1440;
const sleepCap=366;
function validSleep(rows){
 return Array.isArray(rows)&&rows.length<=sleepCap&&rows.every((r,i)=>exact(r,["date","minutes"])&&validSleepDate(r.date)&&validSleepMinutes(r.minutes)&&(i===0||rows[i-1].date<r.date));
}
// Compare only the same immutable protocol, counting basis, set and metric.
// Aggregate repeated same-day observations into one daily mean; never treat
// missing or skipped observations as zero or claim causality.
export function sleepPerformance({sleep,sessions,attempts,start,end}){
 if(!validSleep(sleep)||!validSleepDate(start)||!validSleepDate(end)||start>end)return [];
 const days=new Map(sessions.filter(s=>s.lifecycle==="closed"&&s.completion!=="missed"&&s.date>=start&&s.date<=end).map(s=>[s.id,s.date]));
 const hours=new Map(sleep.map(r=>[r.date,r.minutes/60])),groups=new Map();
 for(const a of attempts){
  const date=days.get(a.session);
  if(a.status!=="completed"||!hours.has(date))continue;
  for(const m of a.metrics){
   if(!Number.isFinite(m.value))continue;
   const key=JSON.stringify([a.plan,a.revision,a.protocol,a.basis,a.bout,m.key,m.unit]);
   if(!groups.has(key))groups.set(key,{plan:a.plan,revision:a.revision,protocol:a.protocol,basis:a.basis,bout:a.bout,metric:m.key,unit:m.unit,days:new Map()});
   const g=groups.get(key),values=g.days.get(date)??[];values.push(m.value);g.days.set(date,values);
  }
 }
 return [...groups.values()].map(({days,...g})=>{
  const pairs=[...days].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,hours:hours.get(date),value:values.reduce((a,b)=>a+b,0)/values.length}));
  let correlation=null;
  if(pairs.length>=7){
   const n=pairs.length,mx=pairs.reduce((a,p)=>a+p.hours,0)/n,my=pairs.reduce((a,p)=>a+p.value,0)/n;
   let xx=0,yy=0,xy=0;
   for(const p of pairs){const x=p.hours-mx,y=p.value-my;xx+=x*x;yy+=y*y;xy+=x*y;}
   if(xx>0&&yy>0)correlation=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));
  }
  return {...g,pairs,correlation};
 });
}
// Conservative per-command serialized-character allowance for the bounded
// fixture ID and metric contract. Reserve every outstanding slot and one
// terminal command per active session; optional extra actions need headroom.
// This does not reserve actual disk quota or native/shared snapshot bytes.
const reserveChars=2048;
function capacityOf(state,chars){
 const active=state.sessions.filter(s=>s.lifecycle==="started");
 const seen=new Set(state.attempts.map(a=>JSON.stringify([a.session,a.line,a.bout])));
 let outstanding=0;
 for(const s of active){
  const lines=[...s.lines,...state.extraLines.filter(e=>e.sessionId===s.id).map(e=>e.line)];
  for(const l of lines)for(let b=1;b<=l.bouts;b++)if(!seen.has(JSON.stringify([s.id,l.id,b])))outstanding++;
 }
 const reserved=outstanding+active.length;
 return {remaining:cap-state.version,remainingChars:byteCap-chars,reserved,reservedChars:reserved*reserveChars,active:active.length,perCommandChars:reserveChars,
  fits:state.version+reserved<=cap&&chars+reserved*reserveChars<=byteCap};
}
function preservesReserve(before,after,group){
 if(after.fits)return true;
 // Old already-overcommitted records remain readable. Do not admit more
 // work. Permit only a terminal action that reduces both deficits or leaves
 // one unchanged; no invented result and no automatic history deletion.
 if(before.fits||group.length!==1||group[0].type!=="close")return false;
 const deficit=x=>[Math.max(0,x.reserved-x.remaining),Math.max(0,x.reservedChars-x.remainingChars)];
 const a=deficit(before),b=deficit(after);
 return b.every((n,i)=>n<=a[i])&&after.active<before.active;
}
function parseEnvelope(raw){
 const envelope=raw===null?{schema:1,commands:[]}:JSON.parse(raw);
 if(!(exact(envelope,["schema","commands"])||exact(envelope,["schema","commands","sleep"])&&validSleep(envelope.sleep))||envelope.schema!==1||!Array.isArray(envelope.commands)||envelope.commands.length>cap||raw!==null&&raw.length>byteCap)throw Error("Personal fixture needs review");
 return envelope;
}
function applyHistory(engine,blocks,commands,start){
 // A block is a complete contiguous group in the durable history. Refuse
 // incomplete groups, reused block identities and any invalid child command.
 for(let i=start;i<commands.length;){
  const c=commands[i];
  let group=[c];
  if(c?.block){
   const id=c.block.id;
   let end=i+1;while(end<commands.length&&commands[end]?.block?.id===id)end++;
   group=commands.slice(i,end);
   if(blocks.has(id)||!validBatch(group))throw Error("Invalid fixture block");
   blocks.add(id);
  }
  for(const command of group){
   if(!validCommand(command))throw Error("Invalid fixture command");
   const result=engine.apply(command);
   if(result.status!=="fixture-applied")throw Error("Invalid fixture history");
  }
  i+=group.length;
 }
}
function replay(raw){
 const envelope=parseEnvelope(raw),engine=ledger.createIsolatedReplay(grant,compatible);
 applyHistory(engine,new Set(),envelope.commands,0);
 return {envelope,state:engine.snapshot()};
}
// Private in-memory projection only. Every read parses and validates the
// current envelope. An exact validated command prefix may reuse its owned
// reducer/indexes; all new commands must pass full group/semantic validation.
// A failed or divergent extension discards the entire engine, never leaves
// a partially applied cache. Durable mutation/row validation stays cold.
export function createPersonalReplayReader(){
 guard();
 let engine=null,blocks=null,prefix=[],stats={rebuilds:0,reusedCommands:0,appliedCommands:0,failures:0};
 function clear(){engine=null;blocks=null;prefix=[];}
 return Object.freeze({
  read(raw){
   try{
    const envelope=parseEnvelope(raw),serialized=envelope.commands.map(c=>JSON.stringify(c));
    const extendsPrior=engine!==null&&serialized.length>=prefix.length&&prefix.every((c,i)=>c===serialized[i]);
    if(!extendsPrior){clear();engine=ledger.createIsolatedReplay(grant,compatible);blocks=new Set();stats.rebuilds++;}
    const start=prefix.length;
    applyHistory(engine,blocks,envelope.commands,start);
    const state=engine.snapshot();
    stats.reusedCommands+=start;stats.appliedCommands+=serialized.length-start;prefix=serialized;
    return {envelope,state};
   }catch(e){clear();stats.failures++;throw e;}
  },
  stats:()=>({...stats,retainedCommands:prefix.length}),
  clear
 });
}
// Called by the derived candidate's existing row validator. Never accepts an
// arbitrary state snapshot, duplicate command, or state supplied by the UI.
export function validatePersonalFixtureRow(key,raw){
 if(key!==ROW||typeof raw!=="string")throw Error("Unexpected Personal fixture row");
 replay(raw);return true;
}
function guard(){
 if(globalThis.location?.hostname!=="127.0.0.1"||globalThis.location.protocol!=="http:"||!globalThis.location.pathname.startsWith("/bfit/app/"))throw Error("Loopback only");
}
// Reuse native safety ledger in the same strict transaction as training.
// The derived loopback candidate extends only the known-source allowlist.
// No automatic return, no diagnosis, no training authorization.
const safetySource="personal-custom";
const safety=storage=>globalThis.BFitSafetyLedger.createStore(storage);
function readSafety(rows){
 const map=new Map(rows),keys=[...map.keys()];
 return safety({length:keys.length,key:i=>keys[i]??null,getItem:k=>map.get(k)??null}).inspect(safetySource);
}
const reportIdOK=id=>typeof id==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
const held=reason=>({status:"held",reason,trainingAuthorized:false});
export function createPersonalTransaction({inspect,mutate}){
 guard();
 if(typeof inspect!=="function"||typeof mutate!=="function")throw Error("Existing authority required");
 let previousRaw,previousReplay;
 const projectionReader=createPersonalReplayReader();
 function project(s){
  if(s?.status!=="ready"||s.snapshot?.quarantined!==false||s.snapshot.rows.some(([k])=>k.startsWith("bfit-personal-pages-fixture-v1:")))throw Error("Existing authority unavailable");
  const raw=s.snapshot.rows.find(([k])=>k===ROW)?.[1]??null;
  // Only exact unchanged history bytes can reuse the private projection.
  // Fresh authoritative inspection, revision and safety are always required.
  // All public outputs are cloned; mutation decisions still replay from
  // the transaction's own raw row, never from this memory cache.
  if(previousReplay===undefined||raw!==previousRaw){
   const {state,envelope}=projectionReader.read(raw);
   previousReplay={state,envelope,capacity:capacityOf(state,raw?.length??JSON.stringify(envelope).length),report:ledger.report(state,grant)};
   previousRaw=raw;
  }
  const {state,envelope,capacity,report}=previousReplay;
  return {revision:s.snapshot.revision,state,sleep:envelope.sleep??[],capacity,report,safety:readSafety(s.snapshot.rows)};
 }
 return Object.freeze({
  async read(){
   try{const q=project(await inspect());return {status:"ready",revision:q.revision,ledgerVersion:q.state.version,capacity:clone(q.capacity),sleep:clone(q.sleep),safety:clone(q.safety),report:clone(q.report),sessions:clone(q.state.sessions),extras:clone(q.state.receipts.filter(r=>r.command.type==="add-extra"&&r.command.definition).map(r=>r.command)),definitions:clone(q.state.receipts.filter(r=>r.command.type==="assign"&&r.command.definition).map(r=>({sessionId:r.command.session.id,definition:r.command.definition,originalDate:r.command.session.date,originalOrder:r.command.session.order,...(r.command.block?{block:r.command.block}:{})}))),trainingAuthorized:false};}
   catch{return held("authority unavailable");}
  },
  async saveSleep({date,minutes,expectedRevision}={}){
   try{
    if(!validSleepDate(date)||minutes!==null&&!validSleepMinutes(minutes)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return held("invalid sleep observation");
    const current=project(await inspect());
    if(current.revision!==expectedRevision)return held("shared revision changed");
    const previous=current.sleep.find(r=>r.date===date)?.minutes??null;
    if(previous===minutes)return {status:"saved",revision:current.revision,trainingAuthorized:false};
    const result=await mutate({expectedRevision,decide:storage=>{
     const previousRaw=storage.getItem(ROW),{envelope,state}=replay(previousRaw);
     const rows=(envelope.sleep??[]).filter(r=>r.date!==date);
     if(minutes!==null)rows.push({date,minutes});
     rows.sort((a,b)=>a.date.localeCompare(b.date));
     if(!validSleep(rows))return {ok:false,error:"Sleep record capacity"};
     const next={schema:1,commands:envelope.commands,...(rows.length?{sleep:rows}:{})};
     const raw=JSON.stringify(next);
     if(raw.length>byteCap)return {ok:false,error:"Fixture capacity"};
     const before=capacityOf(state,previousRaw?.length??JSON.stringify(envelope).length),after=capacityOf(state,raw.length);
     if(!after.fits&&raw.length>(previousRaw?.length??0))return {ok:false,error:"Active workout capacity reserved"};
     storage.setItem(ROW,raw);return {ok:true};
    }});
    if(!result.ok||result.quarantined)return held("sleep save held");
    const confirmed=project(await inspect());
    if((confirmed.sleep.find(r=>r.date===date)?.minutes??null)!==minutes||confirmed.revision<result.revision)return held("sleep readback needs review");
    return {status:"saved",revision:confirmed.revision,trainingAuthorized:false};
   }catch{return held("sleep save unconfirmed; review before retry");}
  },
  async reportConcern({id,answer}={}){
   if(!reportIdOK(id)||!["pain","unsure"].includes(answer))return held("invalid concern");
   const scope=answer==="unsure"?"broad":"local";
   const key="bfit-safety-v1:hold:"+id;
   try{
    const result=await mutate({allowStaleSafety:true,decide:storage=>{
     const existing=storage.getItem(key);
     const q=safety(storage).inspect(safetySource);
     if(!q.ok)return {ok:false,error:"Safety record needs review"};
     if(existing!==null){
      const h=JSON.parse(existing);
      return h.source===safetySource&&h.scope===scope&&q.active.some(x=>x.id===id)?{ok:true}:{ok:false,error:"Concern identity conflict"};
     }
     const outcome=globalThis.BFitSafetyLedger.createStore(storage,{makeId:()=>id}).report(safetySource,scope);
     return outcome.ok?{ok:true}:{ok:false,error:"Concern not confirmed"};
    }});
    if(!result.ok||result.quarantined)return held("Concern not confirmed; stay paused");
    const q=project(await inspect());
    if(!q.safety.ok||!q.safety.active.some(h=>h.id===id&&h.source===safetySource&&h.scope===scope))return held("Concern readback needs review");
    return {status:"saved",revision:q.revision,safety:clone(q.safety),trainingAuthorized:false};
   }catch{return held("Concern not confirmed; stay paused");}
  },
  async reviewReturn({id,expectedRevision,advice,safeNow}={}){
   if(!reportIdOK(id)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||advice!==true||safeNow!==true)return held("explicit return review required");
   try{
    const result=await mutate({expectedRevision,decide:storage=>{
     const q=safety(storage).resolve(safetySource,id,{advice,safeNow});
     return q.ok?{ok:true}:{ok:false,error:"Return not confirmed"};
    }});
    if(!result.ok||result.quarantined)return held("Return not confirmed");
    const q=project(await inspect());
    if(!q.safety.ok||q.safety.active.some(h=>h.id===id))return held("Return needs review");
    return {status:"saved",revision:q.revision,safety:clone(q.safety),trainingAuthorized:false};
   }catch{return held("Return not confirmed");}
  },
  async submit({command,commands,expectedRevision}={}){
   try{
    const batch=commands!==undefined;
    if(batch?command!==undefined||!validBatch(commands):!validCommand(command)||!!command.block)return held("invalid action");
    if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return held("invalid revision");
    const group=clone(batch?commands:[command]);
    const current=project(await inspect()),existing=group.map(c=>current.state.receipts.find(r=>r.id===c.id));
    if(existing.some(Boolean))return existing.every((r,i)=>r&&equal(r.command,group[i]))&&(!batch||current.state.receipts.filter(r=>r.command.block?.id===group[0].block.id).length===group.length)?{status:"replayed",revision:current.revision,ledgerVersion:existing.at(-1).version,trainingAuthorized:false}:held("command identity conflict");
    if(batch&&current.state.receipts.some(r=>r.command.block?.id===group[0].block.id))return held("block identity conflict");
    if(current.revision!==expectedRevision)return held("shared revision changed");
    if(!current.safety.ok||current.safety.blocked)return held("safety review required");
    const result=await mutate({expectedRevision,decide:storage=>{
     const q=safety(storage).inspect(safetySource);
     if(!q.ok||q.blocked)return {ok:false,error:"Safety review required"};
     const raw=storage.getItem(ROW),{envelope,state}=replay(raw);
     if(envelope.commands.length+group.length>cap)return {ok:false,error:"Fixture capacity"};
     if(batch&&state.receipts.some(r=>r.command.block?.id===group[0].block.id))return {ok:false,error:"Block identity conflict"};
     let candidate=state,receiptVersion;
     for(const c of group){
      if(!compatible(candidate,c))return {ok:false,error:"Template or measurement needs review"};
      const next=ledger.execute(candidate,grant,c);
      if(next.status!=="fixture-applied")return {ok:false,error:"Ledger action held"};
      candidate=next.state;receiptVersion=next.receiptVersion;
     }
     const serialized=JSON.stringify({schema:1,commands:[...envelope.commands,...group],...(envelope.sleep?{sleep:envelope.sleep}:{})});
     if(serialized.length>byteCap)return {ok:false,error:"Fixture capacity"};
     const before=capacityOf(state,raw?.length??JSON.stringify(envelope).length),after=capacityOf(candidate,serialized.length);
     if(!preservesReserve(before,after,group))return {ok:false,error:"Active workout capacity reserved"};
     // Same existing transaction and snapshot as native/nutrition. No second
     // writer, new DB, migration, or writes to any existing record.
     storage.setItem(ROW,serialized);
     return {ok:true,ledgerVersion:receiptVersion};
    }});
    if(!result.ok||result.quarantined)return held(result.error==="Active workout capacity reserved"||result.error==="Fixture capacity"?"workout capacity reserved":"shared transaction held");
    const confirmed=project(await inspect()),receipts=group.map(c=>confirmed.state.receipts.find(r=>r.id===c.id));
    if(!receipts.every((r,i)=>r&&equal(r.command,group[i]))||receipts.at(-1).version!==result.ledgerVersion||confirmed.revision<result.revision)return held("readback needs review");
    return {status:"saved",revision:confirmed.revision,ledgerVersion:receipts.at(-1).version,trainingAuthorized:false};
   }catch{return held("unconfirmed action; review before retry");}
  }
 });
}
