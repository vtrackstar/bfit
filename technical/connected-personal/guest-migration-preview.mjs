// Local-only S2 review candidate. No storage writer, network transport, upload,
// cloud receipt, account attachment or entitlement. Host must bind readAuthority
// to inspectGuestAuthority(indexedDB), validateSnapshot to validateGuestSnapshot,
// and readDestination to the verified browser-bound account inspection.
// Never accept a user-supplied snapshot, account identity or owner namespace.
import {GUEST_AUTHORITY_ROW_KEYS as KEYS} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
const enc=new TextEncoder(),hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(v))),x=>x.toString(16).padStart(2,"0")).join("");
const flags=()=>({uploadAuthorized:false,releaseAdmission:false,localWriteAuthorized:false});
const hold=reason=>({status:"review-required",reason,...flags()});
const choice=v=>exact(v,["training","nutrition"])&&typeof v.training==="boolean"&&typeof v.nutrition==="boolean"&&(v.training||v.nutrition);
const destination=v=>exact(v,["status","accountId","identityRevision","lifecycle","uploadAuthorized","releaseAdmission"])&&v.status==="identity-inspected"&&uid(v.accountId)&&uint(v.identityRevision)&&v.identityRevision>=1&&v.lifecycle==="active"&&v.uploadAuthorized===false&&v.releaseAdmission===false;
const localOwner=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const family=k=>KEYS.native.includes(k)?"guide":KEYS.routines.includes(k)?"routine":k===KEYS.personal[0]?"programs":k===KEYS.personal[1]?"workout-history":k.startsWith("bfit-nutrition-v1:")?"nutrition":k.startsWith("bfit-safety-v1:")?"safety":k.startsWith("bfit-fixture-receipt:")||k==="bfit-fixture-cutover-baseline-v1"?"internal-evidence":k==="bfit-fixture-5k-attempt"?"legacy-attempt":null;
const arr=v=>Array.isArray(v)?v.length:0;
function summarize(rows,owner){
 const counts={guideRows:0,routineRows:0,programRows:0,historyRows:0,programs:0,workoutAttempts:0,unfinishedAttempts:0,nutritionRows:0,diaryEntries:0,customFoods:0,recipes:0,habits:0,favorites:0,safetyRows:0,internalEvidenceRows:0,legacyAttemptRows:0};
 const training=[],nutrition=[];
 for(const [k,raw] of rows){
  switch(family(k)){
   case "guide":counts.guideRows++;training.push([k,raw]);break;
   case "routine":counts.routineRows++;training.push([k,raw]);break;
   case "programs":counts.programRows++;counts.programs+=arr(JSON.parse(raw).programs);training.push([k,raw]);break;
   case "workout-history":{counts.historyRows++;const attempts=JSON.parse(raw).attempts;counts.workoutAttempts+=arr(attempts);counts.unfinishedAttempts+=attempts.filter(a=>a.status!=="completed").length;training.push([k,raw]);break;}
   case "nutrition":counts.nutritionRows++;nutrition.push([k,raw]);break;
   case "safety":counts.safetyRows++;break;
   case "internal-evidence":counts.internalEvidenceRows++;break;
   case "legacy-attempt":counts.legacyAttemptRows++;break;
   default:throw Error("unknown family");
  }
 }
 // No automatic namespace transfer or combining multiple local profiles.
 const nutritionHeld=nutrition.length>0&&(!localOwner(owner)||nutrition.length!==1||nutrition[0][0]!=="bfit-nutrition-v1:"+owner);
 if(nutrition.length&&!nutritionHeld){
  const n=validateNutritionRow(nutrition[0][0],nutrition[0][1]);counts.diaryEntries=arr(n.nutrition.diary.entries);counts.customFoods=arr(n.nutrition.customFoods);counts.recipes=arr(n.nutrition.recipes);counts.habits=arr(n.habits.habits);counts.favorites=arr(n.nutrition.favorites);
 }
 // All guide/routine/native bytes require future semantic replay; active or
 // unfinished attempts and legacy 5K evidence are never silently converted.
 return {counts,training:{rows:training.length,status:counts.legacyAttemptRows||counts.unfinishedAttempts?"held-for-review":training.length?"reviewable":"empty"},nutrition:{rows:nutrition.length,status:nutritionHeld?"held-for-owner-review":nutrition.length?"reviewable":"empty"}};
}
export function createGuestMigrationPreview({enabled=false,readAuthority,validateSnapshot,readDestination,guestNutritionOwner=null,clock=Date.now}={}){
 if(enabled!==true)return Object.freeze({preview:async()=>hold("disabled"),review:async()=>hold("disabled"),cancel:()=>({status:"canceled",...flags()})});
 if(![readAuthority,validateSnapshot,readDestination,clock].every(v=>typeof v==="function")||guestNutritionOwner!==null&&!localOwner(guestNutritionOwner))throw Error("private migration configuration");
 let pending=null,sequence=0;
 async function read(){
  const observed=await readAuthority();
  if(observed?.status!=="ready"||!observed.snapshot||observed.snapshot.quarantined!==false)return null;
  const snapshot=structuredClone(observed.snapshot);
  if(!exact(snapshot,["schema","revision","quarantined","rows"])||snapshot.schema!==1||!uint(snapshot.revision)||!Array.isArray(snapshot.rows)||snapshot.rows.length>10000)return null;
  // Production validator must return the validated snapshot itself.
  if(validateSnapshot(snapshot)!==snapshot)return null;
  const seen=new Set();let size=0;
  for(const row of snapshot.rows){if(!Array.isArray(row)||row.length!==2||typeof row[0]!=="string"||typeof row[1]!=="string"||!family(row[0])||seen.has(row[0]))return null;seen.add(row[0]);size+=row[0].length+row[1].length;if(size>8000000)return null;}
  const summary=summarize(snapshot.rows,guestNutritionOwner);
  // Bind exact source bytes, including local-only rows, not just selected counts.
  const digest=await hash(JSON.stringify([snapshot.schema,snapshot.revision,snapshot.quarantined,snapshot.rows]));
  return {revision:snapshot.revision,digest,summary};
 }
 const same=(a,b)=>a&&b&&a.revision===b.revision&&a.digest===b.digest;
 const sameDest=(a,b)=>destination(a)&&destination(b)&&a.accountId===b.accountId&&a.identityRevision===b.identityRevision;
 return Object.freeze({
  async preview(){
   pending=null;const generation=++sequence;
   try{
    const target=await readDestination();if(!destination(target))return hold("destination-unverified");
    const first=await read();if(!first)return hold("source-unavailable");
    const second=await read(),after=await readDestination();
    if(generation!==sequence||!same(first,second)||!sameDest(target,after))return hold("source-or-destination-changed");
    const created=clock();if(!uint(created))return hold("clock-unavailable");
    const requestId=crypto.randomUUID();
    const ticket={requestId,sourceRevision:first.revision,sourceDigest:first.digest,accountId:target.accountId,identityRevision:target.identityRevision};
    pending={generation,created,ticket:structuredClone(ticket),summary:structuredClone(first.summary)};
    return {status:"preview-ready",ticket,...first.summary,cloudHistory:"not-inspected",sourcePreserved:true,...flags()};
   }catch{return hold("preview-unavailable");}
  },
  async review(input){
   if(!exact(input,["ticket","selection","explicit"])||input.explicit!==true||!choice(input.selection))return hold("explicit-selection-required");
   const saved=pending;if(!saved)return hold("preview-required");
   try{
    const selection=structuredClone(input.selection),ticket=structuredClone(input.ticket),t=clock();
    if(!exact(ticket,Object.keys(saved.ticket))||!Object.keys(saved.ticket).every(k=>ticket[k]===saved.ticket[k])||!hex(ticket.sourceDigest)||!uint(t)||t<saved.created||t-saved.created>=300000)return hold("preview-stale");
    if(selection.training&&saved.summary.training.status!=="reviewable"||selection.nutrition&&saved.summary.nutrition.status!=="reviewable")return hold("selection-held");
    // Consume the in-memory review before asynchronous revalidation. No
    // durable checkpoint is asserted and no automatic retry is possible.
    pending=null;const generation=++sequence;
    const source=await read(),target=await readDestination(),again=await read(),end=clock();
    if(generation!==sequence||!source||!same(source,again)||source.digest!==ticket.sourceDigest||source.revision!==ticket.sourceRevision||!destination(target)||target.accountId!==ticket.accountId||target.identityRevision!==ticket.identityRevision||!uint(end)||end<t||end-saved.created>=300000)return hold("source-or-destination-changed");
    const final=await readDestination();if(generation!==sequence||!sameDest(target,final))return hold("destination-changed");
    const reviewDigest=await hash(JSON.stringify(["bfit-guest-migration-review-v1",ticket.requestId,ticket.accountId,ticket.identityRevision,ticket.sourceRevision,ticket.sourceDigest,selection.training,selection.nutrition]));
    if(generation!==sequence)return hold("canceled");
    return {status:"reviewed-local-only",ticket,selection,reviewDigest,checkpoint:"not-created",cloudHistory:"not-inspected",sourcePreserved:true,...flags()};
   }catch{return hold("review-unavailable");}
  },
  cancel(){pending=null;sequence++;return {status:"canceled",...flags()};}
 });
}
