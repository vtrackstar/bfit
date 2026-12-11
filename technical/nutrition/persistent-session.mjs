// Async session boundary for an injected existing common authority. No independent database.
import {prepareNutritionMutation,projectNutrition} from "./nutrition-authority-bridge.mjs";
export function openPersistentSession({inspect,mutate,context,receiptId}){
 if([inspect,mutate,context,receiptId].some(f=>typeof f!=="function"))throw Error("authority-required");
 let busy=false;
 const read=async()=>{
  const ctx=await context(),s=await inspect();
  if(s?.status!=="ready")throw Error("nutrition-unavailable");
  const current=await context();
  if(current.owner!==ctx.owner||current.actor!==ctx.actor||current.verified!==true||current.fresh!==true||current.deletionPending!==false)throw Error("nutrition-unavailable");
  return projectNutrition(s.snapshot,current);
 };
 async function apply(request){
  if(busy)return {ok:false,error:"Nutrition save in progress"};
  busy=true;
  try{
   const ctx=await context();
   const params=prepareNutritionMutation(ctx,{...request,receiptId:receiptId()});
   const result=await mutate(params,ctx);
   if(result?.ok!==true)return {ok:false,error:"Nutrition record not changed; review and try again"};
   const confirmed=await read();
   if(confirmed.bundle?.owner!==ctx.owner||confirmed.sharedRevision!==result.revision||confirmed.bundle.revision!==result.bundleRevision)return {ok:false,reviewRequired:true,error:"Save outcome needs review; do not repeat"};
   return {ok:true,...confirmed};
  }catch{return {ok:false,reviewRequired:true,error:"Nutrition save outcome needs review; do not repeat"};}
  finally{busy=false;}
 }
 return Object.freeze({read,apply});
}
