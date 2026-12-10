// Shared guided editor for the isolated durable workspace. Preview never commits.
import {contextSpec,buildContext} from "./guided-context.fixture.mjs";
import {compile} from "./multisession-day.fixture.mjs";
export function createDurableEditor({el,button,card,say,preview,write}){
 const friendly=x=>String(x).replace(/^fixture-/,"").replaceAll("-"," ");
 function fields(line,n){
  const spec=contextSpec(line);if(!spec){n.append(el("p","Unsupported prescription. Keep the original source and revise it explicitly."));return null;}
  const inputs=spec.fields.map(f=>{
   const label=el("label",f.label+(f.optional?" (optional)":"")),i=el(f.type==="select"?"select":"input",null,f.type==="number"?{type:"number",step:"any",min:String(f.min),max:String(f.max)}:f.type==="label"?{type:"text",maxlength:"50"}:{});
   if(f.type==="select"){i.append(el("option","Choose…",{value:""}));for(const o of f.options)i.append(el("option",friendly(o),{value:o}));}
   i.setAttribute("aria-label",f.label+(f.optional?" (optional)":""));label.append(i);n.append(label);return [f.key,i];
  });
  return ()=>buildContext(line,Object.fromEntries(inputs.map(([k,i])=>[k,i.value])));
 }
 function confirmation(parent,type,values,version,summary){
  const request=JSON.parse(JSON.stringify(values)),n=card("Review before saving");
  n.append(el("p",summary),el("pre",JSON.stringify(request,null,2),{class:"workspace-source"}));
  const confirm=button("Confirm "+(type==="assign-day"?"generated workout":type==="revise-day"?"program revision":"session-only change"),()=>write(type,request,version),true);
  const check=button("Validate preview",async()=>{
   check.disabled=true;confirm.disabled=true;
   try{const r=await preview(type,request,version);if(r.status==="fixture-validated"&&r.version===version+1){say("Preview validated. Confirm to save.");confirm.disabled=false;}else say("Preview needs review. Nothing saved.");}
   catch{say("Preview unavailable. Nothing saved.");}finally{check.disabled=false;}
  });
  n.append(check,confirm);parent.replaceChildren(n);
 }
 function program(r,out){
  const d=r.day,date=d.date,p=d.source,n=card("Program editor");
  if(d.workout.sessions?.length){
   n.append(el("p","Current assigned revision "+p.dayRevision),el("pre",p.raw,{class:"workspace-source"}));
   for(const old of d.priorRevisions??[]) {const detail=el("details");detail.append(el("summary","Prior revision "+old.revision),el("pre",old.raw,{class:"workspace-source"}));n.append(detail);}
   if(r.paused.includes(date)||d.workout.sessions.some(s=>s.status.lifecycle!=="scheduled")||r.drafts.some(x=>x.date===date)){n.append(el("p","This assignment is locked. Started or paused sessions and recorded history cannot be revised here."));out.append(n);return;}
   const lab=el("label","Revised program text"),area=el("textarea",null,{rows:"7",maxlength:"16000"}),review=el("div");area.value=p.raw;lab.append(area);
   n.append(el("p","Only untouched assigned days with the same session titles, order and purpose are eligible. All physical exercise lines are replaced; stale offline results require review."),lab,button("Review revised prescription",()=>{
    review.replaceChildren();const raw=area.value,c=compile({dayId:p.dayId,localDate:date,raw});
    if(raw===p.raw||c.status!=="candidate"||c.dayType!=="training-candidate")return say("Change the prescription and use explicit supported notation; ambiguous revisions are held.");
    const forms=[],results=el("div");let supported=true;
    for(const l of c.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines))){const f=el("fieldset");f.append(el("legend",l.raw));const get=fields(l,f);if(!get)supported=false;else forms.push(get);review.append(f);}
    if(supported&&forms.length)review.append(button("Preview revised workout",()=>{const rows=forms.map(f=>f()),bad=rows.find(x=>x.status!=="fixture-context");if(bad)return say(bad.reason);confirmation(results,"revise-day",{date,priorRevision:p.dayRevision,raw,resolutions:[],rows:rows.map(x=>x.row),confirmed:true},r.version,"Review replacement of this untouched assigned day. Prior prescriptions are retained; no recorded work is changed.");}));
    review.append(results);
    review.addEventListener("input",e=>{if(e.target.closest("fieldset"))results.replaceChildren();});
   }),review);
   area.addEventListener("input",()=>review.replaceChildren());out.append(n);return;
  }
  const label=el("label","Program text"),area=el("textarea",null,{rows:"7",maxlength:"16000"});area.value=p.raw??"";label.append(area);n.append(label,button("Save program draft",()=>write("save-day",{date,raw:area.value},r.version)));
  const review=el("div");n.append(review);area.addEventListener("input",()=>{review.hidden=area.value!==p.raw;});
  if(p.saved){
   if(p.candidate.dayType==="rest")review.append(el("p","Planned rest day."));
   else{
    const lines=p.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines)),choices=[];
    for(const l of lines){review.append(el("p",l.raw));const q=l.interpretation,w=q.warnings?.[0];if(q.warnings?.length)review.append(el("p",q.warnings.join("; ")));
     const options=q.warnings?.length===1?(w==="confirm exercise identity and rep basis"?["total"]:w==="confirm whether final recovery is included"?["include","omit"]:w==="intensity reference unspecified"&&q.context.basis==="total"?["mvc"]:[]):[];
     if(options.length){const lab=el("label","Interpretation line "+l.sourceLine),i=el("select");i.append(el("option","Choose…",{value:""}));for(const o of options)i.append(el("option",o,{value:o}));i.value=p.review?.resolutions.find(x=>x.line===l.sourceLine)?.choice??"";lab.append(i);review.append(lab);choices.push([l.sourceLine,i]);}
    }
    const context=el("div");
    for(const [,i] of choices)i.addEventListener("change",()=>{context.hidden=true;});
    review.append(button("Confirm interpretation",()=>write("review-day",{date,resolutions:choices.filter(([,i])=>i.value).map(([line,i])=>({line,choice:i.value}))},r.version)),context);
    if(p.review){
     const all=p.review.candidate.sessions.flatMap(s=>s.blocks.flatMap(b=>b.lines)),forms=[],results=el("div");let supported=all.length>0;
     for(const l of all){const f=el("fieldset");f.append(el("legend",l.raw));const get=fields(l,f);if(!get)supported=false;else forms.push(get);context.append(f);}
     if(supported)context.append(button("Preview workout",()=>{const rows=forms.map(f=>f());const bad=rows.find(x=>x.status!=="fixture-context");if(bad)return say(bad.reason);confirmation(results,"assign-day",{date,rows:rows.map(x=>x.row),confirmed:true},r.version,"Review the exact context and source before generating.");}));
     context.append(results);context.addEventListener("input",e=>{if(e.target.closest("fieldset"))results.replaceChildren();});
    }
   }
  }out.append(n);
 }
 function adjustments(r,s,t,l,out){
  if(s.status.lifecycle!=="started"||r.paused.includes(r.day.date)||l.extraReason)return;
  const n=card("Adjust workout"),result=el("div"),editor=el("div"),target={date:r.day.date,sessionId:s.id,lineId:l.id,bout:t.bout};
  n.append(el("p","Changes apply to this session only. Original programming is preserved."));
  n.append(button("Add extra bout",()=>{editor.replaceChildren();confirmation(result,"adjust",{...target,reason:"extra-set",raw:null,reviewRow:null,confirmed:true},r.version,"Add a separate unlogged bout with the selected setup.");}));
  for(const [label,reason] of [["Add exercise","extra-exercise"],["Replace bout","substitution"]])n.append(button(label,()=>{
   result.replaceChildren();editor.replaceChildren();const lab=el("label","Adjustment prescription"),raw=el("input",null,{type:"text",maxlength:"1000"}),context=el("div");lab.append(raw);editor.append(lab,button("Review adjustment exercise",()=>{
    context.replaceChildren();result.replaceChildren();
    const text=raw.value;if(/[\r\n]/.test(text))return say("Enter one exercise.");
    const c=compile({dayId:"fixture-adjustment",localDate:r.day.date,raw:"Session 1\n"+text}),b=c.sessions?.[0]?.blocks;
    if(c.status!=="candidate"||c.sessions.length!==1||b?.length!==1||b[0].type!=="ordinary"||b[0].lines.length!==1)return say("Review one supported exercise.");
    const f=el("fieldset"),get=fields(b[0].lines[0],f);context.append(f);
    if(get)context.append(button("Preview adjustment",()=>{const row=get();if(row.status!=="fixture-context")return say(row.reason);confirmation(result,"adjust",{...target,reason,raw:text,reviewRow:row.row,confirmed:true},r.version,reason==="substitution"?"Original bout is marked skipped; replacement remains unlogged.":"Additional work is not prescribed volume.");}));
   }),context);
   raw.addEventListener("input",()=>{context.replaceChildren();result.replaceChildren();});context.addEventListener("input",()=>result.replaceChildren());
  }));
  n.append(editor,result);out.append(n);
 }
 return {program,adjustments};
}
