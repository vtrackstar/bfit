// Read-only, conservative migration review. Never normalizes or authorizes training.
import {movements} from "../guides/build-your-mobility/engine.mjs";
import {appRestore,validProfile} from "../guides/conditioning/app-state.mjs";
const obj=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const one=(v,values)=>values.includes(v);
const text=v=>typeof v==="string"&&v.length<=100000;
const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const bool=v=>typeof v==="boolean";
const optional=(v,test)=>v===undefined||test(v);
const assert=(v)=>{if(!v)throw Error("Record requires manual review");};
const names=new Map([["bfit-glutes-v1","Build Your Glutes"],["bfit-mobility-draft-v1","Build Your Mobility"],["bfit.conditioning.public.v1","Build Your Conditioning"],["bfit-50plus-v1","Keep Moving 50+"],["bfit-weekend-warrior-v1","Weekend Warrior"]]);
const dayNames=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function review(key,v){
 assert(obj(v)||key==="bfit-mobility-draft-v1"&&Array.isArray(v));
 if(key==="bfit-glutes-v1"){
  assert(one(v.route,["plan","integrate"])&&int(v.week,1,8)&&one(v.day,["A","B"])&&obj(v.records)&&obj(v.reviews));
  let count=0,interrupted=false;
  for(const [id,r] of Object.entries(v.records)){
   assert(/^[1-8][AB]$/.test(id)&&obj(r)&&obj(r.moves)&&obj(r.selected)&&bool(r.done)&&text(r.note)&&optional(r.interrupted,bool)&&!(r.done&&r.interrupted));
   for(const m of Object.values(r.moves)){
    assert(obj(m)&&text(m.weight)&&one(m.unit,["lb","kg"])&&Array.isArray(m.reps)&&m.reps.length===2&&m.reps.every(x=>x===""||typeof x==="string"&&/^[0-9]+$/.test(x)&&Number(x)>0)&&bool(m.steady)&&text(m.effort));
    assert(m.weight===""||Number.isFinite(Number(m.weight))&&Number(m.weight)>=0);
   }
   count+=Number(r.done);interrupted||=r.interrupted===true;
  }
  assert(!v.safetyHold||obj(v.safetyHold)&&date(v.safetyHold.date));
  return {count,interrupted:interrupted||!!v.safetyHold};
 }
 if(key==="bfit-mobility-draft-v1"){
  const plan=Array.isArray(v)?v:v.plan,archive=Array.isArray(v)?v:v.archive;
  assert(Array.isArray(plan)&&Array.isArray(archive)&&plan.length<=200&&archive.length<=200);
  let count=0,interrupted=false;
  for(const item of [...plan,...archive]){
   assert(obj(item)&&movements.some(m=>m.key===item.key)&&one(item.side,["left","right","both"])&&int(item.level,0,3)&&int(item.reps,1,100)&&Array.isArray(item.history)&&item.history.length<=10000&&bool(item.paused));
   for(const h of item.history)assert(obj(h)&&date(h.date)&&text(h.result)&&int(h.level,0,3)&&int(h.reps,1,100)&&bool(h.recovered)&&optional(h.interrupted,bool));
   interrupted||=item.paused||item.history.some(h=>h.interrupted);
  }
  count=archive.reduce((n,item)=>n+item.history.length,0);
  return {count,interrupted:interrupted||!!v.safetyHold};
 }
 if(key==="bfit.conditioning.public.v1"){
  assert(v.version===1&&v.kind==="bfit-conditioning-public"&&obj(v.settings)&&int(v.settings.budget,300,5400)&&validProfile(v.settings.profile)&&v.settings.profile.mode!=="swim"&&v.settings.profile.hardOptIn!==true&&v.settings.profile.specialization!=="repeat-hard");
  const d=new Date(),today=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000),a=appRestore(JSON.stringify(v.app),today);
  const publicDose=d=>obj(d)&&d.mode!=="swim"&&Array.isArray(d.effort)&&d.effort[1]<=7&&(!d.original||publicDose(d.original));
  assert(a.history.logs.every(l=>publicDose(l.dose))&&(!a.active||publicDose(a.active.ticket.dose)&&a.active.profile.hardOptIn!==true&&a.active.profile.mode!=="swim"));
  return {count:a.history.logs.length,interrupted:!!a.active||a.history.logs.some(l=>l.warning||l.pain)};
 }
 if(key==="bfit-50plus-v1"){
  assert(one(v.level,["new","returning","active"])&&one(v.ageGroup,["50-64","65-plus"])&&one(v.days,["2","3","4","5","6","7"])&&one(v.minutes,["10","20","30","45"])&&one(v.confidence,["steady","support","review"])&&bool(v.reviewRequired)&&Array.isArray(v.activities)&&v.activities.length<=3&&Array.isArray(v.goals)&&v.goals.length<=3&&obj(v.reviews));
  for(const [k,r] of Object.entries(v.reviews))assert(/^[1-4]$/.test(k)&&obj(r)&&optional(r.checks,a=>Array.isArray(a)&&a.every(text))&&optional(r.sessions,a=>Array.isArray(a)&&a.every(text)));
  return {count:Object.keys(v.reviews).length,interrupted:v.reviewRequired||v.confidence==="review"};
 }
 if(key==="bfit-weekend-warrior-v1"){
  assert([v.a,v.b,v.g].every(d=>dayNames.includes(d))&&new Set([v.a,v.b,v.g]).size===3&&one(v.o,["auto",...dayNames])&&one(v.w,["1","2","3","4"])&&one(v.t,["15","20"])&&obj(v.logs));
  let count=0,interrupted=false;
  for(const [k,r] of Object.entries(v.logs)){
   assert(/^[1-4]-[0-3]$/.test(k)&&obj(r)&&text(r.note)&&bool(r.done)&&one(r.mode,["Cardio","Biking","Swimming","HIIT","Strength"])&&optional(r.interrupted,bool)&&!(r.interrupted&&r.done)&&optional(r.interruptedSeconds,x=>int(x,0,540)));
   count+=Number(r.done);interrupted||=r.interrupted===true;
  }
  if(v.timerAttempt){assert(obj(v.timerAttempt)&&one(v.timerAttempt.week,["1","2","3","4"])&&int(v.timerAttempt.seconds,0,539)&&obj(v.logs[v.timerAttempt.week+"-1"]));interrupted=true;}
  return {count,interrupted};
 }
 throw Error("Unknown routine");
}
export function reviewRoutineRecords(snapshot){
 const map=new Map(snapshot.rows),records=[];
 for(const [key,name] of names){
  if(!map.has(key)){records.push({key,name,status:"absent"});continue;}
  try{const result=review(key,JSON.parse(map.get(key)));records.push({key,name,status:"structural-review-passed",...result});}
  catch{records.push({key,name,status:"manual-review-required"});}
 }
 return {records,trainingAuthorized:false,restoreAuthorized:false,historyCompletenessProven:false,quarantineRequired:true};
}

// A second, deliberately non-authorizing review of native meaning. Keep the
// original serialized row intact; never normalize it into the active store.
const gluteSlots={A:[["thrust","bridge"],["split","reverse","chair"],["abduction","side"]],B:[["press","goblet"],["rdl","pullthrough"],["kick","quad"]]};
const supported=(a,allowed,max=allowed.length)=>Array.isArray(a)&&a.length<=max&&new Set(a).size===a.length&&a.every(x=>allowed.includes(x));
const todayId=()=>{const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);};
function semantic(key,v){
 const reasons=[],check=(ok,reason)=>{if(!ok&&!reasons.includes(reason))reasons.push(reason);};
 let recoveryRequired=false;
 if(key==="bfit-glutes-v1"){
  check(optional(v.unit,x=>one(x,["lb","kg"])),"glutes-unit");
  check(Object.entries(v.reviews).every(([k,n])=>one(k,["4","8"])&&text(n)),"glutes-review");
  for(const [id,r] of Object.entries(v.records)){
   const slots=gluteSlots[id[1]],hasSets=m=>m?.reps?.some(x=>Number(x)>0);
   check(Object.keys(r.moves).every(k=>slots.flat().includes(k)),"glutes-exercise");
   check(Object.entries(r.selected).every(([i,k])=>/^[0-2]$/.test(i)&&slots[Number(i)].includes(k)),"glutes-selection");
   check(Object.values(r.moves).every(m=>one(m.effort,["","room","hard"])),"glutes-effort");
   check(optional(r.outcome,x=>one(x,["","normal","extra","unknown","pain","unsure","urgent","shared-safety"])),"glutes-outcome");
   check(optional(r.shortened,bool)&&optional(r.skipped,bool)&&!(r.skipped&&r.done)&&(!r.shortened||r.done),"glutes-disposition");
   if(r.done){
    check(one(r.outcome,["normal","extra","unknown"]),"glutes-completion-outcome");
    check(r.shortened?Object.values(r.moves).some(hasSets):[0,1].every(i=>{const m=r.moves[r.selected[i]];return m&&m.weight!==""&&m.reps.every(x=>Number(x)>0);}),"glutes-completion-evidence");
   }
   if(one(r.outcome,["pain","unsure","urgent","shared-safety"]))check(r.interrupted===true&&!r.done,"glutes-safety-disposition");
  }
  recoveryRequired=!!v.safetyHold;
  if(v.safetyHold)check(optional(v.safetyHold.visit,x=>/^[1-8][AB]$/.test(x)&&Object.hasOwn(v.records,x)),"glutes-hold-visit");
 }
 if(key==="bfit-mobility-draft-v1"){
  const legacy=Array.isArray(v),plan=legacy?v:v.plan,archive=legacy?v:v.archive,id=x=>x.key+":"+x.side;
  check(legacy||v.version===2,"mobility-version");
  for(const list of [plan,archive]){
   check(new Set(list.map(id)).size===list.length,"mobility-duplicate-identity");
   for(const item of list){
    check(optional(item.streak,x=>int(x,0,10000))&&optional(item.maintain,bool)&&optional(item.controlOnly,bool),"mobility-progression-fields");
    const seen=new Set();
    for(const h of item.history){
     check(one(h.result,["comfortable","challenging","help","uncontrolled","pain","unsure"]),"mobility-history-result");
     const day=h.date.slice(0,10);
     if(h.result!=="pain"&&h.result!=="unsure"){check(!seen.has(day),"mobility-duplicate-practice");seen.add(day);}
    }
   }
  }
  if(!legacy){
   for(const item of plan){
    const other=archive.find(x=>id(x)===id(item));
    check(!!other&&JSON.stringify(other.history)===JSON.stringify(item.history),"mobility-archive-history");
   }
   check(v.safetyHold==null||obj(v.safetyHold)&&date(v.safetyHold.date),"mobility-hold");
   if(v.settings!=null){
    const q=v.settings;
    check(obj(q)&&one(q.mode,["general","targeted","control","complement"])&&int(q.minutes,1,120)&&one(q.side,["left","right","both"])&&(q.movement==="all"||movements.some(m=>m.key===q.movement)),"mobility-settings");
   }
  }
  recoveryRequired=!!v.safetyHold||[...plan,...archive].some(x=>x.paused);
 }
 if(key==="bfit.conditioning.public.v1"){
  check(Object.keys(v).every(k=>["version","kind","app","settings"].includes(k))&&Object.keys(v.settings).every(k=>["budget","profile"].includes(k)),"conditioning-envelope");
  const decoded=appRestore(JSON.stringify(v.app),todayId()),original=v.app.active?.timer;
  // Native decode deliberately interrupts an active timer. This is a review
  // flag, not permission to replace the original or resume a timed session.
  recoveryRequired=!!v.app.active||v.app.history.logs.some(l=>l.warning||l.pain);
  if(original?.state==="running")check(decoded.active?.timer?.state==="interrupted"&&decoded.active.timer.elapsedMs===original.elapsedMs&&decoded.active.timer.lastMs===null,"conditioning-interruption");
 }
 if(key==="bfit-50plus-v1"){
  const activities=["walking","cycling","swimming","dance","golf","pickleball","group","pilates","tai-chi"],goals=["balance","floor","reach","stairs","carry","stamina"];
  check(supported(v.activities,activities,3)&&v.activities.length>0&&supported(v.goals,goals,3),"keep-moving-selections");
  check(optional(v.strengthStyle,x=>one(x,["machines","dumbbells","home"]))&&optional(v.mobilityStyle,x=>one(x,["none","seated","supported","whole"])),"keep-moving-style");
  const cardio=v.activities.filter(x=>one(x,["walking","cycling","swimming","dance"]));
  check(optional(v.mainCardio,x=>cardio.length?cardio.includes(x):x==="walking"),"keep-moving-cardio");
  check(optional(v.tries,x=>supported(x,activities,3)&&x.every(a=>v.activities.includes(a)&&a!==v.mainCardio)),"keep-moving-tries");
  for(const q of Object.values(v.reviews)){
   check(optional(q.sessions,x=>supported(x,["strength","cardio","balance","mobility","explore"]))&&optional(q.checks,x=>supported(x,["tried","strength","schedule","confidence"])),"keep-moving-review-options");
   check(optional(q.rating,x=>one(x,["","1","2","3","4","5"]))&&optional(q.movement,x=>one(x,["","easier","same","harder","not-tried"])),"keep-moving-review-rating");
  }
  recoveryRequired=v.reviewRequired||v.confidence==="review";
  check(v.confidence!=="review"||v.reviewRequired===true,"keep-moving-review-hold");
 }
 if(key==="bfit-weekend-warrior-v1"){
  check(v.o==="auto"||![v.a,v.b,v.g].includes(v.o),"weekend-optional-overlap");
  if(v.timerAttempt){
   const log=v.logs[v.timerAttempt.week+"-1"];
   check(v.timerAttempt.week===v.w&&log?.mode==="HIIT"&&!log.done&&!log.interrupted,"weekend-timer-attempt");
  }
  for(const q of Object.values(v.logs))if(q.interruptedSeconds!==undefined)check(q.interrupted===true&&!q.done,"weekend-interruption-disposition");
  recoveryRequired=!!v.timerAttempt||Object.values(v.logs).some(q=>q.interrupted);
 }
 return {semanticStatus:reasons.length?"manual-review-required":"semantic-checks-passed",reasons,recoveryRequired};
}
export function reviewRoutineSemantics(snapshot){
 const map=new Map(snapshot.rows),base=reviewRoutineRecords(snapshot);
 const records=base.records.map(r=>{
  if(r.status==="absent")return {...r,semanticStatus:"absent",reasons:[],recoveryRequired:false};
  if(r.status!=="structural-review-passed")return {...r,semanticStatus:"manual-review-required",reasons:["structural-review"],recoveryRequired:true};
  try{return {...r,...semantic(r.key,JSON.parse(map.get(r.key)))};}
  catch{return {...r,semanticStatus:"manual-review-required",reasons:["native-review-error"],recoveryRequired:true};}
 });
 return {...base,records,semanticReviewOnly:true,restoreAuthorized:false,trainingAuthorized:false};
}
