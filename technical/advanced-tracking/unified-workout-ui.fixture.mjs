import {createSample} from "./unified-workout.fixture.mjs";
const m=createSample(),$=id=>document.getElementById(id);
const el=(tag,text=null,attrs={})=>{const n=document.createElement(tag);if(text!==null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
const b=(label,fn,disabled=false)=>{const n=el("button",label,{type:"button"});n.disabled=disabled;n.addEventListener("click",fn);return n;};
const say=t=>$("message").textContent=t;
const good=r=>["fixture-applied","fixture-updated","fixture-reviewed"].includes(r.status);
function act(r,success="Sample updated.",focus=true){say(good(r)?success:r.reason??"Review the entry.");if(good(r))render(focus);}
const labels={reps:"Repetitions",load:"Load",rpe:"Perceived effort",strength_direct_set:"Qualifying strength set (0 or 1)",hypertrophy_direct_set:"Qualifying hypertrophy set (0 or 1)",elapsed:"Time",hold:"Hold time",contacts:"Contacts",jump_mark:"Jump mark",wind:"Wind",rest:"Recovery time",distance:"Distance"};
const friendly=s=>s.replace(/^fixture-/,"").replaceAll("-"," ").replaceAll("_"," ");
function card(title){const n=el("section",null,{class:"card"});n.append(el("h2",title));return n;}
function actions(...buttons){const n=el("div",null,{class:"workspace-actions"});n.append(...buttons);return n;}
function recovery(v,out){const n=card("Recovery check-in"),f=el("form"),g=el("div",null,{class:"workspace-fields"});
 const spec=[["sleep","Sleep (hours)",0,24,"0.25"],["fatigue","Fatigue (1 low, 5 high)",1,5,"1"],["soreness","Soreness (1 low, 5 high)",1,5,"1"]];
 const entries=spec.map(([k,label,min,max,step])=>{const l=el("label",label),i=el("input",null,{type:"number",min:String(min),max:String(max),step,inputmode:"decimal"});i.value=v.recovery?.[k]??"";l.append(i);g.append(l);return [k,i];});
 f.append(g,el("p","Optional. Blank means not reported. No readiness score is calculated."),el("button","Save recovery",{type:"submit"}));f.addEventListener("submit",e=>{e.preventDefault();act(m.saveRecovery(Object.fromEntries(entries.map(([k,i])=>[k,i.value.trim()===""?null:Number(i.value)]))),"Recovery saved in this sample.");});n.append(f);out.append(n);
}
function workout(v,out){const s=v.selected;if(!s)return out.append(el("p","Choose a session from Today."));
 const n=card(s.title);n.append(el("p","Step "+s.step+" of "+s.total+(s.round?" · Round "+s.round:"")),el("p",s.raw),el("p",[s.side==="total"?null:s.side+" side",s.segmentRole?friendly(s.segmentRole):null,s.context.loadConvention?friendly(s.context.loadConvention):null].filter(Boolean).join(" · ")));
 const pr=el("progress",null,{max:String(s.total),value:String(s.step),"aria-label":"Position in workout"});n.append(pr);
 if(s.lifecycle==="scheduled")n.append(b("Start workout",()=>act(m.start()),v.paused));
 if(s.lifecycle==="started"||s.previous){
  const f=el("form"),g=el("div",null,{class:"workspace-fields"}),l=el("label","Result status"),status=el("select");
  for(const st of ["completed","partial","skipped",...(["jump","sprint","throw","skill"].includes(s.kind)?["invalid"]:[])])status.append(el("option",st,{value:st}));status.value=s.draft?.status??s.previous?.status??"completed";l.append(status);g.append(l);
  const inputs=s.fields.map(field=>{const l=el("label",(labels[field.key]??friendly(field.key))+" ("+field.unit+")"),i=el("input",null,{type:"number",step:"any",inputmode:"decimal"});i.value=s.draft?s.draft.values[field.key]??"":s.previous?.metrics.find(x=>x.key===field.key)?.value??"";l.append(i);g.append(l);return [field,i];});
  const collect=()=>({status:status.value,values:Object.fromEntries(inputs.map(([field,i])=>[field.key,i.value]))});
  const toggle=()=>{for(const [field,i] of inputs){i.disabled=status.value==="skipped";i.required=field.required&&status.value==="completed";}};
  const capture=()=>{const r=m.edit(collect());say(good(r)?"Draft kept in this open page. Save to record.":r.reason);$("draft-status").textContent=m.view().draftCount+" unsaved result draft(s).";};
  status.addEventListener("change",()=>{toggle();capture();});for(const [,i] of inputs)i.addEventListener("input",capture);toggle();
  f.append(g,el("p",s.previous?"Saving a correction replaces the recorded values; blank removes a prior measurement.":"No results are prefilled."),el("button",s.previous?"Save correction":"Record result",{type:"submit"}));f.addEventListener("submit",e=>{e.preventDefault();const r=m.edit(collect());if(!good(r))return say(r.reason);act(m.save(),"Result recorded in this sample.");});
  n.append(f,b("Discard draft",()=>act(m.discard(),"Draft discarded.")));
  if(s.previous?.status==="completed")n.append(el("p","Optional benchmark review: confirm the exercise setup actually matched. Unreviewed results stay pending."),actions(b("Conditions matched",()=>act(m.reviewBenchmark(s.previous.id,"matched"))),b("Conditions changed",()=>act(m.reviewBenchmark(s.previous.id,"changed")))));
 }
 n.append(actions(b("Previous step",()=>act(m.goStep(s.step-2)),s.step===1),b("Next step",()=>act(m.goStep(s.step)),s.step===s.total)));
 if(["started","scheduled"].includes(s.lifecycle)){const d=el("details");d.append(el("summary","Finish workout"),actions(...["completed","partial","missed"].map(c=>b("Mark "+c,()=>act(m.close(c))))));n.append(d);}
 out.append(n);
}
function progress(v,out){const n=card("Daily workload");if(!v.workload.metrics?.length)n.append(el("p","No mapped workload for this day."));else for(const w of v.workload.metrics)n.append(el("p",friendly(w.measure)+" · "+friendly(w.basis??"total")+" · planned "+w.planned+" "+w.unit+" · recorded "+(w.actualKnownSubtotal===null?"not logged":w.actualKnownSubtotal+" "+w.unit)+(w.actualCompleteTotal===null?" (incomplete coverage)":"")));out.append(n);
 const p=card("Performance history");if(!v.performance?.series?.length)p.append(el("p","No reviewed benchmark results yet."));
 for(const s of v.performance?.series??[]){const detail=v.performance.details.find(d=>d.protocol===s.protocol),c=detail?.context??{};p.append(el("h3",[friendly(c.exercise??"exercise"),friendly(c.equipment??c.drill??c.kind??""),friendly(c.basis??""),c.loadConvention?friendly(c.loadConvention):"",s.protocol.match(/-reps-(\d+)$/)?.[1]?"Reps: "+s.protocol.match(/-reps-(\d+)$/)[1]:""].filter(Boolean).join(" · ")),el("p","Best reviewed: "+(s.best===null?"not established":s.best+" "+s.unit)+" · "+s.validCount+" reviewed · "+s.pendingCount+" pending · "+s.invalidCount+" invalid"));}
 p.append(el("p","Results are context-specific and not certified records."));out.append(p);
}
function render(focus=false){const v=m.view(),out=$("content");out.replaceChildren();$("heading").textContent=v.tab;
 $("nav").replaceChildren(...["Today","Program","Workout","Progress","Recovery"].map(t=>{const x=b(t,()=>act(m.navigate(t)),t==="Workout"&&!v.selected);if(t===v.tab)x.setAttribute("aria-current","page");return x;}));
 const date=el("label","Sample date",{class:"workspace-date"}),select=el("select");for(const d of v.calendar)select.append(el("option",d.date+" · "+(d.kind==="training-candidate"?"Training":d.kind==="rest"?"Rest":"Unplanned"),{value:d.date}));select.value=v.date;select.addEventListener("change",()=>act(m.navigate(v.tab==="Workout"?"Today":v.tab,select.value)));date.append(select);out.append(date,el("p",v.draftCount+" unsaved result draft(s).",{id:"draft-status",class:"workspace-draft"}));
 if(v.paused){const n=el("section",null,{class:"workspace-pause"});n.append(el("p","Sample logging paused. If you have pain, stop the affected exercise and seek appropriate professional guidance. Resuming this sample is not medical clearance."),b("Resume sample logging",()=>act(m.resume(true))));out.append(n);}
 else out.append(b("Pause sample logging",()=>act(m.pause())));
 if(v.tab==="Today"){if(!v.sessions.length)out.append(el("p",v.calendar.find(d=>d.date===v.date).kind==="rest"?"Planned rest day.":"No workout planned."));for(const s of v.sessions){const n=card(s.title);n.append(el("p",friendly(s.purpose)+" · "+s.status.completedBouts+"/"+s.status.plannedBouts+" completed"),b("Open workout",()=>act(m.openSession(s.id))));out.append(n);}}
 else if(v.tab==="Program"){const n=card("Original program");n.append(el("pre",v.source||"No program written.",{class:"workspace-source"}));out.append(n);}
 else if(v.tab==="Workout")workout(v,out);else if(v.tab==="Progress")progress(v,out);else if(v.tab==="Recovery")recovery(v,out);
 if(focus)$("heading").focus();
}
render();