// Restricted disposable-account review coordinator. No deploy or public
// admission. Reuse the exact existing fictional-source reviewer only after an
// independent authenticated destination read and explicit disposable admission.
import {createDeviceAdmission} from "./customer-mixed-diary-increment-review.mjs";
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createDisposableMixedReview({enabled=false,readBase,allowDisposable,makeReviewOptions,clock=Date.now,newRequestId=()=>crypto.randomUUID()}={}){
 if(enabled!==true)return async()=>null;
 if(![readBase,allowDisposable,makeReviewOptions,clock,newRequestId].every(f=>typeof f==="function"))throw Error("restricted review configuration");
 const slots=new Map(),ttl=120000,limit=4;
 const operations=new Map([["review-mixed-initial","mixed-initial-link"],["review-mixed-diary","mixed-diary-add"],["review-mixed-family","mixed-family-add"],["review-mixed-workout","mixed-workout-edit"]]);
 return async input=>{
  try{
   const {subject,session,claims,control,request:r}=input??{};
   if(!uuid(subject)||!uuid(session)||!uuid(r?.account)||subject===r.account||claims?.sub!==subject||claims?.session_id!==session||r.explicitTraining!==true||r.explicitNutrition!==true||control?.status!=="account-state"||control.lifecycle!=="active"||control.enabled!==true)return null;
   const account=r.account,key=JSON.stringify([subject,session,account]),now=clock();
   if(!Number.isSafeInteger(now)||await allowDisposable({subject,session,account,claims:structuredClone(claims)})!==true)return null;
   for(const [k,v] of slots)if(now<v.at||now-v.at>ttl)slots.delete(k);
   const preview=operations.has(r.operation);
   if(preview){
    if(!slots.has(key)&&slots.size>=limit)return null;
    slots.delete(key);
   }
   const slot=preview?{at:now,operation:operations.get(r.operation)}:slots.get(key);
   if(!slot||slot.operation!==(preview?operations.get(r.operation):r.operation)||!preview&&!slot.review)return null;
   if(preview)slots.set(key,slot);
   const observed=await readBase({claims:structuredClone(claims),account});
   if(slots.get(key)!==slot)return null;
   const state=observed?.state,base=observed?.base;
   if(observed?.status!=="mixed-review-base-verified"||observed.releaseAdmission!==false||state?.subject!==subject||state.account!==account||!["identityRevision","consentRevision","epoch"].every(k=>state[k]===control[k])||base?.subject!==subject||base.account!==account||base.verified!==true||base.fresh!==true||!Array.isArray(base.rows)){
    slots.delete(key);return null;
   }
   const binding={state,history:base.history,revision:base.revision,digest:base.digest??null};
   if(preview){
    const options=await makeReviewOptions({subject,session,account,at:now});
    const id=newRequestId();if(!uuid(id)||slots.get(key)!==slot){if(slots.get(key)===slot)slots.delete(key);return null;}
    slot.binding=structuredClone(binding);
    slot.review=createDeviceAdmission({...options,subject,session,account,base,requestId:id,clock,fictional:true});
   }else if(!same(slot.binding,binding)){slots.delete(key);return null;}
   const result=await slot.review({subject,session,control,request:r});
   const end=clock();
   if(slots.get(key)!==slot||end<slot.at||end-slot.at>ttl)return null;
   if(result===null&&preview)slots.delete(key);
   return result;
  }catch{return null;}
 };
}
