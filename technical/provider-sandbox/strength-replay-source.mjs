// Pure source extraction from a caller-verified sealed guest package.
// No evaluation of an arbitrary request, page scripts, or browser globals.
// Only the explicit native decision/validation functions are retained.
import assert from "node:assert/strict";
export function buildStrengthReplayModule(read){
 // The sealed page and controller can retain different portions of the
 // native script. Inspect both verified files, select exactly one distinct
 // matching definition, and reject any ambiguous alternative.
 const unique=(candidates,label)=>{
  const found=[...new Set(candidates.filter(Boolean))];
  assert.equal(found.length,1,label);return found[0];
 };
 const lines=(sources,prefixes)=>prefixes.map(prefix=>unique(sources.flatMap(raw=>raw.split("\n").map(l=>l.trimStart()).filter(l=>l.startsWith(prefix))),prefix)).join("\n");
 const slice=(raw,start,end)=>{const i=raw.indexOf(start),j=raw.indexOf(end,i+1);assert(i>=0&&j>i&&raw.split(start).length===2,start);return raw.slice(i,j);};
 const sources=guide=>[read("milestones/"+guide+"/index.html"),read("milestones/"+guide+"/native-transaction-controller.js")];
 const push=sources("first-push-up"),pull=sources("first-pull-up");
 const validators=read("app/native-recovery-review.mjs");
 const pushValid=slice(validators,"const pushValid=(()=>{","return validState;})();").replace("const pushValid=(()=>{","");
 const pullValid=slice(validators,"const pullValid=(()=>{","return valid;})();").replace("const pullValid=(()=>{","");
 const decide=unique(push.flatMap(raw=>[...raw.matchAll(/^\s*function decide\(plan,r\)\{[\s\S]*?^\}\s*$/gm)].map(m=>m[0].trim())),"native push-up decide");
 const pushCore=pushValid+"\n"+decide;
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
