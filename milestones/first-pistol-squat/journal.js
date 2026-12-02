/* Private replay-based persistence candidate. No imported derived state is trusted.
 * Local-only, self-reported evidence. Not authentication or medical clearance.
 */
(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory(require("./adaptive-state.js"));else root.BFitPistolJournal=factory(root.BFitPistolState);})(typeof globalThis!=="undefined"?globalThis:this,function(S){
"use strict";
const FORMAT="bfit-pistol-journal-v1",KEY="bfit-first-pistol-squat-v1",MAX=5000,MAX_BYTES=4000000;
const error=message=>({ok:false,error:message});
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const canonical=x=>Array.isArray(x)?x.map(canonical):object(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const copy=x=>JSON.parse(JSON.stringify(x));
function plain(x,depth=0){
 if(depth>16)return false;
 if(x===null||typeof x==="boolean")return true;
 if(typeof x==="string")return x.length<=100000;
 if(typeof x==="number")return Number.isFinite(x);
 if(Array.isArray(x))return x.length<=MAX&&x.every(v=>plain(v,depth+1));
 return object(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x))&&Object.keys(x).length<=80&&Object.keys(x).every(k=>!["__proto__","prototype","constructor"].includes(k)&&plain(x[k],depth+1));
}
const sides=["left","right"];
const profileKeys=["id","frequency","mode","load","availableDays","existingDays","existingSets","equipment","legs"];
const legKeys=["pain","unsure","safeSupported","safeBilateral","safeWithOtherPaused","lowerUnsafe","cannotStand","safeBottom","safeExit","heel","wedgeHelps","freeLeg","balance","counterbalanceHelps","safeWithoutSupport","fullSupported","depth","currentIndependentControl","skillOnly","easySupportedVerified","easyBilateralVerified","targetAnkle","targetFreeLeg"];
const profileValid=p=>only(p,profileKeys)&&only(p.equipment,["support","seat","wedge","weight","wall"])&&only(p.legs,sides)&&sides.every(s=>only(p.legs[s],legKeys))&&Array.isArray(p.existingSets)&&p.existingSets.length<=500&&p.existingSets.every(r=>only(r,["id","exercise","day","side","removable","overlaps","allowUnusedOpposite"]));
const statusKeys=["pain","unsure","recovery","safeExit","safeSupported","safeWithOtherPaused","urgent","emergency"];
const status=x=>only(x,statusKeys)&&Object.keys(x).every(k=>k==="recovery"?["normal","unusual","unknown"].includes(x[k]):typeof x[k]==="boolean");
const both=x=>only(x,sides)&&sides.every(s=>status(x[s]));
const setup=x=>only(x,["exercise","side","support","depth","seatCm","wedgeCm","weightKg","freeLeg","tempoSeconds"]);
const read=x=>only(x,["full","minimal","flat","clear","up","freeKneeStraight","safeExit"]);
const confirmation=x=>only(x,["explicitChoice","token"])&&typeof x.token==="string"&&x.explicitChoice===true;
const schedule=x=>only(x,["availableDays","frequency","existingDays","existingSets","load","mode"])&&(!own(x,"existingSets")||Array.isArray(x.existingSets)&&x.existingSets.length<=500&&x.existingSets.every(r=>only(r,["id","exercise","day","side","removable","overlaps","allowUnusedOpposite"])));
const dateValid=(d,today)=>S.dateNumber(d)!==null&&S.dateNumber(today)!==null&&S.dateNumber(d)>=0&&S.dateNumber(d)<=S.dateNumber(today);
const methods={
 begin:{n:4,date:0,valid:a=>typeof a[1]==="string"&&both(a[2])&&only(a[3],["confirmReduced"])&&(!own(a[3],"confirmReduced")||typeof a[3].confirmReduced==="boolean")},
 logSet:{n:1,valid:a=>only(a[0],["setId","attempted","controlled","quality","pain","unsure","urgent","emergency","setup","readiness"])&&["pain","unsure","urgent","emergency"].every(k=>!own(a[0],k)||typeof a[0][k]==="boolean")&&(!own(a[0],"setup")||setup(a[0].setup))&&(!own(a[0],"readiness")||read(a[0].readiness))},
 finish:{n:2,valid:a=>both(a[0])&&only(a[1],["savePartial","forceIncomplete"])&&["savePartial","forceIncomplete"].every(k=>!own(a[1],k)||typeof a[1][k]==="boolean")},
 reportSafety:{n:3,date:0,valid:a=>Array.isArray(a[1])&&status(a[2])},
 resumeAfterReferral:{n:4,date:0,valid:a=>sides.includes(a[1])&&only(a[2],["consultedProfessional","returnConsistentWithAdvice","explicitChoice"])&&status(a[3])},
 startAttempt:{n:4,date:0,valid:a=>sides.includes(a[1])&&both(a[2])&&only(a[3],["explicitChoice","prepared","fixedSupportNearby","mode","slotId","setup","early","currentIndependentControl"])&&(!own(a[3],"setup")||setup(a[3].setup))},
 recordAttempt:{n:2,valid:a=>typeof a[0]==="string"&&only(a[1],["outcome","status","criteria"])&&both(a[1].status)&&(!own(a[1],"criteria")||only(a[1].criteria,S.MILESTONE_FIELDS))},
 chooseEasierAfterAttempt:{n:4,valid:a=>sides.includes(a[0])&&typeof a[1]==="string"&&status(a[2])&&a[3]===true},
 applyAdjustment:{n:5,date:0,valid:a=>sides.includes(a[1])&&only(a[2],["kind","target","round","exercise"])&&status(a[3])&&confirmation(a[4])},
 acknowledgeReview:{n:4,date:0,valid:a=>typeof a[1]==="string"&&typeof a[2]==="string"&&a[3]===true},
 resumeVoluntary:{n:3,date:0,valid:a=>both(a[1])&&a[2]===true},
 applySchedule:{n:3,date:0,valid:a=>schedule(a[1])&&confirmation(a[2])},
 startComparison:{n:4,date:0,valid:a=>sides.includes(a[1])&&both(a[2])&&only(a[3],["slotId","explicitChoice","prepared","smallChange","safeEntryExit","safeCandidate","safeFixedSupport","safeTwoFootExit","fullRangeControlled","safeWithoutSupport","secureWedge","stableSeat","setup","target"])&&setup(a[3].setup)},
 recordComparison:{n:3,valid:a=>typeof a[0]==="string"&&only(a[1],["setId","attempted","controlled","quality","pain","unsure","urgent","emergency","setup","readiness"])&&(!own(a[1],"setup")||setup(a[1].setup))&&(!own(a[1],"readiness")||read(a[1].readiness))&&both(a[2])},
 applyTransition:{n:5,date:0,valid:a=>sides.includes(a[1])&&typeof a[2]==="string"&&status(a[3])&&confirmation(a[4])},
 abandonCheck:{n:3,date:0,valid:a=>typeof a[1]==="string"&&a[2]===true},
 applyReassessment:{n:4,date:0,valid:a=>profileValid(a[1])&&both(a[2])&&confirmation(a[3])},
 startMicro:{n:3,date:0,valid:a=>both(a[1])&&a[2]===true},
 applySupportDose:{n:5,date:0,valid:a=>sides.includes(a[1])&&only(a[2],["kind","exercise","round","target"])&&status(a[3])&&confirmation(a[4])}
};
function invoke(st,ev,today){
 if(!only(ev,["method","args"])||!own(methods,ev.method)||!Array.isArray(ev.args))return error("Unknown recorded action.");
 const m=methods[ev.method],a=ev.args;
 if(a.length!==m.n||!m.valid(a)||m.date!==undefined&&!dateValid(a[m.date],today))return error("Invalid action fields or local date.");
 const pairIndices={resumeAfterReferral:3,chooseEasierAfterAttempt:2,applyAdjustment:3,applyTransition:3,applySupportDose:3};
 const bothIndices={applyReassessment:2,resumeVoluntary:1,startMicro:1};
 let reports=null,day=null;
 if(own(pairIndices,ev.method)){const side=ev.method==="chooseEasierAfterAttempt"?a[0]:a[1];reports={[side]:a[pairIndices[ev.method]]};day=ev.method==="chooseEasierAfterAttempt"?st.activeSession?.date:a[0];}
 if(own(bothIndices,ev.method)){reports=a[bothIndices[ev.method]];day=a[0];}
 if(reports&&day){const affected=sides.filter(s=>reports[s]&&["pain","unsure","urgent","emergency"].some(k=>reports[s][k]===true));if(affected.length){const feedback=Object.fromEntries(["pain","unsure","urgent","emergency"].map(k=>[k,affected.some(s=>reports[s][k]===true)]));return S.reportSafety(st,day,affected,feedback);}}
 const q=S[ev.method](st,...a);
 return q&&q.ok&&q.state?q:error(q?.error||"Action did not produce valid state.");
}
function replay(j,today){
 try{
 if(!plain(j)||!only(j,["format","initialProfile","actions"])||j.format!==FORMAT||!profileValid(j.initialProfile)||!Array.isArray(j.actions)||j.actions.length>MAX||JSON.stringify(j).length>MAX_BYTES||!dateValid(today,today))return error("Invalid or unsupported backup format.");
 let q=S.create(copy(j.initialProfile));if(!q.ok)return error(q.error);
 let st=q.state;
 for(let i=0;i<j.actions.length;i++){q=invoke(st,j.actions[i],today);if(!q.ok)return error("Action "+(i+1)+": "+q.error);st=q.state;}
 return {ok:true,journal:copy(j),state:st};
 }catch(e){return error("Invalid backup data.");}
}
function create(profile,today){return replay({format:FORMAT,initialProfile:profile,actions:[]},today);}
function dispatch(j,method,args,today){
 const base=replay(j,today);if(!base.ok)return base;
 const ev={method,args};
 if(!plain(ev))return error("Invalid action.");
 let q;try{q=invoke(base.state,ev,today);}catch(e){return error("Invalid action.");}
 if(!q.ok)return q;
 const next={...base.journal,actions:[...base.journal.actions,copy(ev)]};
 if(next.actions.length>MAX||JSON.stringify(next).length>MAX_BYTES)return error("Local record limit reached; export your existing record before continuing.");
 return {...q,journal:next};
}
function encode(j,today){const q=replay(j,today);return q.ok?{ok:true,text:JSON.stringify(q.journal)}:q;}
function decode(raw,today){
 if(typeof raw!=="string"||raw.length>MAX_BYTES)return error("Invalid backup size.");
 try{return replay(JSON.parse(raw),today);}catch(e){return error("Could not read backup JSON.");}
}
function previewRestore(current,raw,today){
 const incoming=decode(raw,today);if(!incoming.ok)return incoming;
 if(current!==null){
  const existing=replay(current,today);if(!existing.ok)return existing;
  if(!equal(current.initialProfile,incoming.journal.initialProfile)||current.actions.length>incoming.journal.actions.length||!current.actions.every((x,i)=>equal(x,incoming.journal.actions[i])))return error("This backup would replace or roll back existing records. Keep your current data and export both records for review.");
 }
 return {ok:true,token:JSON.stringify([current,incoming.journal,today]),journal:incoming.journal,state:incoming.state,summary:{workouts:incoming.state.history.length,checks:incoming.state.dailyChecks.length,referrals:Object.fromEntries(sides.map(s=>[s,incoming.state.legProgress[s].referralRequired])),achievements:Object.fromEntries(sides.map(s=>[s,!!incoming.state.achievements[s]]))}};
}
function confirmRestore(current,raw,today,confirm){
 const p=previewRestore(current,raw,today);
 if(!p.ok||!confirm||confirm.explicitChoice!==true||confirm.token!==p.token)return error(p.error||"Review the backup and confirm the exact current and incoming records.");
 return p;
}
// Adapter deliberately requires a real exclusive lock supplied by the browser host.
// If absent, use in-memory mode and backup; never claim persistence succeeded.
function storageAdapter(storage,exclusive){
 const read=today=>{try{const raw=storage.getItem(KEY);return raw===null?{ok:true,journal:null,state:null}:decode(raw,today);}catch(e){return error("Local storage unavailable.");}};
 async function commit(expected,next,today){
  if(typeof exclusive!=="function")return error("Exclusive storage access unavailable; keep an in-memory backup.");
  try{return await exclusive(KEY,()=>{
   const current=read(today);if(!current.ok)return current;
   if(!equal(current.journal,expected))return error("Saved records changed in another session. Reopen the latest record before saving.");
   const incoming=encode(next,today);if(!incoming.ok)return incoming;
   const p=previewRestore(current.journal,incoming.text,today);if(!p.ok)return p;
   try{storage.setItem(KEY,incoming.text);const check=read(today);if(!check.ok||!equal(check.journal,next))return error("Save could not be verified.");return {ok:true,journal:check.journal,state:check.state};}catch(e){return error("Save unavailable; keep your in-memory record and export a backup.");}
  });}catch(e){return error("Exclusive storage access unavailable.");}
 }
 return {read,commit};
}
return Object.freeze({FORMAT,KEY,create,replay,dispatch,encode,decode,previewRestore,confirmRestore,storageAdapter});
});
