// Isolated assembled app UI; no actual private delivery or customer data.
import {openPersonalizedFixture,previewDigest} from "/technical/native-reliability/common-personalized-adapter.fixture.mjs";
import {nextScheduledRow} from "/technical/app-integration/personalized-structure.fixture.mjs";
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")throw Error("Fictional loopback only");
const owner="fixture-client",ref={schema:1,kind:"personalized",planId:"fixture-plan-ui",instanceId:"fixture-instance-ui",revision:"fixture-r1",parentRevision:null,adapter:"fixture-personalized-adapter"},raw=JSON.stringify(ref),hash="a".repeat(64);
const emptyVars={reps:null,load:null,effort:null,tempo:null,restSeconds:null};
const measureLabels={strength_direct_sets:"strength sets",hypertrophy_direct_sets:"muscle-building sets",mobility_active:"active mobility",conditioning_work:"work interval",conditioning_rest:"recovery interval",acceleration_distance:"acceleration distance",sprint_run_in:"sprint run-in distance",carry_distance:"carry distance",carry_duration:"carry time",reactive_agility:"agility trials"};
const measureName=m=>measureLabels[m]??m.replaceAll("_"," ");
const blockNames={superset:"Superset — alternate the paired exercises in the order shown.",circuit:"Circuit — follow the listed exercises in order.",interval:"Interval — follow the work and recovery periods in order.",straight:"Straight sets — finish the listed set before moving on."};
const names={"fixture-strength-a":"Example strength movement A","fixture-strength-b":"Example strength movement B","fixture-interval":"Example work interval","fixture-recovery":"Example recovery interval"};
const row=(key,exercise,measure,unit,target,variables=emptyVars)=>({id:"fixture-"+key,exercise,catalogHash:hash,role:"practice",context:"fixture-context",decision:"fixture-decision",metrics:[{measure,unit,target}],variables});
const rows=[row("a","fixture-strength-a","strength_direct_sets","sets",1,{...emptyVars,reps:{min:6,max:8},load:{unit:"kg",value:20},effort:{scale:"RPE",value:7},restSeconds:45}),row("b","fixture-strength-b","strength_direct_sets","sets",1,{...emptyVars,reps:{min:6,max:8}}),row("work","fixture-interval","conditioning_work","seconds",30),row("rest","fixture-recovery","conditioning_rest","seconds",60)];
const session={id:"fixture-session-ui",rows,blocks:[{id:"fixture-block-1",kind:"superset",rounds:[[rows[0].id,rows[1].id]],restAfterSeconds:60},{id:"fixture-block-2",kind:"interval",rounds:[[rows[2].id,rows[3].id]],restAfterSeconds:null}]};
const snapshot={reference:ref,approval:"fixture-approval-ui",sessions:[session],external:[{id:"fixture-external-ui",week:1,day:1,measure:"aerobic_qualifying_time",unit:"seconds",amount:null,role:"maintain",context:"fixture-external-context",source:"external",decision:"fixture-decision"}]};
const broker={owner,reference:ref,snapshot,exerciseIds:Object.keys(names),exerciseHashes:Object.fromEntries(Object.keys(names).map(k=>[k,hash])),approvedFixture:true,adapterAdmitted:true,eligibility:"active",termsMatched:true,paymentVerified:true,privateDeliveryVerified:true};
// A second separately approved fictional revision contains a NEW session, not migrated completion credit.
const ref2={...ref,revision:"fixture-r2",parentRevision:ref.revision},raw2=JSON.stringify(ref2);
Object.assign(names,{"fixture-mobility":"Example active mobility","fixture-sprint":"Example sprint segment","fixture-carry":"Example loaded carry","fixture-agility":"Example agility practice"});
const mixedRows=[
 row("mobility","fixture-mobility","mobility_active","repetitions",6,{...emptyVars,tempo:[2,1,2,0]}),
 {...row("sprint","fixture-sprint","acceleration_distance","meters",20),metrics:[{measure:"acceleration_distance",unit:"meters",target:20},{measure:"sprint_run_in",unit:"meters",target:10}]},
 {...row("carry","fixture-carry","carry_distance","meters",15,{...emptyVars,load:{unit:"kg",value:10}}),metrics:[{measure:"carry_distance",unit:"meters",target:15},{measure:"carry_duration",unit:"seconds",target:20}]},
 row("agility","fixture-agility","reactive_agility","trials",3)
];
const mixed={id:"fixture-session-mixed",rows:mixedRows,blocks:[{id:"fixture-mixed-block",kind:"circuit",rounds:[mixedRows.map(r=>r.id)],restAfterSeconds:null}]};
const snapshot2={reference:ref2,approval:"fixture-approval-ui-r2",sessions:[mixed],external:snapshot.external};
const broker2={...broker,reference:ref2,snapshot:snapshot2,exerciseIds:Object.keys(names),exerciseHashes:Object.fromEntries(Object.keys(names).map(k=>[k,hash]))};
const delivery=r=>JSON.stringify(r)===raw?broker:JSON.stringify(r)===raw2?broker2:null;
const authority=openPersonalizedFixture({idb:indexedDB,L:BFitSafetyLedger,owner,resolve:delivery,online:()=>navigator.onLine,confirmed:true});
const root=document.getElementById("screen"),status=document.getElementById("status");
let q=null,recovery=null,preview=null,busy=false,deadline=null,timerDone=false,timerKind=null,restKey=null,timerHandle=null;
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
const say=t=>{status.textContent=t;};
function section(title,description){const s=el("section"),heading=el("h2",title);heading.tabIndex=-1;s.append(heading);if(description)s.append(el("p",description));root.append(s);return s;}
function button(host,label,fn,cls="action"){const b=el("button",label);b.type="button";b.className=cls;b.onclick=()=>void execute(fn);host.append(b);return b;}
function input(host,label,{type="number",min=0,max=100000,step=1,required=false}={}){const l=el("label",label),n=el("input");n.type=type;if(type==="number"){n.min=min;n.max=max;n.step=step;n.inputMode="decimal";}n.required=required;l.append(n);host.append(l);return n;}
function select(host,label,options){const l=el("label",label),n=el("select");n.setAttribute("aria-label",label);for(const [value,title] of options){const o=el("option",title);o.value=value;n.append(o);}l.append(n);host.append(l);return n;}
function tick(host,label){const l=el("label"),n=el("input");n.type="checkbox";l.append(n,document.createTextNode(label));host.append(l);return n;}
function freeze(v){for(const n of root.querySelectorAll("button"))n.disabled=v;}
function focusSection(title){const h=[...root.querySelectorAll("h2")].find(n=>n.textContent===title);h?.focus();}
function focusNext(){const w=q?.state?.active;if(blocked()){root.querySelector("h2")?.focus();return;}const row=w?.rows.find(x=>x.id===nextScheduledRow(w));focusSection(w?(row?names[row.exercise]:"Finish workout"):"Your workout");}
async function execute(fn){if(busy)return;busy=true;freeze(true);try{await fn();}catch(e){say("Action needs review. Do not repeat it or continue training until the saved record is confirmed.");await refresh();}finally{busy=false;freeze(false);}}
let renderedKey=null;
async function refresh(force=true){
 try{q=await authority.inspect();recovery=await authority.review();}catch{q=null;recovery=null;}
 const key=JSON.stringify([q?.revision,q?.ok,q?.requiresReview,q?.safety?.blocked,recovery?.status,navigator.onLine]);
 if(force||renderedKey!==key){renderedKey=key;draw();}
}
function blocked(){return !q?.ok||q.safety.blocked||q.requiresReview||recovery?.status!=="no-draft"||!navigator.onLine;}
function stopTick(){if(timerHandle!==null){clearInterval(timerHandle);timerHandle=null;}}
function stopRest(){stopTick();deadline=null;timerDone=false;timerKind=null;paintRest();}
function paintRest(){
 if(deadline!==null&&performance.now()>=deadline){deadline=null;timerDone=true;stopTick();}
 for(const kind of ["rest","duration"]){const n=document.getElementById(kind+"-clock");if(!n)continue;
 const seconds=deadline===null||timerKind!==kind?0:Math.max(0,Math.ceil((deadline-performance.now())/1000));
 const next=timerKind!==kind||deadline===null?(timerKind===kind&&timerDone?"Timer finished":"Timer not running"):Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");if(n.textContent!==next)n.textContent=next;}
}
function startTick(){stopTick();paintRest();if(deadline!==null&&!document.hidden)timerHandle=setInterval(paintRest,250); }
async function startTimer(kind,seconds){
 const fresh=await authority.inspect();
 if(!fresh.ok||fresh.revision!==q.revision||fresh.safety.blocked||fresh.requiresReview||(await authority.review()).status!=="no-draft"||!navigator.onLine){await refresh();say("Records changed. Review before continuing.");return;}
 timerKind=kind;deadline=performance.now()+seconds*1000;timerDone=false;startTick();
}
function timerControls(s,kind,seconds,label){
 const n=el("p");n.id=kind+"-clock";n.setAttribute("role","timer");n.setAttribute("aria-label",kind==="rest"?"Rest countdown":"Interval countdown");s.append(n);paintRest();
 button(s,label,()=>startTimer(kind,seconds),"secondary");button(s,kind==="rest"?"Stop rest timer":"Stop interval timer",async()=>stopRest(),"secondary");
}
function describe(r){const v=r.variables,metrics=r.metrics.map(x=>x.target+" "+x.unit+" ("+measureName(x.measure)+")").join(" · "),parts=[metrics];if(v.reps)parts.push(v.reps.min+"–"+v.reps.max+" repetitions");if(v.load)parts.push(v.load.value+" "+v.load.unit);if(v.effort)parts.push(v.effort.scale+" "+v.effort.value+" ("+(v.effort.scale==="RPE"?"effort out of 10":"repetitions left in reserve")+")");if(v.tempo)parts.push("Tempo "+v.tempo.join("-"));if(v.restSeconds!==null)parts.push(v.restSeconds+" seconds rest");return parts.join(" · ");}
async function save(method,args,p=null,revision=q.revision){
 say("Checking and saving — not yet confirmed.");
 const pre=await authority.preflight(method,args,revision,p);
 if(!pre.ok){say("Action not saved. Review the current record and try again if appropriate.");preview=null;await refresh();return;}
 const draft=await authority.prepare(method,args,revision);
 const result=await authority.commit(draft,p);
 if(!result.ok|| (await authority.review()).status!=="committed-receipt"){say("Save outcome needs review. Do not repeat the action.");await refresh();return;}
 if(await authority.acknowledge(true)!==true){say("Save outcome needs review. Do not repeat the action.");await refresh();return;}
 preview=null;await refresh();if(recovery?.status!=="no-draft"){say("Save outcome needs review. Do not repeat the action.");focusNext();return;}say("Saved on this device.");focusNext();
}
function safetyPanel(){const s=section("Safety","Stop affected exercise if you feel pain or are unsure about symptoms. Consult an appropriate healthcare professional before returning. For emergency symptoms, seek emergency care.");const answer=select(s,"Safety concern",[["","Choose a concern"],["pain","Pain"],["unsure","Unsure about symptoms"],["urgent","Urgent symptoms"],["emergency","Emergency symptoms"]]);button(s,"Stop and record safety concern",async()=>{if(!answer.value){say("Choose the concern you are reporting.");return;}stopRest();say("Stop training. Recording concern — not yet confirmed.");const r=await authority.report(answer.value);await refresh();say(r.ok?"Safety concern recorded. Training remains stopped.":"Stop training. The safety report could not be confirmed.");focusNext();},"secondary danger");}
function history(){const s=section("Confirmed workout history","See what you actually did, alongside the original targets. Finishing a workout records your work; it does not prove you have improved. Incomplete sessions remain visible.");if(!q.state.history.length)s.append(el("p","No recorded workouts yet."));for(const h of q.state.history){const p=el("p",(h.complete?"Completed workout":"Incomplete workout")+" · "+h.recordedRows+" of "+h.prescribedRows+" rows recorded");s.append(p);const d=el("details"),summary=el("summary","Review recorded measurements");d.append(summary,el("p","Saved plan revision: "+h.revision));for(const a of h.actual){const line=(a.status??(a.skipped?"missed":"recorded"))+" · "+(a.metrics?a.metrics.map(m=>measureName(m.measure)+": "+(m.actual===null?"not recorded":m.actual+" "+m.unit)).join("; "):a.actual===null?"not recorded":a.actual+" "+a.unit);const original=h.rows.find(r=>r.id===a.row);d.append(el("p",(names[original?.exercise]??"Exercise")+" — "+line));if(original)d.append(el("p","Original target: "+describe(original)));if(a.variables?.load)d.append(el("p","Actual load: "+a.variables.load.value+" "+a.variables.load.unit));}s.append(d);}}
async function offerPreview(rawRef){
 const r=await authority.preview(rawRef);
 if(!r.ok||r.preview.status!=="preview"){say("Plan not available for review.");return;}
 preview={value:r.preview,revision:r.revision,raw:rawRef};draw();say("Preview only. Nothing has been activated.");focusSection(rawRef===raw2?"Revised plan preview":"Plan preview");
}
function previewPanel(revised=false){
 if(!preview)return;
 const d=section(revised?"Revised plan preview":"Plan preview",revised?"This approved example adds a new session. Previous workout records stay as recorded; no completion credit is transferred.":"One example session. Activating puts the plan on your workout screen; it does not record any exercise. You can review it and close this preview without changing your records.");
 const list=el("ol");for(const ss of preview.value.snapshot.sessions)for(const r of ss.rows)list.append(el("li",names[r.exercise]+": "+describe(r)));d.append(list);
 button(d,revised?"Activate this fictional revision":"Activate this fictional plan",async()=>save("activate",{raw:preview.raw,confirmed:true,previewHash:await previewDigest(preview.value)},preview.value,preview.revision));
 button(d,"Close plan preview",async()=>{preview=null;draw();say("Preview closed. Records unchanged.");focusSection(revised?"Approved plan revision":"Your approved plan");},"secondary");
}
function draw(){root.replaceChildren(el("h1","Personalized training"));if(!q?.ok||!recovery){stopRest();section("Confirmed records unavailable","Return to the app and review existing records. Do not replace them.");safetyPanel();return;}
 if(blocked()){stopRest();if(recovery.status!=="no-draft"){const s=section("Review an interrupted save",recovery.status==="committed-receipt"?"A matching saved receipt exists. The action is already recorded; do not repeat it.":"No verified matching receipt. Keep the unconfirmed action and your saved records. Do not replay.");if(recovery.status==="committed-receipt")button(s,"Acknowledge recorded action",async()=>{await authority.acknowledge(true);await refresh();say("Recorded action reviewed. No action replayed.");});}
 if(q.safety.blocked||q.requiresReview)section("Training paused for safety","Keep training stopped. Review the originating concern before returning. Personalized return is not admitted in this diagnostic.");
 if(!navigator.onLine)section("Delivery verification unavailable","Reconnect to check your plan. Already confirmed work stays on this device. Unsaved entries are not recorded. Do not repeat an unconfirmed save or start additional training here while verification is unavailable.");
 if(q.state.active&&recovery.status==="no-draft"&&q.safety.blocked){const s=section("Keep recorded work","Save already confirmed rows as incomplete, without further practice.");button(s,"Save incomplete workout",()=>save("finish",{expected:q.state.version,complete:false,confirmed:true}));}
 history();safetyPanel();return;}
 if(!q.state.references.active){
 const s=section("Your approved plan","Fictional delivery example only. Review the prescribed workout before accepting.");
 button(s,"Preview fictional plan",()=>offerPreview(raw));
 if(preview?.raw===raw)previewPanel();
 safetyPanel();return;}
 const currentPlan=q.state.snapshots.find(x=>x.reference.revision===q.state.references.active);
 // This UI presents only the admitted fictional example. Never reinterpret another plan shape.
 if(!currentPlan||!([snapshot,snapshot2].some(p=>JSON.stringify(p)===JSON.stringify(currentPlan)))){stopRest();section("Plan needs review","This preview cannot interpret a different saved plan. Keep the existing records.");history();safetyPanel();return;}
 const w=q.state.active;
 if(!w){stopRest();const s=section("Your workout","Follow the exercises in the order shown. Record what you actually do, even when it differs from the target. Your approved plan stays unchanged.");const plan=q.state.snapshots.find(x=>x.reference.revision===q.state.references.active),ss=plan?.sessions[0];if(ss&&!q.state.history.some(h=>h.revision===plan.reference.revision&&h.session===ss.id&&h.complete)){const list=el("ol");for(const r of ss.rows)list.append(el("li",names[r.exercise]+": "+describe(r)));s.append(list);button(s,"Start workout",()=>save("begin",{expected:q.state.version,session:ss.id,attempt:"fixture-"+crypto.randomUUID(),confirmed:true}));}else s.append(el("p","This example session is already completed."));if(plan.reference.revision===ref.revision){const update=section("Approved plan revision","Review the new fictional session before changing the active plan. Previously confirmed workouts stay in history.");button(update,"Preview revised fictional plan",()=>offerPreview(raw2));if(preview?.raw===raw2)previewPanel(true);}const e=section("Existing external training","Other activity, such as sport practice or training outside this plan, is kept separate. Missing information is not counted as zero or used to change this workout.");for(const x of plan?.external??[])e.append(el("p",measureName(x.measure)+": "+(x.amount===null?"not reported":x.amount+" "+x.unit)));history();safetyPanel();return;}
 const next=nextScheduledRow(w),r=w.rows.find(x=>x.id===next),previous=w.rows.find(x=>x.id===w.actual.at(-1)?.row);
 const progress=section("Current workout",w.actual.length+" of "+w.rows.length+" rows recorded");
 const progressBar=el("progress");progressBar.max=w.rows.length;progressBar.value=w.actual.length;progressBar.setAttribute("aria-label","Recorded workout rows");progress.append(progressBar);
 const restSeconds=previous?.variables.restSeconds??w.blocks?.find(b=>b.rounds.some(round=>round.at(-1)===previous?.id))?.restAfterSeconds;
 if(previous&&restSeconds>0&&r){if(restKey!==previous.id){stopRest();restKey=previous.id;}const s=section("Optional rest timer","Use the prescribed rest as a guide. The timer does not record a set or start the next exercise.");timerControls(s,"rest",restSeconds,"Start "+restSeconds+"-second rest");}
 if(r){
 const s=section(names[r.exercise],describe(r));const block=w.blocks.find(b=>b.rounds.some(round=>round.includes(r.id)));s.append(el("p",blockNames[block.kind]+" Exercise step "+(w.rows.indexOf(r)+1)+" of "+w.rows.length+"."));s.append(el("p","Enter what you actually did. Leave optional details blank if you did not measure them."));
 const timed=r.metrics.find(m=>["conditioning_work","conditioning_rest","isometric_hold","mobility_static","carry_duration","aerobic_qualifying_time"].includes(m.measure)&&m.unit==="seconds");if(timed){const timer=el("fieldset");timer.append(el("legend","Optional interval timer"),el("p","Timing is separate from recording actual work."));s.append(timer);timerControls(timer,"duration",timed.target,"Start "+timed.target+"-second interval");}
 const form=el("form");s.append(form);
 const ms=r.metrics.map(m=>[m,input(form,"Actual "+m.unit+(r.metrics.length>1?" — "+m.measure.replaceAll("_"," "):""),{required:true})]);
 const outcome=select(form,"Work performed",[["completed","Completed row"],["partial","Partial work"]]);
 const detail=el("details");detail.append(el("summary","Actual training variables (optional)"));form.append(detail);
 const reps=r.variables.reps?input(detail,"Actual repetitions"):null,load=r.variables.load?input(detail,"Actual load",{max:10000,step:"any"}):null,loadUnit=load?select(detail,"Actual load unit",[["kg","kg"],["lb","lb"]]):null,effort=r.variables.effort?input(detail,"Actual "+r.variables.effort.scale,{max:10,step:r.variables.effort.scale==="RPE"?"any":1}):null,rest=r.variables.restSeconds!==null?input(detail,"Actual rest seconds",{max:86400}):null;if(loadUnit)loadUnit.value=r.variables.load.unit;
 const tempo=r.variables.tempo?r.variables.tempo.map((v,i)=>input(detail,["Actual lowering seconds","Actual bottom pause seconds","Actual lifting seconds","Actual top pause seconds"][i],{max:60})):null;
 const context=select(form,"Exercise setup",[["fixture-context","Same as prescribed"],["fixture-changed-context","Different setup"]]);
 const rec=select(form,"Recovery",[["","Choose recovery"],["normal","Normal"],["unusual","Unusual fatigue or soreness"],["unknown","Not sure"]]);rec.required=true;
 const safe=tick(form,"No pain or uncertainty about symptoms during this row.");safe.required=true;
 button(form,"Save actual row",async()=>{if(!safe.checked||!rec.value||!form.reportValidity()){say("Confirm your recovery, symptom status and actual measurements before saving.");return;}const metrics=ms.map(([m,n])=>({measure:m.measure,unit:m.unit,actual:n.valueAsNumber}));if(metrics.some(m=>!Number.isSafeInteger(m.actual)||m.actual<0)||outcome.value==="completed"&&metrics.some(m=>m.actual<=0)||outcome.value==="partial"&&!metrics.some(m=>m.actual>0)){say("Record actual positive work, or mark the row as missed.");return;}
 const num=n=>n&&n.value!==""?n.valueAsNumber:null;if(tempo&&tempo.some(n=>n.value!=="")&&tempo.some(n=>n.value==="")){say("Enter all four tempo parts, or leave all blank.");return;}const variables={reps:num(reps),load:num(load)===null?null:{unit:loadUnit.value,value:num(load)},effort:num(effort)===null?null:{scale:r.variables.effort.scale,value:num(effort)},tempo:tempo&&tempo.every(n=>n.value!=="")?tempo.map(num):null,restSeconds:num(rest)};stopRest();await save("record",{expected:q.state.version,row:r.id,status:outcome.value,context:context.value,metrics,variables,recovery:rec.value,safety:"normal"});});
 form.onsubmit=e=>{e.preventDefault();};
 button(s,"Mark row missed — no work performed",async()=>{stopRest();await save("record",{expected:q.state.version,row:r.id,status:"missed",context:r.context,metrics:r.metrics.map(m=>({measure:m.measure,unit:m.unit,actual:0})),variables:{...emptyVars},recovery:"unknown",safety:"normal"});},"secondary");
 }
 const finish=section("Finish workout","If you need to leave early, save the work you have already recorded. Unsubmitted exercise entries are not saved by this button. Recorded work stays in your history as incomplete; it does not count as a completed workout.");const all=w.rows.every(row=>w.actual.some(a=>a.row===row.id&&a.status==="completed"&&a.context===row.context&&a.recovery==="normal"&&a.safety==="normal"));if(all)button(finish,"Complete workout",()=>save("finish",{expected:q.state.version,complete:true,confirmed:true}));button(finish,"Save incomplete workout",()=>save("finish",{expected:q.state.version,complete:false,confirmed:true}),"secondary");history();safetyPanel();}
async function refreshConnection(){if(busy)return;await refresh();say(!navigator.onLine?"Connection lost. Review the saved record before continuing.":blocked()?"Records still need review before training.":"Connection restored. Review your current workout before continuing.");}
window.addEventListener("online",()=>{void refreshConnection();});window.addEventListener("offline",()=>{void refreshConnection();});
window.addEventListener("pagehide",stopRest);
window.addEventListener("pageshow",()=>{if(!busy)void refresh(false);});document.addEventListener("visibilitychange",()=>{if(document.hidden){stopTick();return;}if(!busy)void refresh(false).then(()=>{if(!blocked()&&deadline!==null)startTick();});});
await refresh();say(q?.ok?"Confirmed fictional records loaded.":"Records unavailable. Return to the app to review.");
