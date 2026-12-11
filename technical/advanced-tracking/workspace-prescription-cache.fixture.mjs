// Bounded fictional offline prescription cache. No actual results, recovery, or credentials.
const id=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,90}$/.test(x);
const iso=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const same=(a,b)=>a?.tenant===b.tenant&&a?.subject===b.subject&&a?.epoch===b.epoch;
const copy=x=>JSON.parse(JSON.stringify(x));
const bounded=(x,max)=>typeof x==="string"&&x.length<=max;
const time=x=>Number.isSafeInteger(x)&&x>=0;
const MAX_AGE=24*60*60*1000;
const MAX_DAYS=7;
function key(s){if(!s||![s.tenant,s.subject,s.device].every(id)||s.epoch!==1)throw Error("scope");return JSON.stringify([s.tenant,s.subject,s.device,s.epoch]);}
export function plannedSnapshot(scope,report,now){
 key(scope);
 if(!time(now)||report?.status!=="fixture-workspace-report"||!same(report.scope,scope)||!Number.isSafeInteger(report.version)||report.version<0||!iso(report.day?.date))throw Error("report");
 const d=report.day,raw=d.source?.raw??"",ss=d.workout?.sessions??[];
 if(!bounded(raw,16000)||!Array.isArray(ss)||ss.length>50)throw Error("day");
 const sessions=ss.map(s=>{
  if(!bounded(s.title,200)||!Array.isArray(s.lines)||s.lines.length>300)throw Error("session");
  const lines=s.lines.filter(l=>!l.extraReason).map(l=>{
   if(!bounded(l.raw,1000)||!Number.isSafeInteger(l.bouts)||l.bouts<1||l.bouts>1000||!["total","left","right","per-side","not-applicable"].includes(l.basis))throw Error("line");
   return {raw:l.raw,bouts:l.bouts,basis:l.basis,rounds:l.group?.rounds??null,segment:l.segmentRole??null};
  });
  return {title:s.title,purpose:s.purpose??"training",lines};
 });
 return {date:d.date,version:report.version,savedAt:now,raw,dayType:d.source?.candidate?.dayType??"unplanned",sessions};
}
function fresh(e,now){return time(e?.savedAt)&&e.savedAt<=now&&now-e.savedAt<=MAX_AGE;}
export function cacheTransition(scope,current,action){
 key(scope);if(!time(action.now))throw Error("clock");
 const c=current??{format:1,highWater:-1,days:[]};
 if(c.format!==1||!Number.isSafeInteger(c.highWater)||!Array.isArray(c.days)||c.days.length>MAX_DAYS)throw Error("cache");
 if(action.type==="clear")return {state:{format:1,highWater:c.highWater,days:[]},result:null};
 const days=c.days.filter(x=>fresh(x,action.now));
 if(action.type==="read"){
  if(!iso(action.date))throw Error("date");
  return {state:{...c,days},result:copy(days.find(x=>x.date===action.date)??null)};
 }
 if(action.type==="remember"){
  const entry=plannedSnapshot(scope,action.report,action.now);
  if(entry.version<c.highWater)throw Error("stale report");
  const next=[entry,...days.filter(d=>d.date!==entry.date)].slice(0,MAX_DAYS);
  if(new TextEncoder().encode(JSON.stringify(next)).length>1024*1024)throw Error("cache size");
  return {state:{format:1,highWater:entry.version,days:next},result:copy(entry)};
 }
 throw Error("action");
}
export function createPrescriptionCache(scope,{indexedDB:factory=globalThis.indexedDB,clock=()=>Date.now()}={}){
 const k=key(scope);
 function open(){return new Promise((resolve,reject)=>{const r=factory.open("bfit-workspace-fixture-prescriptions-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("days");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("blocked"));});}
 async function run(a){const db=await open();try{return await new Promise((resolve,reject)=>{
  const t=db.transaction("days","readwrite"),store=t.objectStore("days"),r=store.get(k);let value,error;
  t.oncomplete=()=>resolve(value);t.onabort=()=>reject(error??t.error??Error("aborted"));
  r.onsuccess=()=>{try{const x=cacheTransition(scope,r.result??null,{...a,now:clock()});value=x.result;store.put(x.state,k);}catch(e){error=e;t.abort();}};
 });}finally{db.close();}}
 return {remember:report=>run({type:"remember",report}),read:date=>run({type:"read",date}),clear:()=>run({type:"clear"})};
}
