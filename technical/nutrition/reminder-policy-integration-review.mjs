// Diagnostic-only composition of existing reminder policy, consent and per-habit schedule.
// No permission request, clock issuer, claim, persistence, network or delivery.
import {checkFence} from "./reminder-consent-review.mjs";
import {scheduledPreference} from "./reminder-schedule-review.mjs";
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,55}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const deny=reason=>({status:"review-required",reason,send:false,claimAuthorized:false,releaseAdmission:false});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Derive civil time from a trusted, whole UTC minute. Never infer the zone from
// a device locale or reconstruct an instant from an ambiguous local wall time.
export function reminderCivilMinute(epochMinute,timeZone){
 if(!Number.isSafeInteger(epochMinute)||epochMinute<0||epochMinute>=Date.UTC(2100,0,1)/60000||typeof timeZone!=="string"||timeZone.length>100||!(timeZone==="UTC"||/^[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)+$/.test(timeZone)))throw Error("clock");
 const instant=new Date(epochMinute*60000);
 const format=new Intl.DateTimeFormat("en-US",{timeZone,calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const p=Object.fromEntries(format.formatToParts(instant).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
 const localDate=p.year.padStart(4,"0")+"-"+p.month+"-"+p.day;
 const weekday=new Date(localDate+"T00:00:00Z").getUTCDay(),localMinute=Number(p.hour)*60+Number(p.minute);
 if(!Number.isInteger(weekday)||!Number.isInteger(localMinute)||localMinute<0||localMinute>=1440)throw Error("clock");
 return {localDate,weekday,localMinute};
}
function checkClock(clock,policy,c){
 if(clock.timeVerified!==true||clock.historyVerified!==true||clock.timeZone!==policy.timeZone||clock.historyTimeZone!==clock.timeZone||clock.historyZoneRevision!==c.timeZoneRevision||!rev(c.timeZoneRevision)||clock.zoneHistoryReconciled!==true)throw Error("clock evidence");
 const derived=reminderCivilMinute(clock.epochMinute,clock.timeZone);
 if(Object.keys(derived).some(k=>derived[k]!==clock[k]))throw Error("civil clock mismatch");
 // Claim history must be complete for the current local date and all categories.
 // This is consistency checking, not proof of a durable atomic claim.
 const validClaim=k=>{
  if(typeof k!=="string"||!/^\d{4}-\d{2}-\d{2}:[A-Za-z0-9_-]{1,64}$/.test(k))return false;
  const date=k.slice(0,10),day=new Date(date+"T00:00:00Z");
  return Number.isFinite(+day)&&day.toISOString().slice(0,10)===date;
 };
 if(!Array.isArray(clock.claimedKeys)||clock.claimedKeys.length>10000||new Set(clock.claimedKeys).size!==clock.claimedKeys.length||!clock.claimedKeys.every(validClaim))throw Error("history");
 if(!rev(clock.claimedToday)||clock.claimedKeys.filter(k=>k.startsWith(clock.localDate+":")).length!==clock.claimedToday)throw Error("history count");
 if(!Array.isArray(clock.completedHabitIds)||clock.completedHabitIds.length>20||new Set(clock.completedHabitIds).size!==clock.completedHabitIds.length||!clock.completedHabitIds.every(k=>typeof k==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(k)))throw Error("completion evidence");
}
function inspect(raw,policyDecision){
 const {context:c,control,schedules,policy,clock,habits}=raw??{};
 if(!c||!id(c.owner)||!id(c.tenant)||c.fictional!==true||c.reminderReviewAdmitted!==true||c.accountFenced!==false||c.deletionPending!==false||![c.sessionEpoch,c.accessGeneration,c.policyRevision,c.historyRevision,c.permissionRevision,c.habitRevision].every(rev)||!Array.isArray(habits)||habits.length>20||!Array.isArray(policy?.habits)||!clock||!rev(control?.generation)||!rev(schedules?.generation)||control.owner!==c.owner||schedules.owner!==c.owner)throw Error("authority");
 // Shared policy evaluates all categories, not a nutrition-only subset that would bypass global caps.
 if(clock.permission!==c.permission||clock.accountActive!==c.accountActive||clock.subscriptionActive!==c.subscriptionActive||!Array.isArray(clock.completedHabitIds))throw Error("context");
 checkClock(clock,policy,c);
 const result=policyDecision(policy,clock);
 if(result?.send!==true||result.reason!=="eligible")throw Error("not due");
 const matching=policy.habits.filter(h=>h.id===result.habitId&&h.category==="nutrition");
 const practice=habits.filter(h=>h.id===result.habitId);
 if(matching.length!==1||practice.length!==1||practice[0].optIn!==true||practice[0].done!==false||clock.completedHabitIds.includes(result.habitId))throw Error("practice");
 const habit=practice[0];
 if(!scheduledPreference(schedules,c.owner,habit,clock.weekday,clock.localMinute,schedules.generation))throw Error("schedule");
 if(!checkFence(control,{owner:c.owner,generation:control.generation,habitId:habit.id},{...c,habitId:habit.id,habitActive:habit.active,habitOptIn:habit.optIn,habitDone:habit.done}).allowed)throw Error("consent");
 if(result.key!==clock.localDate+":"+habit.id||result.title!=="BFit reminder"||result.body!=="Take a moment for the routine you chose."||result.destination!=="habits")throw Error("payload");
 return {owner:c.owner,tenant:c.tenant,sessionEpoch:c.sessionEpoch,accessGeneration:c.accessGeneration,policyRevision:c.policyRevision,historyRevision:c.historyRevision,permissionRevision:c.permissionRevision,habitRevision:c.habitRevision,timeZoneRevision:c.timeZoneRevision,epochMinute:clock.epochMinute,controlGeneration:control.generation,scheduleGeneration:schedules.generation,key:result.key,habitId:habit.id,timeZone:clock.timeZone,localDate:clock.localDate,localMinute:clock.localMinute,weekday:clock.weekday};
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
