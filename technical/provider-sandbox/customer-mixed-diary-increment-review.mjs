// Restricted recurring mixed-data candidate: one new food diary entry.
// Existing sealed native nutrition transition is the semantic authority.
// No transport or writes. Changes to training, habits, library, existing
// meals or ownership require separately qualified transition paths.
import {canonicalMixed} from "./customer-mixed-history-review.mjs";
import {strict,sha,digest} from "./customer-edge-native-replay.mjs";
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
