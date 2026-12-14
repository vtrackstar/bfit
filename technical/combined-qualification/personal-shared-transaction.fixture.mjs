// PRIVATE loopback integration only. Uses the existing ledger reducer and the
// existing app's strict transaction. No production identity or training grant.
import * as ledger from "./workout-ledger.fixture.mjs";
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
function validDefinition(d,s){
 if(!label(d?.name)||!Array.isArray(s?.lines)||s.lines.length<1||s.lines.length>20)return false;
 const legacy=exact(d,["name","movement","metric"]);
 if(!legacy&&(!exact(d,["name","movements"])||!Array.isArray(d.movements)))return false;
 const list=movements(d);
 return list.length===s.lines.length&&list.every((m,i)=>{
  const l=s.lines[i],t=metricTypes[m?.metric];
  return exact(m,["movement","metric","basis"])&&label(m.movement)&&Object.hasOwn(metricTypes,m.metric)&&bases.includes(m.basis)&&
   (m.basis==="total"||["strength","isometric"].includes(t.kind))&&l.order===i+1&&l.kind===t.kind&&l.basis===m.basis&&Number.isInteger(l.bouts)&&l.bouts>=1&&l.bouts<=20;
 })&&s.lines.reduce((n,l)=>n+l.bouts,0)<=60&&new Set(s.lines.map(l=>l.protocol)).size===s.lines.length;
}
const canonicalUnit=m=>m.unit==="lb"?"kg":m.unit;
export const toCanonical=(m,value)=>m.unit==="lb"?value*0.45359237:value;
export const displayValue=(m,value)=>m.unit==="lb"?Number((value/0.45359237).toFixed(3)):value;
function compatible(state,c){
 if(c.type==="assign"){
  const prior=state.receipts.filter(r=>r.command.type==="assign"&&r.command.session.plan===c.session.plan&&r.command.session.revision===c.session.revision);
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
const held=reason=>({status:"held",reason,trainingAuthorized:false});
export function createPersonalTransaction({inspect,mutate}){
 guard();
 if(typeof inspect!=="function"||typeof mutate!=="function")throw Error("Existing authority required");
 function project(s){
  if(s?.status!=="ready"||s.snapshot?.quarantined!==false)throw Error("Existing authority unavailable");
  const raw=s.snapshot.rows.find(([k])=>k===ROW)?.[1]??null;
  const {state}=replay(raw);
  return {revision:s.snapshot.revision,state,report:ledger.report(state,grant)};
 }
 return Object.freeze({
  async read(){
   try{const q=project(await inspect());return {status:"ready",revision:q.revision,ledgerVersion:q.state.version,report:clone(q.report),sessions:clone(q.state.sessions),definitions:clone(q.state.receipts.filter(r=>r.command.type==="assign"&&r.command.definition).map(r=>({sessionId:r.command.session.id,definition:r.command.definition}))),trainingAuthorized:false};}
   catch{return held("authority unavailable");}
  },
  async submit({command,expectedRevision}={}){
   try{
    if(!validCommand(command)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return held("invalid action");
    const current=project(await inspect()),existing=current.state.receipts.find(r=>r.id===command.id);
    if(existing)return equal(existing.command,command)?{status:"replayed",revision:current.revision,ledgerVersion:existing.version,trainingAuthorized:false}:held("command identity conflict");
    if(current.revision!==expectedRevision)return held("shared revision changed");
    const result=await mutate({expectedRevision,decide:storage=>{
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
