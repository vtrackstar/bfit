// Fictional advanced attempt bookkeeping; no storage, authorization or prescription logic.
function createAttemptContract(){
 const units={reps:"repetitions",load:"kg",assistance:"kg",distance:"m",run_in:"m",timed_zone:"m",elapsed:"s",rest:"s",hold:"s",contacts:"contacts",approach_steps:"steps",jump_mark:"m",rpe:"0-10",heart_rate:"bpm",wind:"m/s",strength_direct_set:"sets",hypertrophy_direct_set:"sets",isometric_set:"sets",braking_trial:"trials",planned_cut_count:"cuts",reactive_trial:"trials"};
 const countKinds={strength_direct_set:["strength"],hypertrophy_direct_set:["strength"],isometric_set:["isometric"],braking_trial:["agility"],planned_cut_count:["agility"],reactive_trial:["agility"]};
 const singleBout=new Set(["strength_direct_set","hypertrophy_direct_set","isometric_set","braking_trial","reactive_trial"]);
 const whole=new Set(["reps","contacts","approach_steps",...Object.keys(countKinds)]);
 const isId=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
 const statuses=new Set(["completed","partial","skipped","invalid"]);
 const contexts=new Set(["total","per-side","left","right","not-applicable"]);
 const kinds=new Set(["strength","sprint","endurance","jump","plyometric","mobility","isometric","throw","skill","circuit","agility","other"]);
 const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
 function checkAttempt(a,scope){
  if(!exact(scope,["tenant","subject"])||!isId(scope.tenant)||!isId(scope.subject))throw Error("invalid fixture scope");
  if(!exact(a,["id","tenant","subject","plan","revision","session","line","bout","kind","status","basis","protocol","metrics","supersedes"])||["id","tenant","subject","plan","session","line"].some(k=>!isId(a[k]))||a.tenant!==scope.tenant||a.subject!==scope.subject||!Number.isSafeInteger(a.revision)||a.revision<1||!Number.isSafeInteger(a.bout)||a.bout<1||!kinds.has(a.kind)||!statuses.has(a.status)||!contexts.has(a.basis)||!isId(a.protocol)||!Array.isArray(a.metrics)||a.metrics.length>Object.keys(units).length||(a.supersedes!==null&&!isId(a.supersedes)))throw Error("invalid attempt");
  const keys=new Set();
  for(const m of a.metrics){
   if(!exact(m,["key","value","unit"])||!Object.hasOwn(units,m.key)||keys.has(m.key)||m.unit!==units[m.key]||typeof m.value!=="number"||!Number.isFinite(m.value)||(m.key!=="wind"&&m.value<0)||(whole.has(m.key)&&!Number.isSafeInteger(m.value))||(m.key==="rpe"&&m.value>10))throw Error("invalid metric");
   if(Object.hasOwn(countKinds,m.key)&&(!countKinds[m.key].includes(a.kind)||!["completed","partial"].includes(a.status)||(singleBout.has(m.key)&&m.value>1)||m.value>10000))throw Error("invalid qualifying count");
   keys.add(m.key);
  }
  if(a.status==="skipped"&&a.metrics.length)throw Error("skipped is not measured work");
  if(a.status==="invalid"&&a.kind!=="jump"&&a.kind!=="throw"&&a.kind!=="sprint"&&a.kind!=="skill")throw Error("invalid attempt status");
  return true;
 }
 // Callers must supply the entire append-only history, not a filtered revision subset.
 function observationHeads(records,scope){
  if(!Array.isArray(records)||records.length>10000)throw Error("invalid record list");
  const byId=new Map(), child=new Set(), rootKeys=new Set(), heads=[];
  const key=a=>JSON.stringify([a.tenant,a.subject,a.plan,a.session,a.line,a.bout]);
  for(const a of records){checkAttempt(a,scope);if(byId.has(a.id))throw Error("duplicate observation");byId.set(a.id,a);}
  for(const a of records){
   if(a.supersedes===null){if(rootKeys.has(key(a)))throw Error("duplicate physical bout");rootKeys.add(key(a));continue;}
   const old=byId.get(a.supersedes);
   if(!old||child.has(old.id)||key(old)!==key(a)||a.revision!==old.revision||a.kind!==old.kind||a.protocol!==old.protocol)throw Error("correction conflict");
   child.add(old.id);
  }
  for(const a of records){
   const seen=new Set();let p=a;
   while(p.supersedes!==null){if(seen.has(p.id))throw Error("cyclic correction");seen.add(p.id);p=byId.get(p.supersedes);}
   if(!child.has(a.id))heads.push(a);
  }
  return heads.sort((a,b)=>a.id.localeCompare(b.id)).map(a=>({...a,metrics:a.metrics.map(m=>({...m}))}));
 }
 function metricValue(a,key){return a.metrics.find(m=>m.key===key)?.value??null;}
 function compare(a,b,key,scope){
  checkAttempt(a,scope);checkAttempt(b,scope);
  if(!Object.hasOwn(units,key)||a.status!=="completed"||b.status!=="completed"||a.kind!==b.kind||a.protocol!==b.protocol||a.basis!==b.basis)return null;
  const x=metricValue(a,key),y=metricValue(b,key);
  return x===null||y===null?null:y-x;
 }
 return {checkAttempt,observationHeads,metricValue,compare};
}
export const {checkAttempt,observationHeads,metricValue,compare}=createAttemptContract();
