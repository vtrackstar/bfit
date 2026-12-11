// Synthetic practice state, not a notification sender or persistence layer.
function engine(){
 const fail=x=>{throw Error(x)},id=x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(x);
 const categories=["nutrition","training","recovery","reflection","routine"];
 const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x)||x<"1900-01-01"||x>"9999-12-31")fail("date");const d=new Date(x+"T00:00:00Z");if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==x)fail("date");return x;};
 const addDay=(d,n)=>date(new Date(Date.parse(date(d))+n*86400000).toISOString().slice(0,10));
 const weekday=d=>new Date(date(d)+"T12:00:00Z").getUTCDay();
 function template(t){if(!t||!id(t.id)||!Number.isSafeInteger(t.version)||t.version<1||!categories.includes(t.reminderCategory))fail("template");const o={id:t.id,version:t.version,reminderCategory:t.reminderCategory};for(const k of ["title","action","why","cue","easier","next"]){if(typeof t[k]!=="string"||!t[k].trim()||t[k].length>260)fail("copy");o[k]=t[k].trim();}return o;}
 function schedule(s){if(!s||!Array.isArray(s.days)||s.days.length<1||s.days.length>7||new Set(s.days).size!==s.days.length||!s.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)||typeof s.remind!=="boolean"||(s.remind&&(!Number.isInteger(s.minute)||s.minute<0||s.minute>=1440)))fail("schedule");return {days:[...s.days].sort((a,b)=>a-b),remind:s.remind,minute:s.remind?s.minute:null};}
 const current=(h,d)=>h.changes.filter(c=>c.date<=d).at(-1);
 const due=(h,d)=>{const c=current(h,d);return !!c&&c.status==="active"&&c.schedule.days.includes(weekday(d));};
 function normalize(s){
  if(!s||s.schema!==1||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.habits)||s.habits.length>200||!Array.isArray(s.records)||s.records.length>10000)fail("state");
  const habits=s.habits.map(h=>{if(!h||!id(h.id)||!Array.isArray(h.changes)||!h.changes.length||h.changes.length>100)fail("habit");const changes=h.changes.map(c=>{if(!c||!["active","paused","stopped"].includes(c.status)||typeof c.smaller!=="boolean")fail("status");return {date:date(c.date),status:c.status,schedule:schedule(c.schedule),smaller:c.smaller};});if(changes[0].status!=="active"||changes.some((c,i)=>i>0&&(changes[i-1].date>=c.date||changes[i-1].status==="stopped")))fail("history");return {id:h.id,template:template(h.template),changes};});
  if(new Set(habits.map(h=>h.id)).size!==habits.length)fail("duplicate-habit");
  const byId=new Map(habits.map(h=>[h.id,h])),keys=new Set();
  const records=s.records.map(r=>{if(!r||!byId.has(r.id)||!["done","skip"].includes(r.status))fail("record");const d=date(r.date),key=r.id+":"+d;if(keys.has(key)||!due(byId.get(r.id),d))fail("record-history");keys.add(key);return {id:r.id,date:d,status:r.status};});
  return {schema:1,revision:s.revision,habits,records};
 }
 const empty=()=>({schema:1,revision:0,habits:[],records:[]});
 function apply(raw,revision,a,today,catalog=[]){
  today=date(today);const s=normalize(raw);if(s.revision!==revision||revision>=Number.MAX_SAFE_INTEGER)fail("stale");if(!a||!id(a.id))fail("action");const h=s.habits.find(x=>x.id===a.id);
  if(a.type==="choose"){if(h||!Array.isArray(catalog)||catalog.length>1000)fail("choice");const m=catalog.filter(t=>t.id===a.templateId&&t.version===a.version);if(m.length!==1)fail("unknown-template");const t=template(m[0]);if(s.habits.some(x=>x.template.id===t.id&&current(x,today)?.status!=="stopped"))fail("already-chosen");s.habits.push({id:a.id,template:t,changes:[{date:today,status:"active",schedule:schedule(a.schedule),smaller:false}]});}
  else{
   if(!h)fail("missing");
   if(a.type==="record"){const d=date(a.date);if(d>today||!due(h,d)||!["done","skip","clear"].includes(a.status))fail("check-in");s.records=s.records.filter(r=>r.id!==h.id||r.date!==d);if(a.status!=="clear")s.records.push({id:h.id,date:d,status:a.status});}
   else if(["schedule","pause","resume","stop","smaller"].includes(a.type)){
    const tomorrow=addDay(today,1),last=h.changes.at(-1),now=current(h,today);
    if(!now||now.status==="stopped"||last.date>tomorrow)fail("inactive");
    const next={...last,date:tomorrow};
    if(a.type==="schedule")next.schedule=schedule(a.schedule);
    if(a.type==="pause")next.status="paused";
    if(a.type==="resume")next.status="active";
    if(a.type==="stop")next.status="stopped";
    if(a.type==="smaller"){if(typeof a.value!=="boolean")fail("smaller");next.smaller=a.value;}
    if(last.date===tomorrow)h.changes.pop();h.changes.push(next);
   }else fail("unknown-action");
  }
  for(const d of [today,addDay(today,1)])if(s.habits.filter(h=>current(h,d)?.status==="active").length>20)fail("active-limit");
  s.revision++;return normalize(s);
 }
 function day(raw,d){d=date(d);const s=normalize(raw);return s.habits.filter(h=>due(h,d)).map(h=>{const c=current(h,d);return {id:h.id,template:h.template,action:c.smaller?h.template.easier:h.template.action,status:s.records.find(r=>r.id===h.id&&r.date===d)?.status??"not-recorded",reminderPreference:c.schedule.remind};});}
 function review(raw,start,end,today){start=date(start);end=date(end);today=date(today);const n=(Date.parse(end)-Date.parse(start))/86400000;if(n<0||n>30||end>today)fail("review");const count={done:0,skip:0,"not-recorded":0};for(let i=0;i<=n;i++)for(const h of day(raw,addDay(start,i)))count[h.status]++;return count;}
 return {empty,normalize,apply,day,review};
}
export const {empty,normalize,apply,day,review}=engine();
