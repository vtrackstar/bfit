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
function validCommand(c){
 return c&&Object.hasOwn(fields,c.type)&&exact(c,["id","epoch","expectedVersion","type",...fields[c.type]]);
}
function replay(raw){
 const envelope=raw===null?{schema:1,commands:[]}:JSON.parse(raw);
 if(!exact(envelope,["schema","commands"])||envelope.schema!==1||!Array.isArray(envelope.commands)||envelope.commands.length>cap||raw!==null&&raw.length>byteCap)throw Error("Personal fixture needs review");
 let state=ledger.init(grant);
 for(const c of envelope.commands){
  if(!validCommand(c))throw Error("Invalid fixture command");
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
   try{const q=project(await inspect());return {status:"ready",revision:q.revision,ledgerVersion:q.state.version,report:clone(q.report),trainingAuthorized:false};}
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
