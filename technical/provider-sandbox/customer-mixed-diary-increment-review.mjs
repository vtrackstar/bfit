// Restricted recurring mixed-data candidate: one new food diary entry.
// Existing sealed native nutrition transition is the semantic authority.
// No transport or writes. Changes to training, habits, library, existing
// meals or ownership require separately qualified transition paths.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {canonical,strict,sha,digest} from "./customer-edge-native-replay.mjs";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hold=()=>({status:"review-required",uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false});
export async function reviewMixedDiaryAddition({subject,priorRaw,nextRaw,baseDigest,nextDigest,validateNutrition,replayDiary}={}){
 try{
  if(typeof validateNutrition!=="function"||typeof replayDiary!=="function"||!digest(baseDigest)||!digest(nextDigest)||baseDigest===nextDigest)return hold();
  const old=strict(priorRaw),next=strict(nextRaw);
  if(canonicalMixed(old,subject)!==priorRaw||canonicalMixed(next,subject)!==nextRaw||await sha(priorRaw)!==baseDigest||await sha(nextRaw)!==nextDigest)return hold();
  const key="bfit-nutrition-v1:"+subject,a=new Map(old),b=new Map(next);
  if(a.size!==b.size||[...a].some(([k,v])=>!b.has(k)||(k!==key&&b.get(k)!==v)))return hold();
  const before=await validateNutrition(key,a.get(key)),after=await validateNutrition(key,b.get(key));
  if(JSON.stringify(before)!==a.get(key)||JSON.stringify(after)!==b.get(key)||after.revision!==before.revision+1)return hold();
  const entries=before.nutrition.diary.entries,newEntries=after.nutrition.diary.entries;
  if(newEntries.length!==entries.length+1||!same(newEntries.slice(0,-1),entries))return hold();
  const replay=await replayDiary(structuredClone(before),subject,structuredClone(newEntries.at(-1)));
  if(JSON.stringify(replay)!==b.get(key))return hold();
  return {status:"mixed-diary-addition-reviewed",baseDigest,nextDigest,changedKey:key,uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold();}
}

// One independently reviewed native workout transition inside a mixed
// account snapshot. Nutrition remains byte-exact. The caller supplies the
// existing sealed native transition authority; this helper does not decide
// progression, safety, authentication, source provenance, or write admission.
export async function reviewMixedWorkoutTransition({subject,priorRaw,nextRaw,baseDigest,nextDigest,reviewNativeTransition}={}){
 try{
  if(typeof reviewNativeTransition!=="function"||!digest(baseDigest)||!digest(nextDigest)||baseDigest===nextDigest)return hold();
  const old=strict(priorRaw),next=strict(nextRaw);
  if(canonicalMixed(old,subject)!==priorRaw||canonicalMixed(next,subject)!==nextRaw||await sha(priorRaw)!==baseDigest||await sha(nextRaw)!==nextDigest)return hold();
  const food="bfit-nutrition-v1:"+subject,a=new Map(old),b=new Map(next);
  if(a.get(food)!==b.get(food)||[...a.keys()].some(k=>!b.has(k)))return hold();
  const added=[...b.keys()].filter(k=>!a.has(k)),changed=[...a.keys()].filter(k=>a.get(k)!==b.get(k));
  const operation=added.length===1&&changed.length===0?"add-family":added.length===0&&changed.length===1?"increment":null;
  if(!operation)return hold();
  const key=operation==="add-family"?added[0]:changed[0];
  if(key===food)return hold();
  const nativePrior=canonical(old.filter(([k])=>k!==food)),nativeNext=canonical(next.filter(([k])=>k!==food));
  const transition={subject,operation,key,priorRaw:nativePrior,nextRaw:nativeNext,baseDigest:await sha(nativePrior),nextDigest:await sha(nativeNext)};
  if(await reviewNativeTransition(structuredClone(transition))!==true)return hold();
  return {status:"mixed-workout-transition-reviewed",operation,changedKey:key,baseDigest,nextDigest,uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return hold();}
}

// One private review slot per authenticated runtime. Inputs are observations,
// never authorizations. The server provides the account base, validators,
// request identity and clock. Nothing is saved in the browser or returned as rows.
export function createDeviceAdmission({subject,account,session,requestId,base,reviewNative,validateNutrition,replayDiary,
 createMixedLinkReview,reviewCustomerNativeSource,mixedGuestSourceDigest,reviewStrength,clock=Date.now,fictional=false}){
 if(!fictional||!base||base.account!==account||base.subject!==subject)throw Error("private account base required");
 base=structuredClone(base);
 let pending=null,generation=0;
 const key="bfit-nutrition-v1:"+subject;
 const ordered=rows=>rows.sort(([a],[b])=>a<b?-1:a>b?1:0);
 const operations={"review-mixed-initial":"mixed-initial-link","review-mixed-diary":"mixed-diary-add","review-mixed-family":"mixed-family-add","review-mixed-workout":"mixed-workout-edit"};
 return async ({subject:who,session:sid,request:r,control})=>{
  try{
   if(who!==subject||sid!==session||r.account!==account||r.explicitTraining!==true||r.explicitNutrition!==true||
      control?.lifecycle!=="active"||control.enabled!==true)return null;
   const {identityRevision,consentRevision,epoch}=control;
   const binding={subject,account,identityRevision,consentRevision,epoch,sourceRevision:r.sourceRevision,sourceDigest:r.sourceDigest};
   if(!Object.hasOwn(operations,r.operation)){
    if(!pending||pending.operation!==r.operation||!same(pending.binding,binding)||r.request!==requestId||
       clock()<pending.at||clock()-pending.at>120000||pending.evidence.nextDigest!==r.nextDigest)return null;
    return structuredClone(pending.evidence);
   }
   pending=null;
   const ticket=++generation,at=clock(),snapshot=structuredClone(r.source);
   if(snapshot?.revision!==r.sourceRevision||await mixedGuestSourceDigest(snapshot)!==r.sourceDigest)return null;
   const foods=snapshot.rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:"));
   if(foods.length!==1)return null;
   const [localKey,localRaw]=foods[0],deviceOwner=localKey.slice("bfit-nutrition-v1:".length);
   if(!/^device-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(deviceOwner))return null;
   const local=await validateNutrition(localKey,localRaw);
   if(local?.owner!==deviceOwner||JSON.stringify(local)!==localRaw)return null;
   let evidence;
   if(r.operation==="review-mixed-initial"){
    if(base.history!=="verified-empty"||base.revision!==0)return null;
    const context={fictional:true,subject,account,deviceOwner,controlRevision:identityRevision,sessionEpoch:epoch,
     consentGeneration:consentRevision,accountFenced:false,deletionPending:false,syncState:"not-paused"};
    const link=createMixedLinkReview({readContext:async()=>context,readSnapshot:async()=>snapshot,readDestination:async()=>base,
     includeReviewedRows:true,reviewNative,validateNutrition});
    const preview=await link.review();
    if(preview.status!=="mixed-link-preview")return null;
    const result=await link.confirm({...preview.preview,explicitTraining:r.explicitTraining,explicitNutrition:r.explicitNutrition});
    if(result.status!=="mixed-link-evidence-reviewed")return null;
    evidence={...result,request:requestId};
   }else{
    const priorRaw=canonicalMixed(base.rows,subject),before=new Map(base.rows),after=new Map(before);
    if(await sha(priorRaw)!==base.digest)return null;
    const diary=r.operation==="review-mixed-diary",family=r.operation==="review-mixed-family";
    if(diary){
     const entry=local.nutrition.diary.entries.at(-1);
     const previous=await validateNutrition(key,before.get(key));
     if(!entry||previous.nutrition.diary.entries.some(v=>v.id===entry.id))return null;
     const updated=await replayDiary(previous,subject,entry);
     after.set(key,JSON.stringify(updated));
    }else{
     const native=await reviewCustomerNativeSource({subject,snapshot:{...snapshot,rows:snapshot.rows.filter(([k])=>k!==localKey)},reviewNative});
     if(native.status!=="source-subset-reviewed")return null;
     const device=new Map(strict(native.nextRaw));
     if([...before].some(([k])=>k!==key&&!device.has(k)))return null;
     after.clear();for(const [k,v] of device)after.set(k,v);after.set(key,before.get(key));
    }
    const nextRaw=canonicalMixed(ordered([...after]),subject);
    const args={subject,priorRaw,nextRaw,baseDigest:base.digest,nextDigest:await sha(nextRaw)};
    const result=diary?await reviewMixedDiaryAddition({...args,validateNutrition,replayDiary}):
     await reviewMixedWorkoutTransition({...args,reviewNativeTransition:async t=>{
      if(family)return t.operation==="add-family"&&!before.has(t.key)&&after.has(t.key);
      return t.operation==="increment"&&await reviewStrength(t);
     }});
    if(result.status!==(diary?"mixed-diary-addition-reviewed":"mixed-workout-transition-reviewed"))return null;
    evidence={...result,...binding,request:requestId,baseRevision:base.revision,priorRaw,nextRaw};
   }
   if(ticket!==generation)return null;
   pending={operation:operations[r.operation],binding,evidence,at};
   return structuredClone(evidence);
  }catch{return null;}
 };
}
