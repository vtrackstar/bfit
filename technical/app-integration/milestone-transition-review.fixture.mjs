// Diagnostic-only milestone transition boundary. Native recovery validation
// checks shape; it does not prove the resulting prescription was derived by
// the original workout engine. An independent replay adapter is required.
const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const deny=reason=>({status:"review-required",reason,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false});
export async function reviewMilestoneTransition({key,prior,next,replayNative,fictional=false}={}){
 try{
  if(fictional!==true||!keys.has(key)||typeof replayNative!=="function"||typeof prior!=="string"||typeof next!=="string"||prior.length+next.length>8000000)return deny("Independent native transition review required");
  const a=JSON.parse(prior),b=JSON.parse(next);
  if(!obj(a)||!obj(b))return deny("Invalid native record");
  if(key==="bfit-first-pistol-squat-v1"){
   if(a.format!=="bfit-pistol-journal-v1"||b.format!==a.format||!equal(a.initialProfile,b.initialProfile)||!Array.isArray(a.actions)||!Array.isArray(b.actions)||b.actions.length<=a.actions.length||b.actions.length>5000||!equal(a.actions,b.actions.slice(0,a.actions.length)))return deny("Exact journal prefix required");
   const actions=b.actions.slice(a.actions.length);
   if(actions.length<3||actions.length>22||actions[0]?.method!=="begin"||actions.at(-1)?.method!=="finish"||actions.slice(1,-1).some(v=>v?.method!=="logSet"))return deny("One complete native workout required");
   const replay=await replayNative({key,prior,actions:structuredClone(actions)});
   if(typeof replay!=="string"||!equal(JSON.parse(replay),b))return deny("Native journal replay mismatch");
   return {status:"milestone-transition-reviewed",key,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
  }
  const five=key==="bfit-first-5k-dev-v1",h=five?a.state?.history:a.history,j=five?b.state?.history:b.history;
  if(!Array.isArray(h)||!Array.isArray(j)||j.length!==h.length+1||!equal(h,j.slice(0,-1)))return deny("One new workout and exact prior history required");
  const entry=j.at(-1);
  if(!obj(entry))return deny("Workout record required");
  if(five&&Object.hasOwn(entry,"day")){
   if(!Number.isSafeInteger(entry.day)||entry.day<0||h.length&&(!Number.isSafeInteger(h.at(-1).day)||entry.day<=h.at(-1).day)||entry.check?.recovery!=="normal"||entry.check?.symptoms!=="none"||typeof entry.completed!=="boolean")return deny("Running chronology or recovery requires review");
  }else if(typeof entry.date!=="string"||!Number.isFinite(Date.parse(entry.date)))return deny("Workout date required");
  if(five){if(a.pending||a.active||b.pending||b.active)return deny("Running recovery or active attempt requires review");}
  else if(entry.pain!=="no"||entry.changed!==false||entry.recovery!=="ready")return deny("Workout requires separate safety or recovery review");
  // The trusted fixture adapter must independently derive the entire next
  // record from the prior record and observed workout, not echo the candidate.
  const replay=await replayNative({key,prior,entry:structuredClone(entry)});
  if(typeof replay!=="string"||!equal(JSON.parse(replay),b))return deny("Native prescription replay mismatch");
  return {status:"milestone-transition-reviewed",key,uploadAuthorized:false,applyAuthorized:false,trainingAuthorized:false,releaseAdmission:false};
 }catch{return deny("Invalid or unavailable native transition evidence");}
}
