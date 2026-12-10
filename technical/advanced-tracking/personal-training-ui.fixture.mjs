import {createPersonal} from "./personal-training-view.fixture.mjs";
const model=createPersonal(),content=document.getElementById("content"),message=document.getElementById("message"),heading=document.getElementById("heading"),summary=document.getElementById("summary");
let tab="today",active=null;
function el(tag,text,attrs={}){const node=document.createElement(tag);if(text!==null)node.textContent=text;for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);return node;}
function btn(text,action,primary=false){const b=el("button",text,{type:"button",...(primary?{class:"primary"}:{})});b.addEventListener("click",action);return b;}
function act(result){message.textContent=result.message;if(result.ok)render(true);}
function status(s){return s.completion==="completed"?"Completed":s.completion==="partial"?"Partial":s.completion==="missed"?"Missed":s.lifecycle==="started"?"In progress":"Not started";}
function attemptForm(s,l,bout){const prev=l.attempts.find(a=>a.bout===bout),section=el("div",null,{class:"attempt"});section.append(el("h3",(l.kind==="strength"?"Set ":"Attempt ")+bout));
 const form=el("form",null);const resultLabel=el("label","Actual result ("+l.unit+")"),input=el("input",null,{type:"number",min:"0",max:"10000",step:l.kind==="strength"?"1":"any",inputmode:l.kind==="strength"?"numeric":"decimal"});if(prev&&prev.value!==null)input.value=prev.value;resultLabel.append(input);
 const stateLabel=el("label","Result status"),select=el("select",null);for(const [value,label] of [["completed","Completed"],["partial","Partial"],["skipped","Skipped"]])select.append(el("option",label,{value}));select.value=prev?.status??"completed";stateLabel.append(select);const toggle=()=>{input.disabled=select.value==="skipped";input.required=!input.disabled;};select.addEventListener("change",toggle);toggle();
 form.append(resultLabel,stateLabel,el("button",prev?"Save correction":"Record result",{type:"submit",class:"primary"}));
 form.addEventListener("submit",e=>{e.preventDefault();const value=select.value==="skipped"?null:input.value.trim()===""?null:Number(input.value);act(model.log({sessionId:s.id,lineId:l.id,bout,value,status:select.value,correct:Boolean(prev)}));});
 if(prev){section.append(el("p",prev.status==="skipped"?"Skipped":(prev.value??"Not measured")+" "+l.unit+" · "+prev.status,{class:"sub"}));const d=el("details",null);d.append(el("summary","Edit result"),form);section.append(d);}else if(s.lifecycle==="started"){section.append(form);}return section;
}
function render(focus=false){
 const v=model.view();content.replaceChildren();heading.textContent=tab==="today"?(active?"Workout":"Today"):"Progress";
 summary.textContent="Sample day · "+v.date+" · "+v.day.completedSessions+" of "+v.day.scheduledSessions+" sessions completed";
 for(const [id,name] of [["today-nav","today"],["progress-nav","progress"]]){const b=document.getElementById(id);if(tab===name)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
 if(tab==="progress"){
  for(const s of v.sessions){const c=el("section",null,{class:"card"});c.append(el("h2",s.label),el("p",status(s)+" · "+s.completedBouts+"/"+s.plannedBouts+" prescribed attempts completed"),el("progress",null,{value:s.completedBouts,max:s.plannedBouts,"aria-label":s.label+" completion"}));for(const l of s.lines)c.append(el("p",l.label+": "+(l.attempts.length?l.attempts.map(a=>a.status==="skipped"?"Skipped":(a.value??"Unmeasured")+" "+l.unit).join(" / "):"No results yet")));content.append(c);}
 }else if(active){
  const s=v.sessions.find(x=>x.id===active);if(!s){active=null;return render(focus);}content.append(btn("Back to Today",()=>{active=null;render(true);}));
  const c=el("section",null,{class:"card"});c.append(el("h2",s.label),el("p",status(s),{class:"sub"}));
  if(s.lifecycle==="scheduled")c.append(btn("Start workout",()=>act(model.start(s.id)),true));
  for(const l of s.lines){c.append(el("h3",l.label),el("p","Planned: "+l.prescription,{class:"sub"}));for(let bout=1;bout<=l.bouts;bout++)c.append(attemptForm(s,l,bout));}
  if(s.lifecycle==="started"||s.lifecycle==="scheduled"){const d=el("details",null);d.append(el("summary","Finish or mark missed"));const row=el("div",null,{class:"row"});for(const [key,label] of [["completed","Finish completed"],["partial","Finish partial"],["missed","Mark missed"]])row.append(btn(label,()=>act(model.close(s.id,key))));d.append(row);c.append(d);}content.append(c);
 }else for(const s of v.sessions){const c=el("section",null,{class:"card"});c.append(el("h2",s.label),el("p",status(s)+" · "+s.completedBouts+"/"+s.plannedBouts+" attempts",{class:"sub"}));for(const l of s.lines)c.append(el("p",l.label+" · "+l.prescription));c.append(btn(s.lifecycle==="started"?"Resume workout":s.lifecycle==="closed"?"Review workout":"View workout",()=>{active=s.id;render(true);},true));content.append(c);}
 if(focus)heading.focus();
}
for(const [id,name] of [["today-nav","today"],["progress-nav","progress"]])document.getElementById(id).addEventListener("click",()=>{tab=name;active=null;message.textContent="";render(true);});
render();