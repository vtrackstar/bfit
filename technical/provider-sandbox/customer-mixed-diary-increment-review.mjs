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
