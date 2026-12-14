// PRIVATE integration only; no production training admission. Mounts inside
// the released app's actual Today and Progress screens, not a new app/route.
import {createPersonalTransaction} from "../runtime/personal-shared-transaction.fixture.mjs";
import {inspectFixture,mutateFixture} from "../runtime/common-transaction.fixture.mjs";
const metricTypes={reps:{kind:"strength",unit:"repetitions",label:"Repetitions",step:"1",max:86400},hold:{kind:"isometric",unit:"s",label:"Hold (seconds)",step:"0.001",max:86400},distance:{kind:"other",unit:"m",label:"Distance (meters)",step:"0.001",max:1000000}};
const id=()=> "fixture-"+crypto.randomUUID();
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
function add(parent,tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;parent.append(e);return e;}
function button(parent,text,fn,primary=false){const b=add(parent,"button",text);b.type="button";b.dataset.bfitFocusAction="true";if(primary)b.className="primary";b.addEventListener("click",fn);return b;}
function field(parent,label,kind,attrs){const l=add(parent,"label",label),x=add(l,kind);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x;}
export function mountPersonalFixture(host,{tab,isCurrent,canRecord}){
 if(location.hostname!=="127.0.0.1"||location.protocol!=="http:"||!host.isConnected||!["Today","Progress"].includes(tab)||host.querySelector("[data-bfit-personal-fixture]"))return;
 const panel=add(host,"section");panel.dataset.bfitPersonalFixture="true";panel.className="bfit-focused-panel";panel.setAttribute("aria-label","Custom workout private test");
 const title=add(panel,"h2","Custom workouts");add(panel,"p","Private test only. Use fictional records.");
 const status=add(panel,"p","Checking saved sessions…");status.setAttribute("role","status");
 const body=add(panel,"div");let state=null,selected=null,busy=false,pending=null;
 const alive=()=>panel.isConnected&&isCurrent();
 const tx=createPersonalTransaction({inspect:()=>inspectFixture(indexedDB),mutate:x=>mutateFixture(indexedDB,x)});
 const writable=()=>alive()&&canRecord()&&tab==="Today";
 function items(){return state.sessions.filter(s=>state.definitions.some(d=>d.sessionId===s.id)).map(s=>({...s,definition:state.definitions.find(d=>d.sessionId===s.id).definition}));}
 function heads(s){return state.report.attemptHeads.filter(a=>a.session===s.id);}
 async function refresh(){const next=await tx.read();if(!alive())return false;if(next.status!=="ready"){status.textContent="Saved workouts need review. Nothing has been reset.";body.replaceChildren();state=null;return false;}state=next;return true;}
 function lock(){for(const e of body.querySelectorAll("button,input,select"))e.disabled=true;}
 async function submit(type,fields,onSaved){
  if(!writable()||busy||pending||!state)return;busy=true;lock();
  pending={command:{id:id(),epoch:1,expectedVersion:state.ledgerVersion,type,...fields},expectedRevision:state.revision};
  await settle(onSaved);
 }
 async function settle(onSaved){
  const result=await tx.submit(pending);
  if(!alive())return;
  busy=false;
  if(!["saved","replayed"].includes(result.status)){
   status.textContent="Save not confirmed. Check the exact action before continuing.";
   body.replaceChildren();
   const controls=add(body,"div");controls.className="bfit-focused-actions";
   button(controls,"Check same save",()=>{if(!writable()||busy)return;busy=true;lock();void settle(onSaved);},true);
   button(controls,"Review saved sessions",async()=>{if(busy)return;busy=true;lock();const ok=await refresh();busy=false;if(!ok)return;pending=null;selected=null;status.textContent="Reviewed saved sessions. No action was repeated.";draw();});
   return;
  }
  pending=null;if(!await refresh())return;
  onSaved?.();status.textContent="Custom workout saved.";draw();
 }
 function schedule(definition,line,plan,revision,date){
  if(!writable())return;
  const order=Math.max(0,...state.sessions.filter(s=>s.date===date).map(s=>s.order))+1;
  const session={id:id(),plan,revision,date,order,kind:"training",lines:[{...line,id:id(),order:1}]};
  void submit("assign",{session,definition},()=>{selected=session.id;});
 }
 function builder(){
  const form=add(body,"form");
  const name=field(form,"Workout name","input",{required:"",maxlength:"80"});
  const movement=field(form,"Exercise","input",{required:"",maxlength:"80"});
  const type=field(form,"Track","select",{});for(const [key,m] of Object.entries(metricTypes)){const option=add(type,"option",m.label);option.value=key;}
  const slots=field(form,"Sets / tracking slots","input",{type:"number",min:"1",max:"20",step:"1",required:""});slots.value="1";
  const date=field(form,"Workout date","input",{type:"date",required:""});date.value=today();
  const controls=add(form,"div");controls.className="bfit-focused-actions";
  const save=button(controls,"Save custom workout",()=>form.requestSubmit(),true);button(controls,"Cancel",()=>draw());
  form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity()||!name.value.trim()||!movement.value.trim()||!Object.hasOwn(metricTypes,type.value))return;
   const def={name:name.value.trim(),movement:movement.value.trim(),metric:type.value};
   schedule(def,{kind:metricTypes[type.value].kind,basis:"total",protocol:id(),bouts:slots.valueAsNumber},id(),1,date.value);
  });
  name.focus();
 }
 function active(s){
  const line=s.lines[0],m=metricTypes[s.definition.metric],observations=heads(s);
  add(body,"h3",s.definition.name);
  add(body,"p",s.date+" · Session "+s.order);
  const controls=add(body,"div");controls.className="bfit-focused-actions";
  button(controls,"Back to custom workouts",()=>{selected=null;draw();});
  if(s.lifecycle==="scheduled"){add(body,"p",s.definition.movement+" · "+line.bouts+" tracking slots");button(controls,"Start custom session",()=>void submit("start",{sessionId:s.id}),true);return;}
  if(s.lifecycle==="closed"){add(body,"p","Session "+s.completion);return;}
  const next=Array.from({length:line.bouts},(_,i)=>i+1).find(n=>!observations.some(a=>a.line===line.id&&a.bout===n));
  if(next===undefined){add(body,"p","All tracking slots recorded.");button(controls,"Finish custom session",()=>void submit("close",{sessionId:s.id,completion:"completed"}),true);return;}
  const form=add(body,"form");form.className="bfit-focused-panel";form.dataset.bfitActiveView="true";
  const prompt=add(form,"h3",s.definition.movement+" · Set "+next+" of "+line.bouts);prompt.tabIndex=-1;
  const input=field(form,m.label,"input",{type:"number",min:"0",max:String(m.max),step:m.step,required:"",inputmode:s.definition.metric==="reps"?"numeric":"decimal"});
  const actions=add(form,"div");actions.className="bfit-focused-actions";
  button(actions,"Save set",()=>form.requestSubmit(),true);
  form.addEventListener("submit",e=>{e.preventDefault();if(!form.reportValidity()||input.value==="")return;
   const attempt={id:id(),tenant:"fixture-local-integration",subject:"fixture-local-person",plan:s.plan,revision:s.revision,session:s.id,line:line.id,bout:next,kind:line.kind,status:"completed",basis:line.basis,protocol:line.protocol,metrics:[{key:s.definition.metric,unit:m.unit,value:input.valueAsNumber}],supersedes:null};
   void submit("log",{attempt});
  });
  if(observations.length)button(actions,"Finish partial session",()=>void submit("close",{sessionId:s.id,completion:"partial"}));
  prompt.focus({preventScroll:true});
 }
 function draw(){
  if(!alive()||!state)return;body.replaceChildren();
  const all=items();
  if(tab==="Progress"){
   add(body,"h3","Custom workout history");
   for(const s of all.filter(s=>s.lifecycle==="closed").sort((a,b)=>b.date.localeCompare(a.date)||b.order-a.order)){
    const row=add(body,"section");add(row,"h4",s.definition.name);add(row,"p",s.date+" · Session "+s.order+" · "+s.completion);
    for(const a of heads(s)){const v=a.metrics[0];if(v)add(row,"p",s.definition.movement+" · Set "+a.bout+": "+v.value+" "+v.unit);}
   }
   if(!all.some(s=>s.lifecycle==="closed"))add(body,"p","No completed custom sessions yet.");return;
  }
  if(!writable()){add(body,"p","Review saved records and safety before continuing.");return;}
  const s=all.find(x=>x.id===selected);if(s){active(s);return;}
  const controls=add(body,"div");controls.className="bfit-focused-actions";button(controls,"Create custom workout",()=>{body.replaceChildren();builder();},true);
  add(body,"h3","Your custom sessions");
  for(const s of all.sort((a,b)=>a.date.localeCompare(b.date)||a.order-b.order)){
   const row=add(body,"section");add(row,"p",s.definition.name+" · "+s.date+" · Session "+s.order+" · "+s.lifecycle);
   button(row,"Open "+s.definition.name+" session "+s.order,()=>{selected=s.id;draw();});
  }
  const templates=[...new Map(all.map(s=>[s.plan+"@"+s.revision,s])).values()];
  if(templates.length){add(body,"h3","Reuse a workout");for(const s of templates)button(body,"Repeat "+s.definition.name+" today",()=>schedule(s.definition,s.lines[0],s.plan,s.revision,today()));}
 }
 void refresh().then(ok=>{if(ok){status.textContent="Your saved custom workouts";draw();}});
}
