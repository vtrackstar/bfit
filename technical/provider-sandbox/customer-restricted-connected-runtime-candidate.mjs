// Exact restricted trial composition, not a production customer runtime.
// Do not arm for real training records. The host must verify the designated
// account is disposable and obtain explicit candidate-bound authorization.
// A cold isolate loses a pending review; fail closed and start a fresh review.
import {createCustomerRuntime} from "./customer-runtime-composition.mjs";
import {createCustomerEdgeTransactions} from "./customer-edge-transaction-candidate.mjs";
import {createDisposableMixedReview} from "./customer-disposable-mixed-review-candidate.mjs";
import {createCustomerProxyReceiver} from "./customer-proxy-receiver.mjs";
import {reviewCustomerNativeSource} from "./customer-native-source-subset-review.mjs";
import {createMixedLinkReview} from "./customer-mixed-link-review.mjs";
import {mixedGuestSourceDigest} from "./customer-mixed-guest-source-review.mjs";
import {reviewMilestoneTransition} from "../app-integration/milestone-transition-review.fixture.mjs";
import {strict} from "./customer-edge-native-replay.mjs";
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const hold=()=>new Response(JSON.stringify({status:"review-required",releaseAdmission:false}),{status:503,headers:{"content-type":"application/json","cache-control":"private, no-store","referrer-policy":"no-referrer","x-content-type-options":"nosniff"}});
const allowed=new Set(["inspect","enable-sync","pause","resume","request-deletion","review-mixed-initial","mixed-initial-link","mixed-initial-receipt","current-mixed-initial-head","review-mixed-diary","mixed-diary-add","mixed-diary-receipt","current-mixed-diary-head","review-mixed-family","mixed-family-add","mixed-family-receipt","current-mixed-family-head","review-mixed-workout","mixed-workout-edit","mixed-workout-receipt","current-mixed-workout-head","mixed-diary-pull","mixed-family-pull","mixed-workout-pull","journal-read","journal-append","mixed-journal-export-preview","mixed-journal-export"]);
export function createRestrictedConnectedRuntime({enabled=false,scope,admitTrial,trialApprovalDigest,secret,connectLane,key,flowKey,publishableKey,fetcher=fetch,createRequestSnapshotReview,validateNutritionRow,transition,replayStrength,replayWorkspace,clock=Date.now}={}){
 if(enabled!==true)return async()=>hold();
 if(typeof trialApprovalDigest!=="string"||!/^[a-f0-9]{64}$/.test(trialApprovalDigest)||!uuid(scope?.subject)||!uuid(scope?.account)||scope.subject===scope.account||typeof scope.email!=="string"||scope.email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(scope.email)||scope.disposable!==true||![admitTrial,connectLane,fetcher,createRequestSnapshotReview,validateNutritionRow,transition,replayStrength,replayWorkspace,clock].every(f=>typeof f==="function"))throw Error("restricted trial configuration");
 scope=Object.freeze({...scope});
 const admitted=async()=>await admitTrial(scope)===true;
 const own=async({subject,account})=>subject===scope.subject&&account===scope.account&&await admitted();
 const reader=createCustomerEdgeTransactions({enabled:true,connectLane,trialApprovalDigest,mixedInitialReadEnabled:true});
 const reviewDiary=(before,owner,entry)=>transition(before,owner,before.revision,{type:"diary",action:{type:"add",entry}});
 const strength=async({key,prior,next,at})=>{
  if(!["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(key))return null;
  let derived;
  const reviewed=await reviewMilestoneTransition({key,prior,next,fictional:true,replayNative:async({prior,entry})=>{derived=await replayStrength(key,prior,entry,at);return derived;}});
  return reviewed.status==="milestone-transition-reviewed"&&derived===next?{key,raw:derived}:null;
 };
 const review=createDisposableMixedReview({enabled:true,readBase:c=>reader.mixedReviewBase(c),allowDisposable:own,clock,
  makeReviewOptions:async({at})=>({reviewNative:createRequestSnapshotReview(at).reviewNative,validateNutrition:validateNutritionRow,replayDiary:reviewDiary,createMixedLinkReview,reviewCustomerNativeSource,mixedGuestSourceDigest,
   reviewStrength:async t=>!!await strength({key:t.key,prior:new Map(strict(t.priorRaw)).get(t.key),next:new Map(strict(t.nextRaw)).get(t.key),at})})});
 const runtime=createCustomerRuntime({enabled:true,connectLane,trialApprovalDigest,key,flowKey,publishableKey,fetcher,admit:admitted,admitSubject:async subject=>subject===scope.subject&&await admitted(),admitAccount:own,
  admitEmail:async(email,kind)=>kind==="established-sign-in"&&email.toLowerCase()===scope.email.toLowerCase()&&await admitted(),admitServiceOperation:async op=>allowed.has(op)&&await admitted(),
  allowFirstEnrollment:false,allowProviderCreation:false,allowAccountExport:false,allowHistoryHead:false,
  allowTrainingWrites:true,allowTrainingConfirmation:true,allowReceiptRecovery:true,allowMixedInitialRecovery:true,readMixedOriginFromHistory:true,
  allowMixedLink:true,reviewMixedLink:review,allowMixedDiary:true,reviewMixedDiary:review,allowMixedFamily:true,reviewMixedFamily:review,allowMixedWorkout:true,reviewMixedWorkout:review,
  allowJournal:true,replayWorkspace,allowCombinedExport:true,allowFamilyPull:true,allowDiaryPull:true,allowWorkoutPull:true,
  reviewNative:async(subject,body)=>reviewCustomerNativeSource({subject,snapshot:strict(body),reviewNative:createRequestSnapshotReview(clock()).reviewNative}),reviewTransition:async()=>false,
  replayWorkoutPull:args=>strength({...args,at:clock()}),
  replayDiaryPull:async({subject,prior,next})=>{const k="bfit-nutrition-v1:"+subject,before=validateNutritionRow(k,prior),after=validateNutritionRow(k,next),entry=after.nutrition.diary.entries.at(-1);return JSON.stringify(await reviewDiary(before,subject,entry))===next?entry:null;}});
 const receiver=createCustomerProxyReceiver({enabled:true,secret,runtime});
 return async req=>{try{return await admitted()?await receiver(req):hold();}catch{return hold();}};
}
