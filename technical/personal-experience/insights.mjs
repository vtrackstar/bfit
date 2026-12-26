const $=id=>document.getElementById(id);
const names=["Chest","Shoulders","Biceps","Core","Quadriceps","Calves","Traps","Back","Lats","Triceps","Glutes","Hamstrings"];
const frame='<ellipse cx="75" cy="23" rx="15" ry="18" fill="#71808a"/><path d="M65 40H85L89 48H61Z M60 48Q42 48 37 63L28 105L20 139L30 144L45 111L53 83L54 120L49 154L47 191L50 237H65L73 168H77L85 237H100L103 191L101 154L96 120L97 83L105 111L120 144L130 139L122 105L113 63Q108 48 90 48Z" fill="#34434d"/>';
const front=[["Chest","M57 60Q66 52 73 62V82Q61 84 54 76Z M93 60Q84 52 77 62V82Q89 84 96 76Z"],["Shoulders","M40 63Q48 49 56 58L51 79L37 77Z M110 63Q102 49 94 58L99 79L113 77Z"],["Biceps","M38 81L50 83L43 105L32 103Z M112 81L100 83L107 105L118 103Z"],["Core","M55 86H73V99H55Z M77 86H95V99H77Z M55 102H73V115H55Z M77 102H95V115H77Z M58 118H92L83 136H67Z"],["Quadriceps","M53 146Q62 138 72 149L66 188L51 191Z M97 146Q88 138 78 149L84 188L99 191Z"],["Calves","M52 199L65 196L60 229H52Z M98 199L85 196L90 229H98Z"]];
const rear=[["Traps","M63 48H87L90 63L75 83L60 63Z"],["Shoulders","M40 63Q48 49 56 58L51 79L37 77Z M110 63Q102 49 94 58L99 79L113 77Z"],["Back","M57 65L73 84V103L56 90Z M93 65L77 84V103L94 90Z"],["Lats","M54 92L73 106V129L59 119Z M96 92L77 106V129L91 119Z"],["Triceps","M38 81L50 83L43 105L32 103Z M112 81L100 83L107 105L118 103Z"],["Glutes","M55 132Q64 125 73 137V153L52 153Z M95 132Q86 125 77 137V153L98 153Z"],["Hamstrings","M52 158L72 158L66 190L50 192Z M98 158L78 158L84 190L100 192Z"],["Calves","M52 199L65 196L60 229H52Z M98 199L85 196L90 229H98Z"]];
function row(label,value){const e=document.createElement("div");e.className="row";const a=document.createElement("span"),b=document.createElement("strong");a.textContent=label;b.textContent=String(value);e.append(a,b);return e;}
function bar(label,value,max){const e=document.createElement("div");e.className="barrow";const a=document.createElement("span"),t=document.createElement("div"),b=document.createElement("div"),v=document.createElement("span");a.textContent=label;t.className="track";b.className="bar";b.style.width=(max?100*value/max:0)+"%";v.textContent=value;t.append(b);e.append(a,t,v);return e;}
function figure(label,shapes){const f=document.createElement("figure");const vals=names.map(n=>sets(n,$("role").value)),max=Math.max(0,...vals.map(v=>v??0));const colors=["#34434d","#436c7c","#72a5b3","#a7e3aa"];f.innerHTML='<svg viewBox="0 0 150 245" aria-label="'+label+' body schematic">'+frame+shapes.map(([name,d])=>{const i=names.indexOf(name),v=vals[i],fill=colors[v?Math.min(3,Math.ceil(v/max*3)):0];return '<path class="muscle" role="button" tabindex="0" aria-label="'+name+', '+(v===null?'no count available':v+' matched sets')+'" aria-pressed="'+(name===$("muscle").value)+'" data-region="'+name+'" d="'+d+'" fill="'+fill+'"/>';}).join("")+'</svg><figcaption class="muted">'+label+'</figcaption>';return f;}

let view,serial=0,expiry;
const grouped=n=>names.includes(n);
const source=(muscle,prior=false)=>grouped(muscle)?(prior?view.priorRegions:view.regions):(prior?view.previousMuscles:view.muscles);
const sets=(muscle,role,prior=false)=>source(muscle,prior)?.rows.find(r=>r.label===muscle&&r.role.toLowerCase()===role)?.sets??null;
const show=v=>v??"Unavailable";
function body(){
 const muscle=$("muscle").value;
 $("figures").replaceChildren(figure("Front",front),figure("Back",rear));
 const detail=$("detail");
 detail.replaceChildren();
 if(grouped(muscle)){const explanation=document.createElement("p");explanation.className="muted";explanation.textContent="Mapped catalog region · legacy resistance sets only";detail.append(explanation);}
 for(const role of ["primary","secondary"]){
  const current=sets(muscle,role);
  const prior=sets(muscle,role,true);
  detail.append(row(muscle+" · "+role+" sets",show(current)));
  if(prior!=null){
   const delta=current==null?null:current-prior;
   detail.append(row("Previous 30 days",prior+(delta===null?"":" (change "+(delta>0?"+":"")+delta+")")));
  }
 }
 if(!source(muscle,true)?.rows.some(r=>r.label===muscle))detail.append("No previous count available for this region.");
 const section=document.createElement("details"),heading=document.createElement("summary");heading.textContent="Contributing exercises";section.append(heading,"Recorded legacy resistance sets linked to catalog muscle labels. Each exercise is counted once per region and role; typed or unmatched work is not inferred.");
 const eligible=grouped(muscle)?view.regions?.status==="ready":view.contributions?.status==="ready";
 const linked=eligible?view.contributions.rows.filter(r=>(grouped(muscle)?r.region===muscle:r.muscle===muscle)&&r.role.toLowerCase()===$("role").value):[];
 const matches=[...new Map(linked.map(r=>[r.reference,r])).values()];
 if(!matches.length)section.append("No source-linked exercises available for this label and role.");
 for(const r of matches.sort((a,b)=>b.sets-a.sets||a.exercise.localeCompare(b.exercise)).slice(0,30))section.append(row(r.exercise+(r.pattern?" · "+r.pattern:""),r.sets+" sets"));
 if(matches.length>30)section.append("Showing 30 of "+matches.length+" exercises.");detail.append(section);
}
function tab(name){
 for(const button of document.querySelectorAll("[data-tab]")){
  const on=button.dataset.tab===name;
  $(button.dataset.tab).hidden=!on;
  button.setAttribute("aria-pressed",String(on));
 }
}
function render(){
 const period=view.period;
 $("notice").textContent=period.start+" to "+period.end+" · compared with "+period.priorStart+" to "+period.priorEnd;
 const choices=new Set([...names,...view.muscles.rows.map(r=>r.label),...(view.contributions?.rows??[]).map(r=>r.muscle)]);
 $("muscle").replaceChildren(...Array.from(choices,n=>new Option(n,n)));
 $("muscle").value=view.muscles.rows[0]?.label??names[0];
 $("role").value=view.muscles.rows[0]?.role.toLowerCase()??"primary";
 body();
 const moves=view.movement.rows,max=Math.max(0,...moves.map(r=>r.sets));
 $("movement").replaceChildren(...(moves.length?moves.map(r=>bar(r.label,r.sets,max)):["No matched movement counts available."]));
 const recap=$("recap-data");
 recap.replaceChildren(row("Recorded activity","Selected / previous"));
 for(const [key,title] of [["training","Training"],["nutrition","Food diary"],["habits","Habit entries"]]){
  const details=document.createElement("details"),summary=document.createElement("summary");
  summary.textContent=title;details.append(summary);details.open=key==="training";
  const rows=view.trends[key].rows;
  if(!rows.length)details.append("No comparable entries available.");
  for(const r of rows)details.append(row(r.label,show(r.current)+" / "+show(r.prior)));
  recap.append(details);
 }
 const lifts=view.records.rows;
 $("record-data").replaceChildren(...(lifts.length?lifts.map(r=>row(r.exercise+" · "+r.reps+" reps · "+r.basis+" · "+r.side,r.current+" "+r.unit+" ("+r.currentDate+") vs "+r.prior+" "+r.unit+" ("+r.priorDate+")")):["No comparable loads available for these periods."]));
 const records=$("record-data");
 if(view.athletics.rows.length){
  const heading=document.createElement("h3");
  heading.textContent="Sprint and jump results";
  records.append(heading,"Best recorded result per test. Different protocols stay separate.");
  for(const r of view.athletics.rows){
   const distance=r.kind==="Sprint"?" · "+r.distance+" "+r.distanceUnit:"";
   records.append(row(r.exercise+distance+" · "+r.program+" · "+r.attempts+" recorded",r.best+" "+r.unit+" ("+r.date+")"));
  }
 }
 if(view.volumes.rows.length){
  const section=document.createElement("details"),title=document.createElement("summary");
  title.textContent="Resistance volume";section.append(title,"Recorded load × repetitions. Each loading method and unit stays separate.");
  for(const r of view.volumes.rows)section.append(row(r.exercise+" · "+r.basis+" · "+r.side+" · "+r.sets+" sets",r.volume+" "+r.unit+" × reps"));
  records.append(section);
 }
 tab("body");$("insights").hidden=false;
}
function reset(){
 serial++;clearTimeout(expiry);view=null;$("insights").hidden=true;
 for(const id of ["figures","detail","muscle","movement","recap-data","record-data","notice"])$(id).replaceChildren();
}
async function load(){
 reset();const token=serial,started=performance.now();
 $("notice").textContent="Checking access…";
 try{
  const response=await fetch("/bfit/api/connected-history",{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"content-type":"application/json"},body:JSON.stringify({action:"insights",args:{endDay:$("end").value}})});
  if(!response.ok)throw Error();
  const next=await response.json();
  if(token!==serial||document.hidden)return;
  const ttl=next.remainingMs-(performance.now()-started);
  if(next.status!=="ready"||!Number.isFinite(ttl)||ttl<=0||ttl>60000)throw Error();
  view=next;render();
  expiry=setTimeout(()=>{reset();$("notice").textContent="Select Show period to refresh your review.";},ttl);
 }catch{
  if(token===serial){reset();$("notice").textContent="Insights requires verified Plus access and an online connection. Your basic Progress is still available.";}
 }
}
function choose(e){
 const name=e.target.dataset.region;
 if(!name||!view)return;
 e.preventDefault();$("muscle").value=name;body();$("muscle").focus();
}
$("figures").onclick=choose;
$("figures").onkeydown=e=>{if(e.key==="Enter"||e.key===" ")choose(e)};
for(const id of ["role","muscle"])$(id).onchange=()=>{if(view)body()};
for(const button of document.querySelectorAll("[data-tab]"))button.onclick=()=>tab(button.dataset.tab);
const now=new Date();
$("end").max=$("end").value=new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
$("end").oninput=reset;
document.querySelector("form").onsubmit=e=>{e.preventDefault();load()};
addEventListener("pagehide",reset);
addEventListener("offline",reset);
document.addEventListener("visibilitychange",()=>document.hidden?reset():load());
addEventListener("pageshow",()=>{if(!document.hidden)load()});
