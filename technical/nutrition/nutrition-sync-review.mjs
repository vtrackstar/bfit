// Review-only adapter to the existing reconciliation contract; no transport, consent store or writes.
import {validateNutritionRow} from "./nutrition-authority-bridge.mjs";
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,55}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({status:"review-required",reason,uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false});
function admitted(c){
 return c&&id(c.owner)&&id(c.tenant)&&c.actor===c.owner&&c.verified===true&&c.fresh===true&&c.nutritionEnabled===true&&c.namespaceAdmitted===true&&c.accountFenced===false&&c.deletionPending===false&&c.syncState==="not-paused"&&rev(c.controlRevision)&&rev(c.sessionEpoch)&&rev(c.consentGeneration);
}
const binding=c=>({owner:c.owner,tenant:c.tenant,controlRevision:c.controlRevision,sessionEpoch:c.sessionEpoch,consentGeneration:c.consentGeneration});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function reviewNutritionSync({context,consent,base,local,remote,receipt,reviewBoundSync,readCurrentContext}={}){
 try{
  if(!admitted(context)||typeof reviewBoundSync!=="function"||typeof readCurrentContext!=="function")return deny("Synchronization unavailable");
  const fence=binding(context),owner=fence.owner,key="bfit-nutrition-v1:"+owner,allowV2=context.favoriteSchemaAdmitted===true;
  const validate=value=>{const b=validateNutritionRow(key,value);if(b.nutrition.schema===2&&!allowV2)throw Error("schema");return b;};
  if(!exact(consent,[...Object.keys(fence),"explicit","scope"])||consent.explicit!==true||consent.scope!=="self-nutrition-records"||!same(binding(consent),fence))return deny("Explicit nutrition consent required");
  const snapshots=[base,local,remote].map(s=>{
   if(!exact(s,["subject","revision","rows","quarantined"])||s.subject!==owner||!rev(s.revision)||s.quarantined!==false||!Array.isArray(s.rows)||s.rows.length>1)throw Error("scope");
   if(s.rows.length){
    const row=s.rows[0];if(!Array.isArray(row)||row.length!==2||row[0]!==key)throw Error("scope");
    validate(row[1]);
   }
   return structuredClone(s);
  });
  const [b,l,r]=snapshots;
  const prior=b.rows[0]?.[1];
  if(prior!==undefined){
   const previous=validate(prior);
   for(const s of [l,r]){
    if(!s.rows.length)return deny("Missing confirmed nutrition data requires review");
    const value=s.rows[0][1],current=validate(value);
    if(current.nutrition.schema<previous.nutrition.schema)return deny("Nutrition schema downgrade requires review");
    if(current.revision<previous.revision||current.revision===previous.revision&&value!==prior)return deny("Nutrition revision conflict");
   }
  }
  // Existing pure reconciler requires its internal fictional training scope token.
  // This is a diagnostic translation only AFTER explicit nutrition consent; never pass it to transport.
  // Preserve independent evidence even if a reconciler mutates its input objects.
  const result=await reviewBoundSync({base:structuredClone(b),local:structuredClone(l),remote:structuredClone(r),expectedSubject:owner,consent:{subject:owner,explicit:true,scope:"self-training-records"}},structuredClone(receipt));
  const current=await readCurrentContext();
  if(!admitted(current)||!same(binding(current),fence)||(current.favoriteSchemaAdmitted===true)!==allowV2)return deny("Account or consent changed");
  if(result?.status!=="candidate-for-native-review"||result.uploadAuthorized!==false||result.applyAuthorized!==false||!Array.isArray(result.rows)||result.rows.length>1)return deny("Divergent or invalid nutrition records require review");
  if(!result.rows.length&&snapshots.some(s=>s.rows.length))return deny("Missing reconciliation candidate");
  for(const row of result.rows){
   if(!Array.isArray(row)||row.length!==2||row[0]!==key||!snapshots.some(s=>s.rows.some(original=>same(original,row))))throw Error("scope");
   validate(row[1]);
  }
  // Return counts and review status only, never meals, habits or a transport payload.
  return {status:"nutrition-reconciliation-reviewed",recordCount:result.rows.length,uploadAuthorized:false,applyAuthorized:false,releaseAdmission:false};
 }catch{return deny("Nutrition synchronization evidence unavailable");}
}
