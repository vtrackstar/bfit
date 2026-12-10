import {createSample} from "./unified-workout.fixture.mjs";
import {contextSpec,buildContext} from "./guided-context.fixture.mjs";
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
 const entries=spec.map(([k,label,min,max,step])=>{const l=el("label",label),i=el("input",null,{type:"number",min:String(min),max:String(max),step,inputmode:"decimal"});i.value=v.recoveryDraft?.[k]??v.recovery?.[k]??"";l.append(i);g.append(l);return [k,i];});
 const capture=()=>m.editRecovery(Object.fromEntries(entries.map(([k,i])=>[k,i.value])));for(const [,i] of entries)i.addEventListener("input",capture);
 f.append(g,el("p","Optional. Blank means not reported. No readiness score is calculated."),el("button","Save recovery",{type:"submit"}));f.addEventListener("submit",e=>{e.preventDefault();act(m.saveRecovery(Object.fromEntries(entries.map(([k,i])=>[k,i.value.trim()===""?null:Number(i.value)]))),"Recovery saved in this sample.");});n.append(f,b("Discard recovery draft",()=>act(m.discardRecovery())));out.append(n);
}
function program(v,out){
 const n=card("Program editor"),p=v.program;
 if(p.assigned){n.append(el("p","Assigned workouts are locked in this sample. Original prescription:"),el("pre",v.source,{class:"workspace-source"}));out.append(n);return;}
 const label=el("label","Write your workout"),area=el("textarea",null,{rows:"8",maxlength:"16000",placeholder:"Session 1: Strength\nSquat 3x5 @60 kg total"});area.value=p.draft??v.source;area.style.width="100%";label.append(area);n.append(label);
 area.addEventListener("input",()=>{const r=m.editProgram(area.value);say(good(r)?"Program draft kept in this page. Save before review.":r.reason);});
 n.append(actions(b("Save draft",()=>{const r=m.editProgram(area.value);if(!good(r))return say(r.reason);act(m.saveProgram(),"Draft saved. Review the interpretation.");}),b("Discard draft",()=>act(m.discardProgram()))));
 if(!p.saved||p.draft!==null){out.append(n);return;}
 const candidate=p.candidate,lines=candidate?.sessions?.flatMap(s=>s.blocks.flatMap(b=>b.lines))??[];
 if(candidate?.dayType==="rest"){n.append(el("p","Planned rest. No workout is generated."));out.append(n);return;}
 const choices=[];
 for(const l of lines){const q=l.interpretation;n.append(el("h3",l.raw));if(q.warnings?.length)n.append(el("p",q.warnings.join("; ")));
  const w=q.warnings?.[0],opts=q.warnings?.length===1?(w==="confirm exercise identity and rep basis"?["total"]:w==="confirm whether final recovery is included"?["include","omit"]:w==="intensity reference unspecified"&&q.context.basis==="total"?["mvc"]:[]):[];
  if(opts.length){const lab=el("label","Resolve line "+l.sourceLine),sel=el("select");sel.append(el("option","Choose…",{value:""}));for(const o of opts)sel.append(el("option",o,{value:o}));lab.append(sel);n.append(lab);choices.push([l.sourceLine,sel]);}
 }
 n.append(b("Confirm interpretation",()=>act(m.reviewProgram(choices.filter(([,s])=>s.value).map(([line,s])=>({line,choice:s.value}))),"Interpretation reviewed. Confirm exercise context next.")));
 if(p.review&&!p.preview){
  const reviewed=p.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines));
  const forms=[];let supported=reviewed.length>0;
  for(const l of reviewed){
   const c=el("fieldset");c.append(el("legend",l.raw));const spec=contextSpec(l);
   if(!spec){supported=false;c.append(el("p","This prescription is not yet supported for execution. Keep the original text and review the unsupported details."));n.append(c);continue;}
   const fields=spec.fields.map(f=>{
    const label=el("label",f.label+(f.optional?" (optional)":"")),i=el(f.type==="select"?"select":"input",null,f.type==="number"?{type:"number",step:"any",min:String(f.min),max:String(f.max),inputmode:"decimal"}:f.type==="label"?{type:"text",maxlength:"50"}:{});
    if(f.type==="select"){i.append(el("option","Choose…",{value:""}));for(const o of f.options)i.append(el("option",friendly(o),{value:o}));}
    i.value=p.contextDrafts[l.id]?.[f.key]??"";label.append(i);c.append(label);return [f.key,i];
   });
   const collect=()=>Object.fromEntries(fields.map(([k,i])=>[k,i.value]));
   for(const [,i] of fields)i.addEventListener(i.tagName==="SELECT"?"change":"input",()=>{const r=m.editContext(l.id,collect());say(good(r)?"Context draft kept in this page.":r.reason);});
   forms.push(()=>buildContext(l,collect()));n.append(c);
  }
  if(supported)n.append(b("Preview generated workout",()=>{const results=forms.map(f=>f());const bad=results.find(x=>x.status!=="fixture-context");if(bad)return say(bad.reason);const r=m.previewProgram(results.map(x=>x.row));if(r.status!=="fixture-executable-preview")return say(r.reason);say("Preview ready. Confirm separately.");render(true);}));
 }
 if(p.preview){const c=card("Reviewed workout preview");for(const s of p.preview.sessions){c.append(el("p",p.preview.sessionMeta.find(x=>x.id===s.id).title+" · "+s.lines.reduce((n,l)=>n+l.bouts,0)+" bouts"));for(const l of s.lines){const a=p.preview.catalog.find(x=>x.lineId===l.id);c.append(el("p",a.raw+" · "+l.basis+" · "+l.bouts+" bouts"),el("p",Object.entries(a.context).filter(([k])=>k!=="kind").map(([k,val])=>friendly(k)+": "+(val===null?"unspecified":typeof val==="string"?friendly(val):String(val))).join(" · ")));}}c.append(actions(b("Back to context review",()=>act(m.discardPreview())),b("Confirm and generate workouts",()=>act(m.generateProgram(p.preview.token,true),"Sample workouts generated."))));n.append(c);}
 out.append(n);
}
let tick=null;
const now=()=>Math.floor(performance.now());
function paintTimer(){const t=m.timerView(now()),n=$("timer-display");if(n)n.textContent=t.status==="idle"?"No active timer":t.status==="review"?t.reason:(t.role??"interval")+" · "+t.secondsRemaining+" s · "+t.status;if(t.status!=="running"&&tick!==null){clearInterval(tick);tick=null;}}
function timerAction(r){if(r.status==="review")say(r.reason);else{say("Timer only. No result recorded.");if(r.status==="running"&&tick===null)tick=setInterval(paintTimer,1000);}paintTimer();}
function timerPanel(v,out){const n=card("Optional timer");n.append(el("p",null,{id:"timer-display",role:"timer"}));const s=v.selected;
 if(s?.lifecycle==="started"&&!v.paused){const lab=el("label","Rest seconds"),i=el("input",null,{type:"number",min:"1",max:"7200",step:"1",value:"90"});lab.append(i);n.append(lab,b("Start rest timer",()=>timerAction(m.startTimer({mode:"rest",seconds:Number(i.value),now:now()}))));if(typeof s.context.finalRecovery==="boolean")n.append(b("Start interval sequence",()=>timerAction(m.startTimer({mode:"interval",now:now()}))));}
 n.append(actions(b("Pause timer",()=>timerAction(m.pauseTimer(now()))),b("Resume timer",()=>timerAction(m.resumeTimer(now()))),b("Stop timer",()=>timerAction(m.stopTimer()))));out.append(n);
}
function adjustmentPanel(v,out){
 const s=v.selected;if(!s||s.lifecycle!=="started"||s.extraReason||v.paused)return;
 const d=s.change,n=el("details");n.open=!!d;n.append(el("summary","Adjust this workout"),el("p","Changes apply only to this session. The original prescription stays intact."));
 if(!d){n.append(actions(b("Add one extra bout",()=>act(m.previewChange({reason:"extra-set"}))),b("Add another exercise",()=>act(m.editChange({reason:"extra-exercise"}))),b("Replace this bout",()=>act(m.editChange({reason:"substitution"})))));}
 else if(d.preview){
  n.append(el("h3","Review "+friendly(d.reason)),el("p",d.preview.raw),el("p",Object.entries(d.preview.context).filter(([k])=>k!=="kind").map(([k,val])=>friendly(k)+": "+(val===null?"unspecified":typeof val==="string"?friendly(val):String(val))).join(" · ")),el("p",d.reason==="substitution"?"Confirming marks the original bout skipped and creates a separate replacement. It does not record the replacement as performed.":"Confirming adds a separate unlogged bout. It does not change the prescribed workload."),actions(b("Cancel adjustment",()=>act(m.discardChange())),b("Confirm session-only change",()=>act(m.confirmChange(d.preview.token,true),"Adjustment added. Record the actual result."))));
 }else{
  n.append(el("h3",friendly(d.reason)));const lab=el("label","One explicit exercise prescription"),i=el("input",null,{type:"text",maxlength:"1000",placeholder:"Squat 1x5 @60 kg total"});i.value=d.raw;lab.append(i);n.append(lab);
  i.addEventListener("input",()=>{const r=m.editChange({reason:d.reason,raw:i.value});say(good(r)?"Adjustment draft kept in this page. Review the current text.":r.reason);const c=$("adjustment-context");if(c)c.hidden=true;});
  n.append(actions(b("Review exercise",()=>{const r=m.editChange({reason:d.reason,raw:i.value});if(!good(r))return say(r.reason);act(m.inspectChange());}),b("Cancel adjustment",()=>act(m.discardChange()))));
  if(d.line){
   const spec=contextSpec(d.line),c=el("fieldset",null,{id:"adjustment-context"});c.append(el("legend","Confirm replacement or additional exercise context"));
   if(!spec)c.append(el("p","This prescription requires unsupported context. Use one explicitly reviewed total-basis bout."));
   else{
    const fields=spec.fields.map(f=>{
     const label=el("label",f.label+(f.optional?" (optional)":"")),i=el(f.type==="select"?"select":"input",null,f.type==="number"?{type:"number",step:"any",min:String(f.min),max:String(f.max),inputmode:"decimal"}:f.type==="label"?{type:"text",maxlength:"50"}:{});
     if(f.type==="select"){i.append(el("option","Choose…",{value:""}));for(const o of f.options)i.append(el("option",friendly(o),{value:o}));}
     i.value=d.values[f.key]??"";label.append(i);c.append(label);return [f.key,i];
    });
    const collect=()=>Object.fromEntries(fields.map(([k,i])=>[k,i.value]));for(const [,i] of fields)i.addEventListener(i.tagName==="SELECT"?"change":"input",()=>{const r=m.editChangeContext(collect());say(good(r)?"Context draft kept in this page.":r.reason);});
    c.append(b("Preview change",()=>{const values=collect(),built=buildContext(d.line,values);if(built.status!=="fixture-context")return say(built.reason);const saved=m.editChangeContext(values);if(!good(saved))return say(saved.reason);act(m.previewChange({reason:d.reason,reviewRow:built.row}));}));
   }
   n.append(c);
  }
 }
 out.append(n);
}
function workout(v,out){const s=v.selected;if(!s)return out.append(el("p","Choose a session from Today."));
 const n=card(s.title);n.append(el("p","Step "+s.step+" of "+s.total+(s.round?" · Round "+s.round:"")),el("p",s.raw),el("p",[s.side==="total"?null:s.side+" side",s.segmentRole?friendly(s.segmentRole):null,s.context.loadConvention?friendly(s.context.loadConvention):null].filter(Boolean).join(" · ")));
 if(s.extraReason)n.append(el("p","Session-only adjustment · "+friendly(s.extraReason)+(s.replacesBout?" · replaces prescribed bout "+s.replacesBout:"")));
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
 out.append(n);adjustmentPanel(v,out);
}
function progress(v,out){const n=card("Daily workload");if(!v.workload.metrics?.length)n.append(el("p","No mapped workload for this day."));else for(const w of v.workload.metrics)n.append(el("p",friendly(w.measure)+" · "+friendly(w.basis??"total")+" · planned "+w.planned+" "+w.unit+" · recorded "+(w.actualKnownSubtotal===null?"not logged":w.actualKnownSubtotal+" "+w.unit)+(w.plannedRows>0&&w.actualCompleteTotal===null?" (incomplete coverage)":"")+(w.extraRows?" · additional work: "+(w.extraKnownSubtotal===null?"not logged":w.extraKnownSubtotal+" "+w.unit):"")));out.append(n);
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
 else if(v.tab==="Program")program(v,out);
 else if(v.tab==="Workout")workout(v,out);else if(v.tab==="Progress")progress(v,out);else if(v.tab==="Recovery")recovery(v,out);
 timerPanel(v,out);paintTimer();if(focus)$("heading").focus();
}
render();