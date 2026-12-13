// Research-only planned contact summary reconciliation; explicit source-specific convention, no observed foot contacts or actual exposure inferred.
function contactSourceReconcile(input){
 const hold=reason=>({status:"HOLD",reason,authority:"none",writeAuthorized:false});
 const exact=(o,k)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const next=x=>new Date(Date.parse(x)+86400000).toISOString().slice(0,10);
 const counts=x=>Array.isArray(x)&&x.length===5&&x.every(v=>int(v,0,1000000));
 const agree=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 try{
 if(!exact(input,["fingerprint","scope","convention","daily","weekly","parallel"])||typeof input.fingerprint!=="string"||!/^[a-f0-9]{64}$/.test(input.fingerprint)||input.scope!=="planned-only"||input.convention!=="fixture-elastic-reactive-reset-v1"||!Array.isArray(input.daily)||!input.daily.length||input.daily.length>364||input.daily.length%7!==0||!Array.isArray(input.weekly)||input.weekly.length!==input.daily.length/7||!Array.isArray(input.parallel)||input.parallel.length!==input.daily.length)return hold("explicit bounded complete source scope required");
 const days=new Map(),byWeek=new Map(),conflicts=[],refs=new Set();
 const ref=x=>typeof x==="string"&&/^fixture-[a-z0-9-]{1,80}$/.test(x)&&!refs.has(x)&&(refs.add(x),true);
 for(const [i,d] of input.daily.entries()){
  if(!exact(d,["date","week","source","counts"])||!date(d.date)||!int(d.week,1,52)||d.week!==Math.floor(i/7)+1||!counts(d.counts)||!ref(d.source)||days.has(d.date)||i>0&&d.date!==next(input.daily[i-1].date))return hold("invalid daily row");
  const [primer,reactive,plyometric,power,explosive]=d.counts;
  if(primer+reactive!==plyometric||plyometric+power!==explosive)conflicts.push({kind:"daily-arithmetic",date:d.date,source:d.source});
  days.set(d.date,d);const prior=byWeek.get(d.week)??[0,0,0,0,0];byWeek.set(d.week,prior.map((x,j)=>x+d.counts[j]));
 }
 const weekSeen=new Set();
 for(const w of input.weekly){
  if(!exact(w,["week","source","counts"])||!byWeek.has(w.week)||weekSeen.has(w.week)||!ref(w.source)||!counts(w.counts))return hold("invalid weekly comparison row");
  weekSeen.add(w.week);if(!agree(w.counts,byWeek.get(w.week)))conflicts.push({kind:"weekly-summary",week:w.week,source:w.source});
 }
 const parallelSeen=new Set();
 for(const p of input.parallel){
  if(!exact(p,["date","source","primer","development","bilateral","unilateral","moderatePlus","total"])||!days.has(p.date)||parallelSeen.has(p.date)||!ref(p.source)||![p.primer,p.development,p.bilateral,p.unilateral,p.moderatePlus,p.total].every(x=>int(x,0,1000000)))return hold("invalid parallel comparison row");
  parallelSeen.add(p.date);
  const [primer,reactive,,power,explosive]=days.get(p.date).counts;
  if(p.primer!==primer||p.development!==reactive+power||p.total!==explosive||p.bilateral+p.unilateral!==p.total||p.moderatePlus>p.total)conflicts.push({kind:"parallel-summary",date:p.date,source:p.source});
 }
 const snapshot=JSON.stringify(input);
 if(conflicts.length)return {status:"HOLD",reason:"source accounting conflict",conflicts,authority:"none",writeAuthorized:false};
 const totals=[...byWeek.values()].reduce((a,b)=>a.map((x,i)=>x+b[i]),[0,0,0,0,0]);
 const summary=([primer,reactive,plyometric,power,explosive])=>({primer,reactive,plyometric,power,explosive});
 return {status:"REVIEW_REQUIRED",authority:"none",snapshot,canonicalDaily:input.daily.map(d=>({date:d.date,week:d.week,source:d.source,...summary(d.counts)})),weekly:[...byWeek].map(([week,v])=>({week,...summary(v)})),totals:summary(totals),coverage:{daily:days.size,weekly:weekSeen.size,parallel:parallelSeen.size},actualContacts:null,observedFootContacts:null,excludedCategories:["braking","sprint-foot-strikes","timed-fast-feet","conditioning-footwork"],sourceConventionVerified:false,writeAuthorized:false};
 }catch{return hold("invalid source comparison")}
}
function contactSourceTests(){
 const daily=Array.from({length:7},(_,i)=>({date:"2027-01-"+String(i+4).padStart(2,"0"),week:1,source:"fixture-d-"+i,counts:i===0?[12,4,16,3,19]:[0,0,0,0,0]}));
 const weekly=[{week:1,source:"fixture-w-1",counts:[12,4,16,3,19]}];
 const parallel=daily.map((d,i)=>({date:d.date,source:"fixture-p-"+i,primer:i===0?12:0,development:i===0?7:0,bilateral:i===0?11:0,unilateral:i===0?8:0,moderatePlus:i===0?7:0,total:i===0?19:0}));
 const run=(extra={})=>contactSourceReconcile({fingerprint:"a".repeat(64),scope:"planned-only",convention:"fixture-elastic-reactive-reset-v1",daily,weekly,parallel,...extra});
 const tests=[
 ["canonical counts not doubled by summaries",()=>run().totals.explosive===19],
 ["reset jump power distinct",()=>run().totals.plyometric===16&&run().totals.power===3],
 ["explicit zero preserved",()=>run().canonicalDaily[1].explosive===0],
 ["no actual inferred",()=>run().actualContacts===null&&run().observedFootContacts===null],
 ["weekly totals recomputed",()=>run().weekly[0].primer===12],
 ["daily arithmetic conflicts held",()=>run({daily:[{...daily[0],counts:[12,4,17,3,19]},...daily.slice(1)]}).conflicts.some(x=>x.kind==="daily-arithmetic")],
 ["weekly discrepancy held",()=>run({weekly:[{...weekly[0],counts:[12,4,16,3,20]}]}).conflicts[0].kind==="weekly-summary"],
 ["parallel discrepancy held",()=>run({parallel:[{...parallel[0],development:8},...parallel.slice(1)]}).conflicts[0].kind==="parallel-summary"],
 ["duplicate date held",()=>run({daily:[daily[0],daily[0],...daily.slice(2)]}).status==="HOLD"],
 ["duplicate parallel date held",()=>run({parallel:[parallel[0],parallel[0],...parallel.slice(2)]}).status==="HOLD"],
 ["missing day held",()=>run({daily:daily.slice(1)}).status==="HOLD"],
 ["missing parallel held",()=>run({parallel:parallel.slice(1)}).status==="HOLD"],
 ["missing weekly held",()=>run({weekly:[]}).status==="HOLD"],
 ["unknown not zero",()=>run({daily:[{...daily[0],counts:[12,null,16,3,19]},...daily.slice(1)]}).status==="HOLD"],
 ["duplicate source identity held",()=>run({weekly:[{...weekly[0],source:daily[0].source}]}).status==="HOLD"],
 ["nonconsecutive dates held",()=>run({daily:[{...daily[0],date:"2027-01-01"},...daily.slice(1)]}).status==="HOLD"],
 ["wrong week held",()=>run({daily:[{...daily[0],week:2},...daily.slice(1)]}).status==="HOLD"],
 ["negative dose held",()=>run({daily:[{...daily[0],counts:[-1,4,3,3,6]},...daily.slice(1)]}).status==="HOLD"],
 ["different convention held",()=>run({convention:"fixture-other"}).status==="HOLD"],
 ["no actual scope",()=>run({scope:"actual"}).status==="HOLD"],
 ["no authority",()=>!run().writeAuthorized&&!run().sourceConventionVerified]
 ];return tests.map(([name,f])=>{try{return{name,pass:!!f()}}catch(e){return{name,pass:false,error:String(e)}}});
}
export {contactSourceReconcile,contactSourceTests};
