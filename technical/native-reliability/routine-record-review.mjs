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
