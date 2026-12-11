// Candidate boundary for the existing common transactional authority, not a writer, account verifier or migration.
import {decision,decodeBundle} from "./nutrition-local-adapter.mjs";
const fail=code=>{throw Error(code)};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const operations={"diary":"diary","diary-with-library":"diary-library","habit":"habit","save-library":"library","favorite":"favorite"};
// Trusted context must be assembled by the existing authenticated/local identity authority.
// It is not an end-user request, and passing this check is not proof of identity.
function contextOwner(context){
 if(!context||context.nutritionEnabled!==true||context.namespaceAdmitted!==true||context.verified!==true||context.fresh!==true||context.deletionPending!==false||!id(context.owner)||context.actor!==context.owner)fail("nutrition-unavailable");
 return context.owner;
}
export function validateNutritionRow(key,value){
 const match=typeof key==="string"&&/^bfit-nutrition-v1:([A-Za-z0-9_-]{1,64})$/.exec(key);
 if(!match)fail("nutrition-key");
 return decodeBundle(value,match[1]);
}
// Read only the verified subject's row. Caller must supply an actual validated authority snapshot.
export function projectNutrition(snapshot,context){
 const owner=contextOwner(context);
 if(!snapshot||snapshot.schema!==1||snapshot.quarantined!==false||!rev(snapshot.revision)||!Array.isArray(snapshot.rows)||snapshot.rows.length>10000)fail("authority-unavailable");
 const key="bfit-nutrition-v1:"+owner;
 const rows=snapshot.rows.filter(r=>Array.isArray(r)&&r[0]===key);
 if(rows.length>1)fail("duplicate-nutrition");
 const bundle=rows.length?validateNutritionRow(key,rows[0][1]):null;
 if(bundle?.nutrition.schema===2&&context.favoriteSchemaAdmitted!==true)fail("favorite-schema-unavailable");
 return {sharedRevision:snapshot.revision,bundle};
}
// Constructs parameters for the existing mutateFixture(idb, params) or qualified successor.
// No raw meal, habit, owner, date, or library payload is put into the receipt action.
export function prepareNutritionMutation(context,request){
 const owner=contextOwner(context);
 if(!request||!rev(request.expectedRevision)||!rev(request.expectedBundleRevision)||!uuid(request.receiptId))fail("invalid-request");
 const initialize=request.initialize===true;
 if(initialize?(request.command!==undefined||request.expectedBundleRevision!==0):!request.command||!Object.hasOwn(operations,request.command.type))fail("invalid-command");
 if(!initialize&&request.command.type==="favorite"&&context.favoriteSchemaAdmitted!==true)fail("favorite-schema-unavailable");
 // The context supplies reviewed habit catalog and trusted local date, not the request.
 const decide=decision({owner,expectedBundleRevision:request.expectedBundleRevision,command:structuredClone(request.command),initialize,today:context.today,catalog:structuredClone(context.catalog??[]),foodRefs:structuredClone(context.foodRefs??[])});
 const key="bfit-nutrition-v1:"+owner,allowV2=context.favoriteSchemaAdmitted===true;
 const validateAdmitted=value=>{const b=validateNutritionRow(key,value);if(b.nutrition.schema===2&&!allowV2)fail("favorite-schema-unavailable");return b;};
 return {expectedRevision:request.expectedRevision,allowStaleSafety:false,receipt:{id:request.receiptId,action:"nutrition:"+ (initialize?"initialize":operations[request.command.type])},decide(storage){
  // Never expose other account, workout, receipt, or safety keys to the adapter.
  const scoped={getItem:k=>{if(k!==key)fail("out-of-scope");const value=storage.getItem(k);if(value!==null)validateAdmitted(value);return value;},setItem:(k,v)=>{if(k!==key)fail("out-of-scope");validateAdmitted(v);storage.setItem(k,v);}};
  try{
   const result=decide(scoped);
   // Do not propagate raw errors from storage or data into shared receipts/logs.
   return result.ok?{ok:true,bundleRevision:result.bundleRevision}:{ok:false,error:"Nutrition record not changed; review and try again",quarantine:result.quarantine===true};
  }catch{return {ok:false,error:"Nutrition record unavailable; review before retrying",quarantine:true};}
 }};
}
