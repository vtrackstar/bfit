// Local-only deletion decision for the existing common writer. No database clearing or cloud deletion.
import {projectNutrition,validateNutritionRow} from "./nutrition-authority-bridge.mjs";
import {emptyBundle,encodeBundle} from "./nutrition-local-adapter.mjs";
const deny=()=>({ok:false,error:"Nutrition records not changed; review again",quarantine:false});
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
export function reviewLocalNutritionDeletion(snapshot,context){
 const {bundle,sharedRevision}=projectNutrition(snapshot,context);
 if(context.localDeleteAdmitted!==true||context.localOnly!==true||!bundle)throw Error("local deletion unavailable");
 return {scope:"local-nutrition-only",owner:bundle.owner,sharedRevision,bundleRevision:bundle.revision,entries:bundle.nutrition.diary.entries.length,habits:bundle.habits.habits.length};
}
export function prepareLocalNutritionDeletion(snapshot,context,consent,receiptId){
 const review=reviewLocalNutritionDeletion(snapshot,context);
 if(!uuid(receiptId)||!consent||consent.explicit!==true||Object.keys(consent).length!==Object.keys(review).length+1||Object.keys(review).some(k=>consent[k]!==review[k]))throw Error("explicit matching review required");
 const key="bfit-nutrition-v1:"+review.owner,original=snapshot.rows.find(r=>r[0]===key)[1],owner=review.owner;
 return {expectedRevision:review.sharedRevision,allowStaleSafety:false,receipt:{id:receiptId,action:"nutrition:clear-local"},decide(storage){
  try{
   const raw=storage.getItem(key);
   if(raw!==original)return deny();
   const current=validateNutritionRow(key,raw);
   if(current.revision!==review.bundleRevision||current.revision>=Number.MAX_SAFE_INTEGER)return deny();
   // Retain an empty, monotonically versioned bundle to prevent stale reinitialization.
   const next=emptyBundle(owner);next.revision=current.revision+1;
   storage.setItem(key,encodeBundle(next,owner));
   return {ok:true,bundleRevision:next.revision};
  }catch{return deny();}
 }};
}
