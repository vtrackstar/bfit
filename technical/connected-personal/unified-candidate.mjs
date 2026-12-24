// Disabled server composition. Host ports are trusted dependencies, never request fields.
// The authority must serialize with consent and membership changes, hold the
// owner lock through commit and abort if decide throws. No fallback database.
import {emptyHistoricalLedger,validateHistoricalLedger} from "../workout-import/history-ledger-candidate.mjs";
import {previewIntegratedHistoricalSave,confirmIntegratedHistoricalSave,buildIntegratedHistoricalViews} from "../workout-import/history-integration-candidate.mjs";
const requireCurrent=ok=>{if(!ok)throw Error("Review current account, permission and records");};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const uint=n=>Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER;
const digest=async x=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(x)))).toString("hex");
export function composeHistoricalAuthority({enabled=false,authority,session,catalog,clock=Date.now}={}){
 const binding=async()=>{
  requireCurrent(enabled===true);
  const b=structuredClone(await session());
  requireCurrent(b?.status==="verified"&&[b.ownerId,b.sessionBinding].every(x=>typeof x==="string"&&x.trim())&&uint(b.epoch));
  return {ownerId:b.ownerId,sessionBinding:b.sessionBinding,epoch:b.epoch};
 };
 function inspect(row,b,paid){
  requireCurrent(row?.ownerId===b.ownerId&&row.sessionBinding===b.sessionBinding&&row.epoch===b.epoch&&
   row.lifecycle==="active"&&row.quarantined===false&&uint(row.revision));
  if(paid){
   requireCurrent(row.nativeComparisonComplete===true&&row.nativeComparableCount===0);
   const g=row.grant,now=clock();
   requireCurrent(g?.status==="authorized"&&g.feature==="historical-import"&&g.ownerId===b.ownerId&&
    g.sessionBinding===b.sessionBinding&&uint(g.entitlementRevision)&&uint(now)&&uint(g.checkedAtMs)&&
    uint(g.validUntilMs)&&g.checkedAtMs<=now&&now<g.validUntilMs&&row.trainingConsent===true);
  }
  return validateHistoricalLedger(row.history===undefined?emptyHistoricalLedger():row.history);
 }
 async function read(b,paid){
  const row=structuredClone(await authority.read(b));
  requireCurrent(same(b,await binding()));
  return {row,ledger:inspect(row,b,paid)};
 }
 async function preview(state,options){
  state=structuredClone(state);options=structuredClone(options);
  const b=await binding(),{row,ledger}=await read(b,true);
  requireCurrent(same(state.catalog,catalog));
  const review=previewIntegratedHistoricalSave(state,ledger,options);
  return {review,proof:await digest([b,row.revision,row.grant.entitlementRevision,ledger,review]),releaseAdmission:false};
 }
 async function save(state,ticket,confirmation){
  state=structuredClone(state);ticket=structuredClone(ticket);confirmation=structuredClone(confirmation);
  const b=await binding(),{row,ledger}=await read(b,true);
  requireCurrent(same(state.catalog,catalog)&&ticket.proof===await digest([b,row.revision,row.grant.entitlementRevision,ledger,ticket.review]));
  const next=confirmIntegratedHistoricalSave(state,ledger,ticket.review,confirmation);
  requireCurrent(same(b,await binding()));
  const result=await authority.transact(b,row.revision,current=>{
   requireCurrent(current.revision===row.revision&&same(inspect(current,b,true),ledger)&&
    current.grant.entitlementRevision===row.grant.entitlementRevision);
   return {family:"imported-history-v1",value:structuredClone(next)};
  });
  if(result?.committed!==true||result.revision!==row.revision+1)return {status:"review-required"};
  const after=await read(b,false);
  requireCurrent(after.row.revision===result.revision&&same(after.ledger,next));
  return {status:"saved",revision:result.revision,historyRevision:next.revision,releaseAdmission:false};
 }
 async function records(){
  const b=await binding(),{row,ledger}=await read(b,false);
  return {...b,authorityRevision:row.revision,ledger};
 }
 return Object.freeze({preview,save,records,progress:async period=>{
  const p=buildIntegratedHistoricalViews((await records()).ledger,catalog,period).progress;
  return {source:p.source,results:p.results,sessions:p.sessions,recordedDays:p.recordedDays};
 }});
}

// Synthetic server fixture only. No real webhook parser, secret, price or network.
// The external verifier must authenticate raw bytes and reconcile current provider
// state before returning an ordered snapshot. Event creation time is not a revision.
export function syntheticBilling({verifyAndReconcile,bindings,clock=Date.now}){
 const events=new Map(),members=new Map(),owners=new Map(),customers=new Set();
 for(const {ownerId,customer,subscription} of bindings){
  requireCurrent([ownerId,customer,subscription].every(x=>typeof x==="string"&&x.trim())&&!owners.has(ownerId)&&!customers.has(customer)&&!members.has(subscription));
  customers.add(customer);owners.set(ownerId,subscription);members.set(subscription,{ownerId,customer,revision:0});
 }
 async function receive(raw,signature){
  requireCurrent(raw instanceof Uint8Array&&typeof signature==="string"&&signature.length>0);
  const e=structuredClone(await verifyAndReconcile(raw.slice(),signature));
  const m=members.get(e?.subscription);
  requireCurrent(e?.mode==="synthetic"&&typeof e.id==="string"&&e.id&&m&&m.customer===e.customer&&
   e.product==="personal-plus"&&e.cents===499&&e.currency==="USD"&&uint(e.revision)&&uint(e.until)&&
   ["active","renewed","cancel-at-end","cancelled","failed"].includes(e.state));
  if(events.has(e.id)){requireCurrent(same(events.get(e.id),e));return "duplicate";}
  requireCurrent(e.revision>m.revision);
  events.set(e.id,e);Object.assign(m,{revision:e.revision,until:e.until,state:e.state});return "recorded";
 }
 function grant(ownerId,sessionBinding,feature){
  const m=members.get(owners.get(ownerId)),now=clock();
  if(!m||!uint(now)||!sessionBinding||!["historical-import","personal-reports"].includes(feature)||
   !["active","renewed","cancel-at-end"].includes(m.state)||now>=m.until)return null;
  return {ownerId,sessionBinding,feature,entitlementRevision:m.revision,checkedAtMs:now,validUntilMs:m.until,
   formats:["pdf","xlsx"],status:"authorized",synthetic:true,releaseAdmission:false};
 }
 const blocked=()=>({status:"provider-disabled",releaseAdmission:false});
 return Object.freeze({receive,grant,checkout:blocked,portal:blocked});
}
