// Private test adapter for the actual native Push-Up decision function.
 // No production runtime changes. Caller must supply the sealed native engine
 // and a civil-date resolver from the isolated device environment.
import {reviewMilestoneTransition} from "./milestone-transition-review.fixture.mjs";
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function makePushupReplay({decide,localDay,validState}={}){
 if([decide,localDay,validState].some(f=>typeof f!=="function"))throw Error("Native engine required");
 return ({key,prior,entry:r})=>{
  if(key!=="bfit-first-pushup-v1")return null;
  const s=JSON.parse(prior),day=localDay(r.date);
  // Exclude UI-specific overrides, changed setups, safety and active checks.
  if(!validState(s)||!s.profile||s.plan.paused||s.plan.recheck||s.plan.check||s.plan.practiceFinishedDay===day||s.resumeFields||s.draft!==null||s.plan.milestone||r.changed!==false||r.pain!=="no"||r.recovery!=="ready"||!equal(r.setup,s.profile)||!equal(r.targets,s.plan.targets)||r.singles!==0||!["easy","manageable"].includes(r.effort)||!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
  if(!Array.isArray(r.reps)||r.reps.length!==s.plan.targets.length||!r.reps.every(n=>Number.isInteger(n)&&n>=0&&n<=100))return null;
  const next=decide(structuredClone(s.plan),structuredClone(r));
  if(!next||next.paused||next.recheck)return null;
  s.history.push(r);s.profile=r.setup;s.plan=next;s.plan.practiceFinishedDay=day;s.draft=null;
  return validState(s)?JSON.stringify(s):null;
 };
}
export async function reviewPushupWithNativeEngine(input,engine){
 try{return await reviewMilestoneTransition({...input,key:"bfit-first-pushup-v1",replayNative:makePushupReplay(engine)});}
 catch{return {status:"review-required",uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};}
}
