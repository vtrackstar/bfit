// PRIVATE loopback integration only. Uses the existing ledger reducer and the
// existing app's strict transaction. No production identity or training grant.
import * as ledger from "./workout-ledger.fixture.mjs";
import "../shared/safety-ledger.js";
export const ROW="bfit-personal-integration-fixture-v1";
const grant=Object.freeze({tenant:"fixture-local-integration",subject:"fixture-local-person",actor:"fixture-local-person",scope:"fixture-self-log",active:true,epoch:1});
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const clone=x=>structuredClone(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields={assign:["session"],start:["sessionId"],log:["attempt"],correct:["attempt"],close:["sessionId","completion"]};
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
 if(c.type==="log"||c.type==="correct"){
  const a=c.attempt,source=state.receipts.find(r=>r.command.type==="assign"&&r.command.session.id===a?.session)?.command;
  if(!source?.definition)return true;
  const index=source.session.lines.findIndex(l=>l.id===a.line),d=movements(source.definition)[index];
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
function validCommand(c){
 return c&&Object.hasOwn(fields,c.type)&&(exact(c,["id","epoch","expectedVersion","type",...fields[c.type]])||c.type==="assign"&&exact(c,["id","epoch","expectedVersion","type","session","definition"])&&validDefinition(c.definition,c.session));
}
function replay(raw){
 const envelope=raw===null?{schema:1,commands:[]}:JSON.parse(raw);
 if(!exact(envelope,["schema","commands"])||envelope.schema!==1||!Array.isArray(envelope.commands)||envelope.commands.length>cap||raw!==null&&raw.length>byteCap)throw Error("Personal fixture needs review");
 let state=ledger.init(grant);
 for(const c of envelope.commands){
  if(!validCommand(c)||!compatible(state,c))throw Error("Invalid fixture command");
  const result=ledger.execute(state,grant,c);
  if(result.status!=="fixture-applied")throw Error("Invalid fixture history");
  state=result.state;
 }
 return {envelope,state};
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
 function project(s){
  if(s?.status!=="ready"||s.snapshot?.quarantined!==false)throw Error("Existing authority unavailable");
  const raw=s.snapshot.rows.find(([k])=>k===ROW)?.[1]??null;
  const {state}=replay(raw);
  return {revision:s.snapshot.revision,state,report:ledger.report(state,grant),safety:readSafety(s.snapshot.rows)};
 }
 return Object.freeze({
  async read(){
   try{const q=project(await inspect());return {status:"ready",revision:q.revision,ledgerVersion:q.state.version,safety:clone(q.safety),report:clone(q.report),sessions:clone(q.state.sessions),definitions:clone(q.state.receipts.filter(r=>r.command.type==="assign"&&r.command.definition).map(r=>({sessionId:r.command.session.id,definition:r.command.definition}))),trainingAuthorized:false};}
   catch{return held("authority unavailable");}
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
  async submit({command,expectedRevision}={}){
   try{
    if(!validCommand(command)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return held("invalid action");
    const current=project(await inspect()),existing=current.state.receipts.find(r=>r.id===command.id);
    if(existing)return equal(existing.command,command)?{status:"replayed",revision:current.revision,ledgerVersion:existing.version,trainingAuthorized:false}:held("command identity conflict");
    if(current.revision!==expectedRevision)return held("shared revision changed");
    if(!current.safety.ok||current.safety.blocked)return held("safety review required");
    const result=await mutate({expectedRevision,decide:storage=>{
     const q=safety(storage).inspect(safetySource);
     if(!q.ok||q.blocked)return {ok:false,error:"Safety review required"};
     const raw=storage.getItem(ROW),{envelope,state}=replay(raw);
     if(envelope.commands.length>=cap)return {ok:false,error:"Fixture capacity"};
     if(!compatible(state,command))return {ok:false,error:"Template or measurement needs review"};
     const next=ledger.execute(state,grant,command);
     if(next.status!=="fixture-applied")return {ok:false,error:"Ledger action held"};
     const serialized=JSON.stringify({schema:1,commands:[...envelope.commands,clone(command)]});
     if(serialized.length>byteCap)return {ok:false,error:"Fixture capacity"};
     // Same existing transaction and snapshot as native/nutrition. No second
     // writer, new DB, migration, or writes to any existing record.
     storage.setItem(ROW,serialized);
     return {ok:true,ledgerVersion:next.receiptVersion};
    }});
    if(!result.ok||result.quarantined)return held("shared transaction held");
    const confirmed=project(await inspect()),receipt=confirmed.state.receipts.find(r=>r.id===command.id);
    if(!receipt||!equal(receipt.command,command)||receipt.version!==result.ledgerVersion||confirmed.revision<result.revision)return held("readback needs review");
    return {status:"saved",revision:confirmed.revision,ledgerVersion:receipt.version,trainingAuthorized:false};
   }catch{return held("unconfirmed action; review before retry");}
  }
 });
}
