// Pure source extraction from a caller-verified sealed guest package.
// No evaluation of an arbitrary request, page scripts, or browser globals.
// Only the explicit native decision/validation functions are retained.
import assert from "node:assert/strict";
export function buildStrengthReplayModule(read){
 const lines=(raw,prefixes)=>prefixes.map(prefix=>{
  const a=raw.split("\n").filter(l=>l.startsWith(prefix));assert.equal(a.length,1,prefix);return a[0];
 }).join("\n");
 const slice=(raw,start,end)=>{const i=raw.indexOf(start),j=raw.indexOf(end,i+1);assert(i>=0&&j>i&&raw.split(start).length===2,start);return raw.slice(i,j);};
 // The assembly pipeline moves workout scripts from source HTML into the
 // sealed native-transaction-controller.js files. Do not extract from the
 // page shell. The existing generated recovery module retains the original
 // pure validation declarations, including the exact native method constants.
 const push=read("milestones/first-push-up/native-transaction-controller.js"),pull=read("milestones/first-pull-up/native-transaction-controller.js");
 const validators=read("app/native-recovery-review.mjs");
 const pushValid=slice(validators,"const pushValid=(()=>{","return validState;})();").replace("const pushValid=(()=>{","");
 const pullValid=slice(validators,"const pullValid=(()=>{","return valid;})();").replace("const pullValid=(()=>{","");
 const pushCore=pushValid+"\n"+slice(push,"function decide(plan,r){","function validState(");
 const pullCore=pullValid+"\n"+lines(pull,["function workoutPlan(","function advance("]);
 return `// Generated native strength replay; independent diagnostic only.
const push=(()=>{\n${pushCore}\nreturn {validState,decide};})();
const pull=(()=>{\n${pullCore}\nreturn {valid,workoutPlan,advance};})();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
export function replayStrength(key,prior,r,now){
 try{
  if(!Number.isSafeInteger(now)||!r||r.changed!==false||r.pain!=="no"||r.recovery!=="ready"||r.date!==new Date(now).toISOString())return null;
  const a=JSON.parse(prior);
  if(!Array.isArray(a.history)||a.history.length===0||Date.parse(a.history.at(-1).date)>=Date.parse(r.date)||day(new Date(a.history.at(-1).date))===day(new Date(now)))return null;
  if(key==="bfit-first-pushup-v1"){
   if(!push.validState(a)||!a.profile||a.plan.paused||a.plan.recheck||a.plan.practiceFinishedDay===day(new Date(now))||a.draft||a.resumeFields||!same(r.targets,a.plan.targets)||!same(r.setup,a.profile))return null;
   const next=push.decide(structuredClone(a.plan),structuredClone(r));
   if(next.paused||next.recheck)return null;
   a.entriesUpdatedAt=r.date;delete a.resumeFields;a.history.push(r);a.profile=r.setup;a.plan=next;a.plan.practiceFinishedDay=day(new Date(now));a.draft=null;
   return push.validState(a)?JSON.stringify(a):null;
  }
  if(key==="bfit-first-pullup-v1"){
   if(!pull.valid(a)||!a.profile||a.paused||a.recheck||!same(pull.workoutPlan(a).targets,r.targets)||!same(a.profile,r.profile))return null;
   if(r.bridge!=="skip")a.bridge=r.bridge;
   a.history.push(r);pull.advance(a,r);delete a.drafts.workout;
   return pull.valid(a)&&!a.paused&&!a.recheck?JSON.stringify(a):null;
  }
  return null;
 }catch{return null;}
}
`;
}
