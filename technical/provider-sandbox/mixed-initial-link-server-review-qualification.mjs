import assert from "node:assert/strict";
import {createMixedInitialLinkServerReviewer} from "./mixed-initial-link-server-review.mjs";

const subject="11111111-1111-4111-8111-111111111111";
const account="22222222-2222-4222-8222-222222222222";
const session="33333333-3333-4333-8333-333333333333";
const requestId="44444444-4444-4444-8444-444444444444";
const owner="device-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const foodKey="bfit-nutrition-v1:"+owner;
const targetKey="bfit-nutrition-v1:"+subject;
const keys=["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"];
const nativeRows=[[keys[0],"{\"history\":[]}"],[keys[1],"{\"history\":[]}"]];
const food={schema:1,owner,revision:1,nutrition:{schema:2,owner,diary:{revision:0,entries:[]}},habits:{}};
const foodRaw=JSON.stringify(food);
const baseline=["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"})];
const receiptId="55555555-5555-4555-8555-555555555555";
const receipt=["bfit-fixture-receipt:"+receiptId,JSON.stringify({id:receiptId,action:"initial",revision:2})];
const source={schema:1,revision:4,quarantined:false,rows:[...nativeRows,[foodKey,foodRaw],baseline,receipt].sort(([a],[b])=>a<b?-1:a>b?1:0)};
const sourceJson=JSON.stringify(source);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const sourceDigest=await hash(sourceJson);
const control={lifecycle:"active",enabled:true,identityRevision:2,consentRevision:3,epoch:4};
const destination={subject,account,verified:true,fresh:true,history:"verified-empty",revision:0,rows:[]};
let destinationReads=0;
const dependencies={
 nativeKeys:keys,
 reviewNativeSource:async({subject:s,snapshot})=>{
  if(s!==subject||snapshot.rows.some(([k])=>!keys.includes(k)&&k!=="bfit-fixture-cutover-baseline-v1"&&!k.startsWith("bfit-fixture-receipt:")))return {status:"review-required"};
  const rows=snapshot.rows.filter(([k])=>keys.includes(k));
  const nextRaw=JSON.stringify(rows);
  const sourceRaw=JSON.stringify({schema:1,revision:snapshot.revision,quarantined:false,rows:snapshot.rows});
  return {status:"source-subset-reviewed",subject:s,sourceRevision:snapshot.revision,sourceDigest:await hash(sourceRaw),nextRaw,nextDigest:await hash(nextRaw),recordCount:rows.length,retainedLocal:{baseline:1,receipts:1},uploadAuthorized:false,restoreAuthorized:false,releaseAdmission:false};
 },
 validateNutrition:async(key,raw)=>{
  const value=JSON.parse(raw);
  if(!key.startsWith("bfit-nutrition-v1:")||JSON.stringify(value)!==raw||
     Object.keys(value).sort().join(",")!=="habits,nutrition,owner,revision,schema"||
     value.schema!==1||value.owner!==key.slice("bfit-nutrition-v1:".length)||
     !Number.isSafeInteger(value.revision)||value.revision<0||
     !value.nutrition||value.nutrition.schema!==2||value.nutrition.owner!==value.owner||
     !value.nutrition.diary||!Array.isArray(value.nutrition.diary.entries)||
     !value.habits||typeof value.habits!=="object"||Array.isArray(value.habits))return null;
  return value;
 },
 readDestination:async()=>{destinationReads++;return structuredClone(destination);}
};
const reviewer=createMixedInitialLinkServerReviewer(dependencies);
const input={subject,session,claims:{sub:subject,session_id:session,is_anonymous:false},control,
 request:{operation:"review-mixed-initial",account,request:requestId,sourceRevision:4,sourceDigest,explicitTraining:true,explicitNutrition:true,source:sourceJson}};
let checks=0;
const pass=(v,label)=>{assert.equal(!!v,true,label);checks++;};
const result=await reviewer(input);
pass(result.status==="mixed-link-evidence-reviewed","valid source reviewed");
pass(result.uploadAuthorized===false&&result.restoreAuthorized===false&&result.applyAuthorized===false&&result.releaseAdmission===false,"review grants no authority");
pass(result.request===requestId&&result.binding.subject===subject&&result.binding.account===account,"binding is session/account scoped");
pass(result.binding.controlRevision===2&&result.binding.consentGeneration===3&&result.binding.sessionEpoch===4,"current control epochs bound");
pass(result.binding.sourceRevision===4&&result.binding.sourceDigest===sourceDigest,"source revision and digest bound");
pass(result.workoutRecords===2&&result.nutritionRecords===1&&result.retainedLocal.baseline===1&&result.retainedLocal.receipts===1,"all source rows accounted for");
const reviewed=JSON.parse(result.reviewedRows);
pass(reviewed.length===3&&reviewed.some(([k])=>k===targetKey)&&!reviewed.some(([k])=>k===foodKey),"nutrition row rekeyed to authenticated subject");
pass(reviewed.find(([k])=>k===targetKey)[1]===JSON.stringify({...food,owner:subject,nutrition:{...food.nutrition,owner:subject}}),"nutrition values preserved byte-semantically");
pass(result.nextDigest===await hash(result.reviewedRows),"destination digest binds reviewed rows");
pass(destinationReads===2,"destination emptiness checked before and after review");

const denied=async(change,label)=>{const v=await reviewer(change(input));pass(v.status==="review-required"&&v.uploadAuthorized===false&&v.releaseAdmission===false,label);};
await denied(x=>({...x,request:{...x.request,sourceDigest:"0".repeat(64)}}),"wrong source digest held");
await denied(x=>({...x,request:{...x.request,sourceRevision:3}}),"wrong source revision held");
await denied(x=>({...x,request:{...x.request,explicitNutrition:false}}),"missing nutrition consent held");
await denied(x=>({...x,claims:{...x.claims,sub:account}}),"subject mismatch held");
await denied(x=>({...x,request:{...x.request,account:subject}}),"same subject and account held");
await denied(x=>({...x,control:{...x.control,enabled:false}}),"sync disabled held");
await denied(x=>({...x,control:{...x.control,lifecycle:"paused"}}),"paused account held");
await denied(x=>({...x,control:{...x.control,epoch:0}}),"invalid session epoch held");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,quarantined:true})}}),"quarantined source held");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:[...source.rows,["unknown-row","{}"]].sort(([a],[b])=>a<b?-1:a>b?1:0)})}}),"unknown row not dropped");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:[...source.rows,["bfit-safety-hold:x","{}"]].sort(([a],[b])=>a<b?-1:a>b?1:0)})}}),"safety row not dropped");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:[...source.rows.filter(([k])=>k!==foodKey)]})}}),"missing nutrition row held");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:[...source.rows,[foodKey,"{}"]].sort(([a],[b])=>a<b?-1:a>b?1:0)})}}),"duplicate nutrition key held");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:source.rows.map(([k,v])=>k===foodKey?[k,JSON.stringify({...food,owner:subject})]:[k,v])})}}),"source nutrition owner mismatch held");
await denied(x=>({...x,request:{...x.request,source:JSON.stringify({...source,rows:source.rows.map(([k,v])=>k===foodKey?[k,JSON.stringify({...food,extra:true})]:[k,v])})}}),"nutrition normalisation drift held");
await denied(x=>({...x,request:{...x.request,source:sourceJson+" "}}),"noncanonical source JSON held");

const nonempty={...dependencies,readDestination:async()=>({...destination,history:"present",revision:1})};
const heldDestination=await createMixedInitialLinkServerReviewer(nonempty)(input);
pass(heldDestination.status==="review-required","existing destination never overwritten");
const stale={...dependencies,readDestination:async()=>{destinationReads++;return destinationReads%2?destination:{...destination,revision:1,history:"present"};}};
const heldStale=await createMixedInitialLinkServerReviewer(stale)(input);
pass(heldStale.status==="review-required","destination race held");
const badReviewer=createMixedInitialLinkServerReviewer({...dependencies,reviewNativeSource:async()=>({status:"review-required"})});
pass((await badReviewer(input)).status==="review-required","native semantic review failure held");
const badNutrition=createMixedInitialLinkServerReviewer({...dependencies,validateNutrition:async()=>null});
pass((await badNutrition(input)).status==="review-required","nutrition validation failure held");
assert.throws(()=>createMixedInitialLinkServerReviewer({...dependencies,nativeKeys:keys.slice(1)}));
checks++;


console.log(JSON.stringify({checks,status:"PASS",scope:"server-side initial-link semantic review only; no database write, upload, restore or release admission"}));
assert.equal(checks,31);
