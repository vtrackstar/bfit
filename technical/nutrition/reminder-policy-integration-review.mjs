// Diagnostic-only composition of existing reminder policy, consent and per-habit schedule.
// No permission request, clock issuer, claim, persistence, network or delivery.
import {checkFence} from "./reminder-consent-review.mjs";
import {scheduledPreference} from "./reminder-schedule-review.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,55}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({status:"review-required",reason,send:false,claimAuthorized:false,releaseAdmission:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function inspect(raw,policyDecision){
 const {context:c,control,schedules,policy,clock,habits}=raw??{};
 if(!c||!id(c.owner)||!id(c.tenant)||c.fictional!==true||c.reminderReviewAdmitted!==true||c.accountFenced!==false||c.deletionPending!==false||![c.sessionEpoch,c.accessGeneration,c.policyRevision,c.historyRevision,c.permissionRevision,c.habitRevision].every(rev)||!Array.isArray(habits)||habits.length>20||!Array.isArray(policy?.habits)||!clock||!rev(control?.generation)||!rev(schedules?.generation)||control.owner!==c.owner||schedules.owner!==c.owner)throw Error("authority");
 // Shared policy evaluates all categories, not a nutrition-only subset that would bypass global caps.
 if(clock.permission!==c.permission||clock.accountActive!==c.accountActive||clock.subscriptionActive!==c.subscriptionActive||!Array.isArray(clock.completedHabitIds))throw Error("context");
 const result=policyDecision(policy,clock);
 if(result?.send!==true||result.reason!=="eligible")throw Error("not due");
 const matching=policy.habits.filter(h=>h.id===result.habitId&&h.category==="nutrition");
 const practice=habits.filter(h=>h.id===result.habitId);
 if(matching.length!==1||practice.length!==1||practice[0].optIn!==true||practice[0].done!==false||clock.completedHabitIds.includes(result.habitId))throw Error("practice");
 const habit=practice[0];
 if(!scheduledPreference(schedules,c.owner,habit,clock.weekday,clock.localMinute,schedules.generation))throw Error("schedule");
 if(!checkFence(control,{owner:c.owner,generation:control.generation,habitId:habit.id},{...c,habitId:habit.id,habitActive:habit.active,habitOptIn:habit.optIn,habitDone:habit.done}).allowed)throw Error("consent");
 if(result.key!==clock.localDate+":"+habit.id||result.title!=="BFit reminder"||result.body!=="Take a moment for the routine you chose."||result.destination!=="habits")throw Error("payload");
 return {owner:c.owner,tenant:c.tenant,sessionEpoch:c.sessionEpoch,accessGeneration:c.accessGeneration,policyRevision:c.policyRevision,historyRevision:c.historyRevision,permissionRevision:c.permissionRevision,habitRevision:c.habitRevision,controlGeneration:control.generation,scheduleGeneration:schedules.generation,key:result.key,habitId:habit.id,timeZone:clock.timeZone,localDate:clock.localDate,localMinute:clock.localMinute,weekday:clock.weekday};
}
export async function reviewNutritionReminder({readCurrent,policyDecision}={}){
 try{
  if(typeof readCurrent!=="function"||typeof policyDecision!=="function")return deny("Existing reminder authority required");
  const first=structuredClone(await readCurrent()),binding=inspect(first,policyDecision);
  const second=structuredClone(await readCurrent());
  // Compare exact evidence as well as revisions, so changed bytes without a bumped revision cannot pass.
  if(!same(first,second)||!same(binding,inspect(second,policyDecision)))return deny("Reminder evidence changed");
  return {status:"eligible-for-shared-claim-review",send:false,claimAuthorized:false,releaseAdmission:false};
 }catch{return deny("Reminder unavailable or not due");}
}
