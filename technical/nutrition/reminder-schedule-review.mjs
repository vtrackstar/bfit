// Per-habit preference candidate. No clock verification, permissions, storage, claims or sends.
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const fail=x=>{throw Error(x)};
const validDays=x=>Array.isArray(x)&&x.length>0&&x.length<=7&&new Set(x).size===x.length&&x.every(d=>Number.isInteger(d)&&d>=0&&d<=6);
const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const minute=x=>Number.isInteger(x)&&x>=0&&x<1440;
export function emptySchedules(owner){if(!id(owner))fail("owner");return {owner,generation:0,rows:[]};}
function normalize(raw,owner){
 if(!exact(raw,["owner","generation","rows"])||!id(owner)||raw.owner!==owner||!Number.isSafeInteger(raw.generation)||raw.generation<0||!Array.isArray(raw.rows)||raw.rows.length>20)fail("state");
 const seen=new Set(),rows=raw.rows.map(r=>{
  if(!exact(r,["id","days","minute"])||!id(r.id)||seen.has(r.id)||!validDays(r.days)||!minute(r.minute)||r.minute<420||r.minute>=1320)fail("schedule");
  seen.add(r.id);return {id:r.id,days:[...r.days].sort((a,b)=>a-b),minute:r.minute};
 });
 return {owner,generation:raw.generation,rows};
}
export function changeSchedule(raw,owner,expected,action,habit){
 const s=normalize(raw,owner);
 if(s.generation!==expected||expected>=Number.MAX_SAFE_INTEGER||!action||!id(action.id))fail("stale");
 if(action.type==="off")s.rows=s.rows.filter(r=>r.id!==action.id);
 else if(action.type==="set"){
  if(!habit||habit.id!==action.id||habit.active!==true||!validDays(habit.days)||!validDays(action.days)||action.days.some(d=>!habit.days.includes(d)))fail("practice-days");
  if(!minute(action.minute)||action.minute<420||action.minute>=1320)fail("quiet-hours");
  const row={id:action.id,days:action.days,minute:action.minute};s.rows=s.rows.filter(r=>r.id!==action.id);s.rows.push(row);
 }else fail("action");
 s.generation++;return normalize(s,owner);
}
export function scheduledPreference(raw,owner,habit,weekday,localMinute,expected){
 try{
  const s=normalize(raw,owner);
  if(s.generation!==expected||!habit||habit.active!==true||!validDays(habit.days)||!habit.days.includes(weekday)||!minute(localMinute))return false;
  return s.rows.some(r=>r.id===habit.id&&r.days.includes(weekday)&&r.minute===localMinute);
 }catch{return false;}
}
