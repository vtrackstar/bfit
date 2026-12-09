// Read-only, bounded display detail. Never generates a schedule or changes native data.
// Explicit native dates or visit identifiers only; do not manufacture dates.
const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
const localDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const isoDay=s=>{if(typeof s!=="string")return null;if(validDate(s))return s;const t=new Date(s);return Number.isFinite(t.getTime())?localDate(t):null;};
const epochDay=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000?new Date(n*86400000).toISOString().slice(0,10):null;
const arrays=v=>Array.isArray(v)?v:[];
const values=v=>v&&typeof v==="object"?Object.entries(v):[];
const safeStatuses=new Set(["saved-training","starting-point","open-guide","review-next-step"]);
const number=n=>Number.isFinite(n)&&n>=0?n:null;
const duration=n=>number(n)===null?null:Math.round(n/60)+" min";
const reps=a=>Array.isArray(a)&&a.length<=10&&a.every(x=>Number.isInteger(x)&&x>=0)?a.join(" / ")+" reps":null;
const unit=(x,u)=>x===null?null:x+" "+u;
const entry=(date,label,parts=[],visit=null)=>({date,label,detail:parts.filter(Boolean).join(" · "),visit});
export function describeHistory(item,raw,{today=localDate(new Date()),decodePistol,conditioningSlots}={}){
 const blank={entries:[],totalEntries:0,ranges:{all:{entries:[],totalEntries:0},week:{entries:[],totalEntries:0},month:{entries:[],totalEntries:0},undated:{entries:[],totalEntries:0}},next:"Open your guide to check your next workout, rest or recovery.",coverage:"guide"};
 if(!safeStatuses.has(item.status)||typeof raw!=="string"||raw.length>8_000_000||!validDate(today))return blank;
 const v=JSON.parse(raw),list=[];let next=blank.next;
 switch(item.id){
 case "first-push-up":case "first-pull-up":{
  const push=item.id==="first-push-up";
  for(const h of arrays(v.history))list.push(entry(isoDay(h.date),h.pain!=="no"?"Practice with a reported concern":"Saved practice",[reps(h.reps)]));
  for(const h of arrays(push?v.checkHistory:v.attempts))list.push(entry(isoDay(h.date),"Starting check",[Number.isInteger(h.reps)?h.reps+" reps":null]));
  if(push?v.plan?.practiceFinishedDay===today:v.recovery?.date===today&&v.recovery.done||arrays(v.history).some(h=>isoDay(h.date)===today))next="Your guide has saved practice for today. Open it to review your next training day.";
  else if(push?v.draft||v.checkProgress:v.pending||v.drafts?.workout&&Object.keys(v.drafts.workout).length)next="Review your unfinished practice in the guide.";
  break;}
 case "first-pistol-squat":{
  if(typeof decodePistol!=="function")return blank;const d=decodePistol(raw,today);if(!d?.ok)return blank;
  const s=d.state;for(const h of arrays(s.history))list.push(entry(isoDay(h.date),h.complete?"Completed workout":"Incomplete workout",[unit(arrays(h.records).length,"recorded sets")]));
  if(s.activeSession)next="Review your saved workout before starting another.";
  else if(s.plan?.sessions?.length){const weekday=(new Date(today+"T12:00:00Z").getUTCDay()+6)%7;next=s.plan.sessions.some(x=>x.day===weekday)?"Your guide has a planned workout for this day of the week. Check your readiness in the guide.":"No regular workout is listed for this day. Open your guide to review rest or optional practice.";}
  break;}
 case "first-5k":{
  for(const h of arrays(v.state?.history))list.push(entry(epochDay(h.day),h.source==="self-reported-intake"?"Earlier activity you reported":h.completed===true?"Completed running or walking session":"Saved running or walking entry",[duration(h.totalSec),number(h.mainDistanceM)!==null?(Math.round(h.mainDistanceM/10)/100)+" km":null]));
  if(v.active||v.pending)next="Review your saved workout or recovery check before starting another.";
  break;}
 case "build-glutes":
  for(const [id,h] of values(v.records)){const work=Object.values(h.moves||{}).some(m=>typeof m.weight==="string"&&m.weight!==""||arrays(m.reps).some(x=>typeof x==="string"&&x!==""));if(!h.done&&!h.skipped&&!h.interrupted&&!h.note?.trim()&&!work)continue;
   list.push(entry(null,h.interrupted?"Interrupted visit":h.skipped?"Skipped visit":h.done?(h.shortened?"Finished early":"Completed visit"):"Saved workout entries",[],/^[1-8][AB]$/.test(id)?"Week "+id[0]+" · Day "+id[1]:null));}
  for(const [week,h] of values(v.reviews))if(typeof h==="string"&&h.trim())list.push(entry(null,"Saved check-in",[],/^[48]$/.test(week)?"Week "+week:null));
  break;
 case "build-mobility":{
  const archive=Array.isArray(v)?v:v.archive;
  for(const m of arrays(archive))for(const h of arrays(m.history))list.push(entry(isoDay(h.date),h.result==="pain"||h.result==="unsure"?"Movement feedback with a concern":"Movement feedback",[Number.isInteger(h.reps)?h.reps+" reps":null]));
  break;}
 case "build-conditioning":{
  for(const h of arrays(v.app?.history?.logs)){
   const label=h.source==="prior"?"Earlier activity you reported":h.warning||h.pain||h.timingInterrupted?"Interrupted or needs review":h.status==="skipped"?"Skipped session":h.status==="shortened"?"Shortened session":"Recorded session";
   list.push(entry(epochDay(h.day),label,[Number.isInteger(h.effort)?("Effort "+h.effort+" / 10"):null]));}
  for(const h of arrays(v.app?.history?.external))list.push(entry(epochDay(h.day),"Outside activity",[number(h.minutes)!==null?h.minutes+" min":null]));
  if(v.app?.active)next="Review your saved workout before starting another.";
  else{const last=arrays(v.app?.history?.logs).filter(h=>h.source!=="prior"&&h.status!=="skipped").at(-1);if(last&&last.recovery==="unknown"&&epochDay(last.day)<today)next="Your last recorded session has no recovery response. Open the guide to review it.";else if(typeof conditioningSlots==="function"){const slots=conditioningSlots(v.app),due=slots.find(s=>s.status==="due"),future=slots.find(s=>s.status==="upcoming");next=due?(due.kind==="optional"?"An optional easy session is listed today. Check your guide before deciding.":"A workout is on your schedule today. Open your guide to check recovery and readiness."):future?"No scheduled workout today. Your next listed workout is "+epochDay(future.day)+".": "No remaining workout is listed in this training block. Review your guide.";}}
  break;}
 case "keep-moving":
  for(const [week,h] of values(v.reviews))list.push(entry(null,"Weekly review",[/^[1-5]$/.test(h.rating||"")?("Confidence "+h.rating+" / 5"):null],"Week "+week));break;
 case "weekend-warrior":
  for(const [id,h] of values(v.logs)){if(!h.done&&!h.interrupted&&!h.note?.trim())continue;list.push(entry(null,h.interrupted?"Interrupted session":h.done?"Completed session":"Saved session notes",[],/^[1-4]-[0-3]$/.test(id)?"Week "+id[0]+" · "+["First strength session","Cardio session","Second strength session","Optional activity"][Number(id[2])]:null));}
  if(v.timerAttempt)next="Review your unfinished interval session in the guide.";
  else{const dayNames=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],name=dayNames[new Date(today+"T12:00:00Z").getUTCDay()],index=[v.a,v.b,v.g].indexOf(name);if(index>=0){const q=v.logs?.[v.w+"-"+index];next=q?.done?"This week's planned session for "+name+" is already marked finished.":"Your weekly plan lists a session on "+name+". Check your guide before training."; }else next="No main session is listed for this weekday. Check your guide for rest or optional activity.";}
  break;
 }
 // Sort dated records only; preserve original order among undated visits.
 const dated=list.filter(x=>x.date!==null).sort((a,b)=>b.date.localeCompare(a.date)),undated=list.filter(x=>x.date===null).reverse();
 const limit=entries=>({entries:entries.slice(0,12),totalEntries:entries.length});
 const threshold=days=>new Date(Date.parse(today+"T00:00:00Z")-(days-1)*86400000).toISOString().slice(0,10);
 const all=limit([...dated,...undated]),week=limit(dated.filter(x=>x.date>=threshold(7)&&x.date<=today)),month=limit(dated.filter(x=>x.date>=threshold(30)&&x.date<=today));
 return {...all,ranges:{all,week,month,undated:limit(undated)},next,coverage:"recent"};
}
export function attachHistory(view,projection,options){
 if(view.status!=="ready"||!projection)return view;
 const rows=new Map(projection.rows);return {...view,items:view.items.map(item=>{try{return {...item,history:describeHistory(item,rows.get(item.key),options)};}catch{return item;}})};
}
