// Fixture only. No credentials, local storage, write actions or external requests.
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const labels={completedSessions:"Completed sessions",partialSessions:"Partial sessions",missedSessions:"Missed sessions",unresolvedSessions:"Unresolved sessions",completedAttemptHeads:"Completed attempts",recordedAttemptHeads:"Recorded attempts"};
const family={"bfit-first-pushup-v1":"Your First Push-Up","bfit-weekend-warrior-v1":"Weekend Warrior"};
const metric={load:"Load",jump_mark:"Jump distance",elapsed:"Elapsed time",reps:"Repetitions",distance:"Distance",hold:"Hold time"};
let data,detail="simple";
function setDetail(value){detail=value;document.querySelectorAll("[data-detail]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.detail===detail)));$("detail-help").textContent=detail==="simple"?"Focus on sessions and progress. Switch to Detailed for measurement context.":"Additional attempt totals and comparison context. The same confirmed records are used.";if(data){render(days);}}
function render(days){
 const p=data.periods[String(days)];
 $("dates").textContent=p.startDate+" to "+p.endDate+" · confirmed revision "+p.revision;
 $("metrics").replaceChildren(...Object.entries(labels).map(([k,v])=>{const e=make("div",undefined,"metric");e.hidden=detail==="simple"&&k==="completedAttemptHeads";e.append(make("span",v),make("strong",String(p.advanced[k])));return e;}));
 $("calendar").replaceChildren(...p.calendar.map(d=>{
  const state=d.coverage==="no-assigned-session"?"No session":d.unresolvedSessions?"Unresolved":d.completedSessions===d.assignedSessions?"Completed":d.missedSessions===d.assignedSessions?"Missed":"Partial / mixed";
  const e=make("li");e.dataset.status=state==="Completed"?"completed":"other";e.append(make("strong",d.date.slice(5)),make("div",state));return e;
 }));
 $("native").replaceChildren(...p.native.map(x=>make("p",(family[x.family]??x.family)+": "+(x.periodCompletedVisits===null?"Period totals unavailable":String(x.periodCompletedVisits)))));
 document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(Number(b.dataset.period)===days)));
 const select=$("series"),old=select.value;
 select.replaceChildren(...data.trends[String(days)].series.map((s,i)=>{const e=make("option",(metric[s.metric]??s.metric)+" · "+s.unit+" · comparison "+(i+1));e.value=s.protocol+"@"+s.version;return e;}));
 if([...select.options].some(e=>e.value===old))select.value=old;
 select.disabled=!select.options.length;
 renderChart(days);renderRecovery(days);
}
function validRecovery(d){
 const p=d.periods["7"];
 return [7,28].every(n=>{const r=d.recovery?.[n],a=d.periods[n];return r?.status==="fixture-recovery-trends"&&r.days===n&&r.revision===p.revision&&r.generation===p.generation&&r.digest===p.digest&&JSON.stringify(r.scope)===JSON.stringify(p.scope)&&r.startDate===a.startDate&&r.endDate===a.endDate&&r.readinessScore===null&&r.pendingIncluded===false&&r.writeAuthorized===false&&r.trainingAuthorized===false&&r.optional===true&&Array.isArray(r.series)&&r.series.map(s=>s.metric).join(",")==="sleep,fatigue,soreness";});
}
function renderRecovery(days){
 const r=data.recovery[String(days)],names={sleep:"Sleep",fatigue:"Fatigue",soreness:"Soreness"};
 $("recovery-summary").replaceChildren(...r.series.map(s=>{
  const part=make("section");part.append(make("h3",names[s.metric]),make("p",s.reportedDays+" of "+days+" days reported"));
  if(s.metric==="sleep")part.append(make("p",s.mean===null?"Average unavailable":"Average reported sleep: "+s.mean+" hours"));
  if(!s.points.length)part.append(make("p","No entries in this period."));
  else {const l=make("ul");for(const x of s.points)l.append(make("li",x.date+" · "+x.value+" "+s.unit));part.append(l);}
  return part;
 }));
}
function renderChart(days){
 const s=data.trends[String(days)].series.find(s=>s.protocol+"@"+s.version===$("series").value);
 $("chart").replaceChildren();$("measurements").replaceChildren();$("comparison-detail").textContent="";$("comparison-detail").hidden=true;
 if(!s){$("comparison").textContent="No comparable measurements available.";return;}
 $("comparison").textContent="Window best: "+(s.windowBest===null?"Not available":s.windowBest+" "+s.unit)+" · "+s.validWindowCount+" reviewed measurements. "+s.allHistoryPending+" pending across all history.";
 if(detail==="detailed"){$("comparison-detail").hidden=false;$("comparison-detail").textContent="Context: "+s.context+" · protocol version "+s.version+" · "+(s.direction==="lower"?"Lower is better":"Higher is better")+" · "+s.allHistoryInvalid+" invalid across all history.";} 
 if(!s.points.length){$("chart").append(make("p","No reviewed measurements in this period."));return;}
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
 svg.setAttribute("viewBox","0 0 320 150");svg.setAttribute("class","chart");svg.setAttribute("role","img");svg.setAttribute("aria-label","Daily best reviewed "+(metric[s.metric]??s.metric)+"; values in the table below");
 const vals=s.points.map(p=>p.value),lo=Math.min(...vals),hi=Math.max(...vals),span=hi-lo||1;
 const start=Date.parse(data.trends[String(days)].startDate),end=Date.parse(data.trends[String(days)].endDate);
 for(const p of s.points){const x=15+290*(Date.parse(p.date)-start)/(end-start||1),y=hi===lo?75:15+120*(hi-p.value)/span;const dot=document.createElementNS(ns,"circle");dot.setAttribute("cx",x);dot.setAttribute("cy",y);dot.setAttribute("r","4");dot.setAttribute("fill","currentColor");svg.append(dot);}
 $("chart").append(svg);
 const table=make("table"),cap=make("caption","Daily best reviewed measurements"),thead=make("thead"),header=make("tr"),body=make("tbody");for(const v of ["Date","Best ("+s.unit+")","Observations"]){const h=make("th",v);h.scope="col";header.append(h);}thead.append(header);table.append(cap,thead,body);
 for(const p of s.points){const tr=make("tr");for(const v of [p.date,String(p.value),String(p.observations)])tr.append(make("td",v));body.append(tr);}
 $("measurements").append(table);
}
function valid(d){if(!d||d.format!==1)return false;const p=d.periods?.["7"];if(!p)return false;return [7,28].every(n=>{const a=d.periods?.[n],b=d.trends?.[n];return a?.status==="fixture-training-period"&&b?.status==="fixture-progression"&&a.days===n&&a.calendar?.length===n&&a.pendingIncluded===false&&b.pendingIncluded===false&&a.writeAuthorized===false&&b.writeAuthorized===false&&a.revision===p.revision&&b.revision===p.revision&&a.generation===p.generation&&b.generation===p.generation&&JSON.stringify(a.scope)===JSON.stringify(p.scope)&&JSON.stringify(b.scope)===JSON.stringify(p.scope)&&a.digest===p.digest&&b.digest===p.digest&&a.startDate===b.startDate&&a.endDate===b.endDate;});}
function validWorkout(w,p){return w?.status==="fixture-workout-preview"&&w.writeAuthorized===false&&w.trainingAuthorized===false&&w.generation===p.generation&&w.revision===p.revision&&w.digest===p.digest&&JSON.stringify(w.scope)===JSON.stringify(p.scope)&&Array.isArray(w.sessions);}
function openWorkout(){
 const w=data.workout;
 $("workout-date").textContent=w.date+" · "+(w.paused?"Paused":"Assigned");
 const lines=[];
 for(const s of w.sessions){
  lines.push(make("h3",s.kind+" · "+s.lifecycle));
  for(const l of s.lines){
   const section=make("section");section.append(make("h4",l.raw),make("p",l.bouts+" prescribed bouts · "+l.recordedBouts+" recorded"));
   section.append(make("p",l.previousDate?"Previous comparable results · "+l.previousDate:"No comparable previous results"));
   const list=make("ul");
   for(const a of l.previousAttempts)list.append(make("li","Bout "+a.bout+": "+a.metrics.map(m=>m.key+" "+m.value+" "+m.unit).join(" · ")));
   section.append(list);if(detail==="detailed")section.append(make("p","Logging fields: "+l.fields.map(f=>f.key+" ("+f.unit+")").join(", ")));
   lines.push(section);
  }
 }
 $("workout-lines").replaceChildren(...lines);
 $("dashboard").hidden=true;$("workout").hidden=false;$("workout-heading").focus();
}
const nonce=document.querySelector('meta[name="overview-nonce"]')?.content;
let days=7,requestId=0;
function clearOverview(message){
 ++requestId;data=undefined;$("dashboard").hidden=true;$("workout").hidden=true;
 for(const id of ["metrics","calendar","native","series","chart","measurements","workout-lines","recovery-summary"])$(id).replaceChildren();
 for(const id of ["dates","comparison","comparison-detail","workout-date"])$(id).textContent="";
 $("status").textContent=message;
}
async function refresh(){
 clearOverview("Checking confirmed training history…");
 if(nonce&&navigator.onLine===false){clearOverview("Training overview requires a connection. Offline workout entries stay in the logger.");return;}
 const id=requestId;
 try{
  const r=await fetch("./qualification-data.json",{cache:"no-store",credentials:"omit",headers:nonce?{"X-Overview-Nonce":nonce}:{}});if(!r.ok)throw Error("data missing");
  const candidate=await r.json();if(id!==requestId)return;
  if(!valid(candidate)||!validRecovery(candidate)||!validWorkout(candidate.workout,candidate.periods["7"])||nonce&&navigator.onLine===false)throw Error("data mismatch");
  data=candidate;render(days);$("dashboard").hidden=false;$("status").textContent="Fictional qualification data loaded.";
 }catch{if(id===requestId)clearOverview("Training summary unavailable. No records were changed.");}
}
document.querySelectorAll("[data-detail]").forEach(b=>b.addEventListener("click",()=>setDetail(b.dataset.detail)));
document.querySelectorAll("[data-period]").forEach(b=>b.addEventListener("click",()=>{if(data){days=Number(b.dataset.period);render(days);}}));
$("series").addEventListener("change",()=>{if(data)renderChart(days);});
$("open-workout").addEventListener("click",()=>{if(data)openWorkout();});
$("back-dashboard").addEventListener("click",()=>{if(data){$("workout").hidden=true;$("dashboard").hidden=false;$("open-workout").focus();}});
if(nonce){
 $("refresh-overview").hidden=false;$("refresh-overview").addEventListener("click",refresh);
 addEventListener("offline",()=>clearOverview("Training overview requires a connection. Offline workout entries stay in the logger."));
 addEventListener("online",()=>clearOverview("Connection restored. Refresh training overview to check confirmed records."));
 addEventListener("pagehide",()=>clearOverview("Refresh training overview to check confirmed records."));
 addEventListener("pageshow",e=>{if(e.persisted)refresh();});
}
await refresh();
