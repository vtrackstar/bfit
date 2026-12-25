// Disabled server composition. Host ports are trusted dependencies, never request fields.
// The authority must serialize with consent and membership changes, hold the
// owner lock through commit and abort if decide throws. No fallback database.
import {createPortableMigrationBundle,canonicalJson} from "../personal-migration/portable-migration.mjs";
import {encryptPortableMigrationBundle,decryptPortableMigrationBundle} from "../personal-migration/encrypted-portable-migration.mjs";
import {authorityComparison,previewHistoricalLedgerAppend,confirmHistoricalLedgerAppend,emptyHistoricalLedger,validateHistoricalLedger} from "../workout-import/history-ledger-candidate.mjs";
import {exportHistoricalCheckpoint} from "../workout-import/history-import-workflow.mjs";
import {buildIntegratedHistoricalViews} from "../workout-import/history-integration-candidate.mjs";
const requireCurrent=ok=>{if(!ok)throw Error("Review current account, permission and records");};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const uint=n=>Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER;
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(x)))),v=>v.toString(16).padStart(2,"0")).join("");
export function composeHistoricalAuthority({enabled=false,fixtureMode=false,authority,session,catalog,clock=Date.now}={}){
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
   requireCurrent(row.nativeComparisonComplete===true&&Array.isArray(row.native)&&row.nativeComparableCount===row.native.length);
   const g=row.grant,now=clock();
   requireCurrent((g?.synthetic!==true||fixtureMode===true)&&g?.status==="authorized"&&g.feature==="historical-import"&&g.ownerId===b.ownerId&&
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
  const review=previewHistoricalLedgerAppend(ledger,exportHistoricalCheckpoint(state),catalog,options,row.native);
  return {review,proof:await digest([b,row.revision,row.grant.entitlementRevision,ledger,row.native,review]),releaseAdmission:false};
 }
 async function save(state,ticket,confirmation){
  state=structuredClone(state);ticket=structuredClone(ticket);confirmation=structuredClone(confirmation);
  const b=await binding(),{row,ledger}=await read(b,true);
  requireCurrent(same(state.catalog,catalog)&&ticket.proof===await digest([b,row.revision,row.grant.entitlementRevision,ledger,row.native,ticket.review]));
  requireCurrent(same(exportHistoricalCheckpoint(state),ticket.review.checkpoint));
  const next=confirmHistoricalLedgerAppend(ledger,ticket.review,catalog,confirmation,row.native);
  requireCurrent(same(b,await binding()));
  const result=await authority.transact(b,row.revision,current=>{
   requireCurrent(current.revision===row.revision&&same(inspect(current,b,true),ledger)&&
    same(current.native,row.native)&&current.grant.entitlementRevision===row.grant.entitlementRevision);
   return {family:"imported-history-v1",value:structuredClone(next)};
  });
  // The locator is observation-only. It contains no session credential,
  // raw source or grant, and cannot authorize a retry or new write.
  const locator={ownerId:b.ownerId,scopeEpoch:b.epoch,revision:next.revision,batchId:next.batches.at(-1).id,batchDigest:await digest(next.batches.at(-1))};
  const uncertain=()=>({status:"commit-review-required",receipt:locator,releaseAdmission:false});
  if(result?.status==="commit-review-required")return uncertain();
  if(result?.committed!==true||result.revision!==row.revision+1)return {status:"review-required"};
  try{
   const after=await read(b,false);
   requireCurrent(after.row.revision===result.revision&&same(after.ledger,next));
   return {status:"saved",revision:result.revision,historyRevision:next.revision,receipt:locator,releaseAdmission:false};
  }catch{return uncertain();}
 }
 async function verifySaved(locator){
  const held=()=>({status:"review-required",uploadAuthorized:false,releaseAdmission:false});
  try{
   locator=structuredClone(locator);
   requireCurrent(locator&&Object.keys(locator).sort().join(",")==="batchDigest,batchId,ownerId,revision,scopeEpoch"&&uint(locator.revision)&&locator.revision>=1&&typeof locator.batchId==="string"&&/^import-[a-zA-Z0-9-]{8,100}$/.test(locator.batchId)&&typeof locator.batchDigest==="string"&&/^[a-f0-9]{64}$/.test(locator.batchDigest));
   const b=await binding();
   requireCurrent(locator.ownerId===b.ownerId&&locator.scopeEpoch===b.epoch);
   const {row,ledger}=await read(b,false);
   requireCurrent(row.trainingConsent===true&&ledger.revision>=locator.revision);
   const batch=ledger.batches[locator.revision-1];
   requireCurrent(batch.id===locator.batchId&&await digest(batch)===locator.batchDigest);
   // This independently observes durable content; it is not proof of which
   // client initiated the write and never repeats the import.
   const again=await read(b,false);
   requireCurrent(again.row.trainingConsent===true&&again.ledger.revision>=locator.revision&&same(again.ledger.batches[locator.revision-1],batch));
   return {status:"saved-batch-verified",revision:locator.revision,batchId:locator.batchId,batchDigest:locator.batchDigest,uploadAuthorized:false,releaseAdmission:false};
  }catch{return held();}
 }
 async function records(){
  const b=await binding(),{row,ledger}=await read(b,false);
  return {...b,authorityRevision:row.revision,ledger};
 }
 // Device-side only. Keep the session token and source text out of metadata.
 // Recognition of an exact backup never grants restore, consent or upload.
 async function backup({explicit=false,passphrase,fileText}={}){
  requireCurrent(explicit===true);
  const before=await records();
  const origin=globalThis.location?.origin;
  requireCurrent(typeof origin==="string"&&origin.startsWith("https://"));
  const collection="bfit.recovery.imported-history.v1",id="reviewed-history";
  const payload={ownerId:before.ownerId,ledger:before.ledger};
  const revision=before.authorityRevision;
  const verify=fileText!==undefined;
  let envelope;
  if(verify){
   requireCurrent(typeof fileText==="string"&&fileText.length<=40000000);
   envelope=JSON.parse(fileText);
  }else{
   const bundle=await createPortableMigrationBundle({sourceOrigin:origin,sourceRevision:revision,
    records:[{collection,id,schemaVersion:1,updatedAt:new Date().toISOString(),payload}]});
   envelope=await encryptPortableMigrationBundle(bundle,passphrase);
   requireCurrent(JSON.stringify(envelope).length<=40000000);
  }
  const check=await decryptPortableMigrationBundle(envelope,passphrase),item=check.records[0];
  requireCurrent(check.source.origin===origin&&check.source.sourceRevision===revision&&check.records.length===1&&
   item.collection===collection&&item.id===id&&item.schemaVersion===1&&canonicalJson(item.payload)===canonicalJson(payload));
  requireCurrent(same(before,await records()));
  return {status:verify?"backup-verified":"backup-created",...(verify?{}:{envelope}),
   restoreAuthorized:false,uploadAuthorized:false,releaseAdmission:false};
 }
 return Object.freeze({preview,save,verifySaved,records,backup,comparison:async()=>{
  const b=await binding(),{row,ledger}=await read(b,true);
  return authorityComparison(ledger,row.native);
 },progress:async period=>{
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
  if(!m||!uint(now)||!sessionBinding||!["historical-import","personal-reports","advanced-insights"].includes(feature)||
   !["active","renewed","cancel-at-end"].includes(m.state)||now>=m.until)return null;
  return {ownerId,sessionBinding,feature,entitlementRevision:m.revision,checkedAtMs:now,validUntilMs:m.until,
   formats:feature==="advanced-insights"?["insights"]:["pdf","xlsx"],status:"authorized",synthetic:true,releaseAdmission:false};
 }
 const blocked=()=>({status:"provider-disabled",releaseAdmission:false});
 return Object.freeze({receive,grant,checkout:blocked,portal:blocked});
}
