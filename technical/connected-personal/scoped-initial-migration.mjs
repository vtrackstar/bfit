// Private read-only preparation contract for initial domain-separated migration.
// NOT the historical mixed SQL writer format. No writer or route consumes this
// packet yet. Trusted source/verified checkpoint/identity/inventory adapters
// are required. No source deletion, device namespace mutation or sync admission.
import {GUEST_AUTHORITY_ROW_KEYS as KEYS} from "../workout-import/guest-authority-snapshot-validator.mjs";
import {validatePersonalProgramsRow,validatePersonalHistoryRow} from "../workout-import/personal-records.mjs";
import {validateNutritionRow} from "../nutrition/nutrition-authority-bridge.mjs";
import {encodeBundle} from "../nutrition/nutrition-local-adapter.mjs";
import {canonicalJson,sha256} from "../personal-migration/portable-migration.mjs";
const P=KEYS.personal[0],H=KEYS.personal[1],N="bfit-nutrition-v1:",enc=new TextEncoder();
const train=new Set([...KEYS.native,...KEYS.routines,...KEYS.personal]);
const exact=(v,k)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const uid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const uint=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const owner=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const flags=()=>({uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false,localWriteAuthorized:false});
const hold=reason=>({status:"review-required",reason,...flags()});
const need=v=>{if(!v)throw Error("migration review held");};
const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const order=([a],[b])=>a<b?-1:a>b?1:0;
// Current writers produce compact JSON. Refuse duplicate keys, lexical
// normalization and ambiguous stored encodings rather than repair them.
function exactJson(raw){
 const v=JSON.parse(raw);
 need(JSON.stringify(v)===raw);
 return v;
}
function classify(rows,selection,localOwner,subject){
 const training=[],nutrition=[],food=[],retained={unselectedTraining:0,unselectedNutrition:0,safety:0,internalEvidence:0,legacyAttempt:0};
 for(const [k,v] of rows){
  if(train.has(k)){if(selection.training){exactJson(v);training.push([k,v]);}else retained.unselectedTraining++;}
  else if(k.startsWith(N)){food.push([k,v]);if(!selection.nutrition)retained.unselectedNutrition++;}
  else if(k.startsWith("bfit-safety-v1:"))retained.safety++;
  else if(k==="bfit-fixture-cutover-baseline-v1"||k.startsWith("bfit-fixture-receipt:"))retained.internalEvidence++;
  else if(k==="bfit-fixture-5k-attempt")retained.legacyAttempt++;
  else throw Error("unknown row");
 }
 if(selection.training){
  need(training.length>0&&retained.legacyAttempt===0);
  const map=new Map(training),programs=validatePersonalProgramsRow(P,map.get(P)??'{"schema":1,"programs":[]}');
  const attempts=validatePersonalHistoryRow(H,map.get(H)??'{"schema":1,"attempts":[]}',programs);
  need(attempts.attempts.every(a=>a.status==="completed"));
 }
 if(selection.nutrition){
  need(owner(localOwner)&&localOwner!==subject&&!uid(localOwner)&&food.length===1&&food[0][0]===N+localOwner);
  const [k,raw]=food[0],original=exactJson(raw),validated=validateNutritionRow(k,raw);
  need(same(original,validated));
  const mapped=structuredClone(validated);mapped.owner=subject;mapped.nutrition.owner=subject;
  const target=encodeBundle(mapped,subject),decoded=validateNutritionRow(N+subject,target);
  need(same(mapped,decoded));
  const back=structuredClone(decoded);back.owner=localOwner;back.nutrition.owner=localOwner;
  need(same(back,original));
  nutrition.push([N+subject,target]);
 }
 return {training:training.sort(order),nutrition,retained};
}
export async function prepareScopedInitialMigration({enabled=false,readSource,validateSource,readVerifiedReview,readScope,readInventory,guestNutritionOwner=null,includePrivatePacket=false}={}){
 if(enabled!==true)return hold("disabled");
 try{
  need([readSource,validateSource,readVerifiedReview,readScope,readInventory].every(v=>typeof v==="function"));
  const review=structuredClone(await readVerifiedReview()),scope=structuredClone(await readScope());
  need(exact(review,["accountId","identityRevision","sourceRevision","sourceDigest","reviewDigest","checkpointDigest","selection"])&&uid(review.accountId)&&uint(review.identityRevision)&&review.identityRevision>0&&uint(review.sourceRevision)&&[review.sourceDigest,review.reviewDigest,review.checkpointDigest].every(hex));
  const s=review.selection;
  need(exact(s,["training","nutrition"])&&typeof s.training==="boolean"&&typeof s.nutrition==="boolean"&&(s.training||s.nutrition));
  need(exact(scope,["status","subject","accountId","identityRevision","releaseAdmission"])&&scope.status==="scope-verified"&&uid(scope.subject)&&scope.subject!==review.accountId&&scope.accountId===review.accountId&&scope.identityRevision===review.identityRevision&&scope.releaseAdmission===false);
  const source=async()=>{
   const o=await readSource();need(o?.status==="ready");
   const snap=structuredClone(o.snapshot);
   need(exact(snap,["schema","revision","quarantined","rows"])&&snap.schema===1&&snap.quarantined===false&&snap.revision===review.sourceRevision&&Array.isArray(snap.rows)&&snap.rows.length<=10000);
   need(enc.encode(JSON.stringify(snap.rows)).length<=8000000&&validateSource(snap)===snap);
   need(await sha256(JSON.stringify([snap.schema,snap.revision,snap.quarantined,snap.rows]))===review.sourceDigest);
   return snap;
  };
  const inventory=async()=>{
   const i=structuredClone(await readInventory());
   need(exact(i,["status","accountId","identityRevision","consentRevision","epoch","legacyInventoryVerified","legacySnapshotPresent","uploadAuthorized","releaseAdmission"])&&i.status==="candidate-history-empty"&&i.accountId===review.accountId&&i.identityRevision===review.identityRevision&&uint(i.consentRevision)&&uint(i.epoch)&&i.epoch>0&&i.legacyInventoryVerified===true&&i.legacySnapshotPresent===false&&i.uploadAuthorized===false&&i.releaseAdmission===false);
   return i;
  };
  const snapshot=await source(),i=await inventory(),data=classify(snapshot.rows,s,guestNutritionOwner,scope.subject);
  const payload={format:"bfit.scoped-initial-migration",schema:1,accountId:review.accountId,subject:scope.subject,identityRevision:review.identityRevision,consentRevision:i.consentRevision,epoch:i.epoch,sourceRevision:review.sourceRevision,sourceDigest:review.sourceDigest,reviewDigest:review.reviewDigest,checkpointDigest:review.checkpointDigest,selection:structuredClone(s),training:{rows:data.training,digest:await sha256(data.training)},nutrition:{rows:data.nutrition,digest:await sha256(data.nutrition)}};
  need(enc.encode(canonicalJson(payload)).length<=8000000);
  const packetDigest=await sha256(payload);
  await source();need(same(i,await inventory())&&same(scope,await readScope())&&same(review,await readVerifiedReview()));
  // Final source/inventory observation is evidence only; writer CAS and
  // browser/consent transaction admission must revalidate all fences.
  return {status:"scoped-payload-reviewed",packetDigest,counts:{trainingRows:data.training.length,nutritionRows:data.nutrition.length},retainedLocal:data.retained,sourcePreserved:true,writerCompatible:false,...flags(),...(includePrivatePacket===true?{privatePacket:payload}:{})};
 }catch{return hold("source-destination-or-scope-held");}
}
