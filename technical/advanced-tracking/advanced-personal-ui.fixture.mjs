import {createAdvancedPersonal} from "./advanced-personal-view.fixture.mjs";
const m=createAdvancedPersonal(),$=id=>document.getElementById(id),content=$("content");
let tab="today",date=m.view().date,sessionId=null,tick=null;
const el=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==null)e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
function btn(label,action){const b=el("button",label,{type:"button"});b.addEventListener("click",action);return b;}
function card(title){const c=el("section",null,{class:"card"});c.append(el("h2",title));return c;}
function message(text){$("message").textContent=text;}
function act(r){message(r.message??(r.ok?"Sample updated.":"Review the input."));if(r.ok)render(true);}
function labelInput(label,attrs,value){const l=el("label",label),i=el("input",null,attrs);if(value!==null&&value!==undefined)i.value=String(value);l.append(i);return [l,i];}
function status(s){return s.completion?({completed:"Completed",partial:"Partial",missed:"Missed"}[s.completion]):s.lifecycle==="started"?"In progress":"Not started";}
const valuesText=metrics=>metrics.map(v=>v.key+" "+v.value+" "+v.unit).join(" · ")||"No measurement";
function pretty(l,metrics){return metrics.map(v=>(l.fields.find(f=>f.key===v.key)?.label??v.key)+" "+v.value+" "+v.unit).join(" · ")||"No measurement";}
function formFor(s,l,bout,old){
 const f=el("form",null),state=el("select",null),stateLabel=el("label","Result status");
 for(const [k,label] of [["completed","Completed"],["partial","Partial"],["skipped","Skipped"],...(l.kind==="jump"?[["invalid","Invalid attempt / foul"]]:[])])state.append(el("option",label,{value:k}));
 state.value=old?.status??"completed";stateLabel.append(state);f.append(stateLabel);
 const inputs=l.fields.map(field=>{const [label,input]=labelInput(field.label+" ("+field.unit+")",{type:"number",min:field.min,max:field.max,step:field.integer?"1":"any",inputmode:field.integer?"numeric":"decimal"},old?.metrics.find(x=>x.key===field.key)?.value);f.append(label);return {field,input};});
 function toggle(){for(const {field,input} of inputs){input.disabled=state.value==="skipped";input.required=state.value==="completed"&&field.required;}}
 state.addEventListener("change",toggle);toggle();
 f.append(el("button",old?"Save correction":"Record result",{type:"submit",class:"primary"}));
 if(old)f.append(el("p","Blank fields remove the previous measurement when you save a correction."));
 f.addEventListener("submit",e=>{e.preventDefault();const values={};for(const {field,input} of inputs)if(!input.disabled&&input.value.trim()!=="")values[field.key]=Number(input.value);act(m.log({sessionId:s.id,lineId:l.id,bout,status:state.value,values,correct:Boolean(old)}));});
 return f;
}
function paintTimer(){
 const t=m.timerView(Math.floor(performance.now()));$("timer").hidden=!t;
 if(!t){if(tick!==null){clearInterval(tick);tick=null;}return;}
 $("clock").textContent=t.remaining===null?"Clock needs review":Math.floor(t.remaining/60)+":"+String(t.remaining%60).padStart(2,"0")+(t.status==="finished"?" · Finished":"");
 if(t.status!=="running"&&tick!==null){clearInterval(tick);tick=null;}
}
$("stop-timer").addEventListener("click",()=>{m.stopTimer();paintTimer();message("Timer stopped.");});
function timerControls(s,l){
 const d=el("details",null),f=el("form",null);d.append(el("summary","Rest timer"));
 const [label,input]=labelInput("Seconds",{type:"number",min:1,max:7200,step:1,required:""},l.rest);
 f.append(label,el("button","Start timer",{type:"submit"}));
 f.addEventListener("submit",e=>{e.preventDefault();const r=m.startTimer({sessionId:s.id,lineId:l.id,seconds:Number(input.value),now:Math.floor(performance.now())});if(r.ok){$("timer-context").textContent=s.label+" · "+l.label;if(tick!==null)clearInterval(tick);tick=setInterval(paintTimer,1000);paintTimer();message("Timer started. This does not record training or change your plan.");}else message(r.message);});d.append(f);return d;
}
function recovery(v){
 const d=el("details",null);d.append(el("summary","Optional recovery check-in"));const f=el("form",null),inputs=[];
 for(const [key,label,max,step] of [["sleep","Sleep hours",24,"any"],["fatigue","Fatigue (1 low–5 high)",5,"1"],["soreness","Soreness (1 low–5 high)",5,"1"]]){const [l,i]=labelInput(label,{type:"number",min:key==="sleep"?0:1,max,step},v.recovery?.[key]);f.append(l);inputs.push([key,i]);}
 f.append(el("p","Leave unknown measures blank. No readiness score or training clearance is calculated."),el("button","Save check-in",{type:"submit"}));
 f.addEventListener("submit",e=>{e.preventDefault();const r=m.saveRecovery({date:v.date,...Object.fromEntries(inputs.map(([k,i])=>[k,i.value.trim()===""?null:Number(i.value)]))});act(r);});d.append(f);return d;
}
function render(focus=false){
 const v=m.view(date);content.replaceChildren();$("heading").textContent=tab==="program"?"Program":tab==="progress"?"Progress":sessionId?"Workout":"Today";$("date").textContent="Sample date · "+date;
 for(const id of ["today","program","progress"]){if(id===tab)$(id).setAttribute("aria-current","page");else $(id).removeAttribute("aria-current");}
 if(tab==="program"){
  const p=m.program(),c=card(p.macro+" · "+p.micro);
  for(const day of p.days){const d=el("section",null,{class:"attempt"});d.append(el("h3",day.date),el("p",day.kind==="rest"?"Planned rest":day.kind==="unplanned"?"No session planned":day.sessions.map(s=>s.label).join(" · ")),btn("View day "+day.date,()=>{date=day.date;tab="today";sessionId=null;render(true);}));c.append(d);}content.append(c);
 }else if(tab==="progress"){
  if(!v.sessions.length)content.append(el("p","No scheduled workouts on this date."));
  for(const s of v.sessions){const c=card(s.label);c.append(el("p",status(s)+" · "+s.completedBouts+"/"+s.plannedBouts+" prescribed attempts completed"),el("progress",null,{value:s.completedBouts,max:s.plannedBouts,"aria-label":s.label+" completion"}));for(const l of s.lines){c.append(el("h3",l.label),el("p",l.attempts.length?l.attempts.map(a=>a.bout+": "+a.status+" · "+pretty(l,a.metrics)).join(" / "):"No results recorded"));}content.append(c);}
 }else if(sessionId){
  const s=v.sessions.find(s=>s.id===sessionId);if(!s){sessionId=null;return render(focus);}
  content.append(btn("Back to day",()=>{sessionId=null;render(true);}));
  const c=card(s.label);c.append(el("p",status(s)));if(s.lifecycle==="scheduled")c.append(btn("Start workout",()=>act(m.start(s.id))));
  for(const l of s.lines){const section=el("section",null,{class:"attempt"});section.append(el("h3",l.label),el("p","Planned: "+l.prescription));
   if(l.previous.length){const d=el("details",null);d.append(el("summary","Previous comparable results"));for(const a of l.previous)d.append(el("p",a.date+" · Attempt "+a.bout+" · "+pretty(l,a.metrics)));section.append(d);}
   if(s.lifecycle==="started")section.append(timerControls(s,l));
   for(let b=1;b<=l.bouts;b++){const old=l.attempts.find(a=>a.bout===b),a=el("div",null,{class:"attempt"});a.append(el("h3",(l.kind==="strength"?"Set ":"Attempt ")+b));if(old){a.append(el("p",old.status+" · "+pretty(l,old.metrics)));const d=el("details",null);d.append(el("summary","Edit result"),formFor(s,l,b,old));a.append(d);}else if(s.lifecycle==="started")a.append(formFor(s,l,b,null));else a.append(el("p","Not logged"));section.append(a);}c.append(section);
  }
  if(s.lifecycle==="started"||s.lifecycle==="scheduled"){const d=el("details",null);d.append(el("summary","Finish or mark missed"));const row=el("div",null,{class:"row"});for(const [k,label] of [["completed","Finish completed"],["partial","Finish partial"],["missed","Mark missed"]])row.append(btn(label,()=>{const r=m.close(s.id,k);if(r.ok&&m.timerView(Math.floor(performance.now()))?.sessionId===s.id){m.stopTimer();paintTimer();}act(r);}));d.append(row);c.append(d);}content.append(c);
 }else{
  if(!v.sessions.length){const d=m.program().days.find(x=>x.date===date);content.append(el("p",d?.kind==="rest"?"Planned rest day.":"No workout planned."));}
  for(const s of v.sessions){const c=card(s.label);c.append(el("p",status(s)+" · "+s.completedBouts+"/"+s.plannedBouts+" attempts"));for(const l of s.lines)c.append(el("p",l.label+" · "+l.prescription));c.append(btn(s.lifecycle==="started"?"Resume workout":s.lifecycle==="closed"?"Review workout":"View workout",()=>{sessionId=s.id;render(true);}));content.append(c);}
  content.append(recovery(v));
 }
 if(focus)$("heading").focus();
}
for(const id of ["today","program","progress"])$(id).addEventListener("click",()=>{tab=id;sessionId=null;if(id==="today")date=m.view().date;message("");render(true);});
render();