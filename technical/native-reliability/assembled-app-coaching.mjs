// Fictional interface: never sends messages, schedules calls, or shares actual workouts.
import {openCoachingFixture,exampleShare,exampleRevision,includedReviewExample,includedPointer} from "/technical/native-reliability/common-coaching-adapter.fixture.mjs";
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")throw Error("Local fictional preview only");
const root=document.getElementById("screen"),status=document.getElementById("status");
let role="client",api,q,recovery,busy=false,preview=null;
const names={"check-in":"Weekly check-in","video-review":"Included video review","message":"Coaching question","consultation":"Consultation"};
const metricNames={"session-count":"Recorded sessions","planned-session-count":"Planned sessions","training-minutes":"Training minutes"};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function section(title,desc){const s=el("section"),heading=el("h2",title);heading.tabIndex=-1;s.append(heading);if(desc)s.append(el("p",desc));root.append(s);return s;}
function button(s,label,fn){const b=el("button",label);b.type="button";b.className="action";b.onclick=()=>void execute(fn);s.append(b);return b;}
function tick(s,label){const l=el("label"),n=el("input");n.type="checkbox";l.append(n,document.createTextNode(label));s.append(l);return n;}
function say(t){status.textContent=t;}
function focusSection(title){[...root.querySelectorAll("h2")].find(h=>h.textContent===title)?.focus();}
const uid=()=> "fixture-"+crypto.randomUUID();
function connect(){api=openCoachingFixture({idb:indexedDB,L:BFitSafetyLedger,role,online:()=>navigator.onLine,confirmed:true});}
async function refresh(){try{q=await api.inspect();recovery=await api.review();}catch{q=null;recovery=null;}draw();}
async function execute(fn){if(busy)return;busy=true;for(const b of root.querySelectorAll("button"))b.disabled=true;try{await fn();}catch{await refresh();say("Save outcome needs review. Do not repeat the action.");}finally{busy=false;for(const b of root.querySelectorAll("button"))b.disabled=false;}}
async function save(action,task,data){
 say("Checking save — not yet confirmed.");
 const args={expected:q.state.version,action,task,confirmed:true,data};
 const pre=await api.preflight(args,q.revision);if(!pre.ok){preview=null;await refresh();say("Action not saved. Review the agreement or safety record.");return;}
 say("Checking save — not yet confirmed.");const d=await api.prepare(args,q.revision),r=await api.commit(d);
 if(!r.ok||(await api.review()).status!=="committed-receipt"){await refresh();say("Save outcome needs review. Do not repeat.");return;}
 if(await api.acknowledge(true)!==true){await refresh();say("Save outcome needs review. Do not repeat.");return;}
 preview=null;await refresh();if(recovery?.status!=="no-draft"){say("Save outcome needs review. Do not repeat.");return;}say("Fictional coaching record saved.");const index=q.state.tasks.findIndex(t=>t.id===task);if(index>=0)focusSection(names[q.state.tasks[index].kind]+" "+(index+1));
}
function includedPanel(s,t,hold){
 const terms=includedReviewExample(),review=t.review?.tasks[0],slot=t.review?.credits[0],state=slot?.state;
 const act=(action,details)=>save("included-review",t.id,{action,details});
 s.append(el("p","Included coaching review · no purchased credit used."));
 if(!review&&!hold&&role==="client"){
  const familiar=tick(s,"This is a familiar movement."),safe=tick(s,"No pain or uncertainty about symptoms.");
  button(s,"Prepare included review",async()=>{if(!familiar.checked||!safe.checked){say("Confirm movement familiarity and symptom status.");return;}await act("reserve",{movement:"fixture-familiar-movement",familiar:true,safetyClear:true,schedule:terms.schedule});});
  return;
 }
 if(!review)return;
 s.append(el("p","Review stage: "+(review.resend?"clearer clip requested":state)));
 if(role==="client"&&!hold&&(state==="reserved"||state==="submitted"&&review.resend)){
  const l=el("label","Example included clip seconds"),n=el("input");n.type="number";n.min=1;n.max=terms.maxSeconds;n.step=1;l.append(n);s.append(l);
  const consent=tick(s,"Confirm fictional private clip submission."),safe=tick(s,"No pain or uncertainty about symptoms.");
  button(s,"Record included fictional clip",async()=>{if(!n.value||!n.checkValidity()||!consent.checked||!safe.checked){say("Confirm the clip duration and both checks.");return;}await act("submit",{pointer:includedPointer("footage",uid(),t.id),angles:1,seconds:[n.valueAsNumber],consent:true,safetyClear:true});});
 }
 if(role==="coach"&&!hold&&state==="submitted"&&!review.resend){
  button(s,"Request clearer included clip",()=>act("request-resend",{reason:"clearer-same-movement"}));
  const checked=tick(s,"I reviewed the latest fictional included clip.");
  button(s,"Approve included feedback",async()=>{if(!checked.checked){say("Confirm human review.");return;}await act("approve-feedback",{pointer:includedPointer("feedback",uid(),t.id),submission:review.submissions.at(-1),safetyClear:true});});
 }
 if(role==="coach"&&navigator.onLine&&state==="reviewed"){
  const checked=tick(s,"I checked the fictional included delivery evidence.");
  for(const outcome of ["confirmed","uncertain"])button(s,"Record "+outcome+" included delivery",async()=>{if(!checked.checked){say("Confirm delivery evidence.");return;}await act("record-delivery",{feedback:review.feedback,receipt:uid(),outcome});});
 }
 if(role==="coach"&&navigator.onLine&&state==="uncertain"){
  const checked=tick(s,"I reconciled the original included receipt.");
  button(s,"Reconcile included delivery",async()=>{if(!checked.checked){say("Confirm the original receipt.");return;}await act("reconcile-delivery",{feedback:review.feedback,receipt:review.delivery.receipt,verified:true,outcome:"confirmed"});});
 }
 if(state==="delivered"){
  s.append(el("p","Included follow-ups used: "+slot.followupsUsed+" of "+terms.followups));
  if(role==="client"&&!hold&&slot.followupsUsed<terms.followups){
   const checked=tick(s,"Confirm fictional included follow-up.");
   button(s,"Record included follow-up",async()=>{if(!checked.checked){say("Confirm the fictional follow-up.");return;}await act("followup",{question:includedPointer("question",uid(),t.id),consent:true});});
  }
  if(role==="coach"&&!hold)for(const f of review.followups.filter(x=>x.answer===null)){
   const checked=tick(s,"I reviewed the included follow-up.");
   button(s,"Record included answer",async()=>{if(!checked.checked){say("Confirm human review.");return;}await act("answer-followup",{question:f.question,answer:includedPointer("answer",uid(),t.id),safetyClear:true});});
  }
  if(review.followups.some(f=>f.answer!==null))s.append(el("p","Included follow-up answered."));
 }
}
function draw(){
 root.replaceChildren(el("h1","Individual coaching"));
 const switcher=section("Diagnostic role","Role switching is for fabricated records only. It is not authentication.");
 switcher.append(el("p","Current view: "+role));button(switcher,role==="client"?"Switch to fictional coach":"Switch to fictional client",async()=>{preview=null;role=role==="client"?"coach":"client";connect();await refresh();say("Fictional role changed.");});
 if(!q?.ok||!recovery){section("Records unavailable","Do not replace existing records.");return;}
 if(recovery.status!=="no-draft"){const r=section("Review an interrupted save",recovery.status==="committed-receipt"?"A matching receipt exists. Do not repeat the action.":"No matching receipt. Keep the unfinished action for review.");if(recovery.status==="committed-receipt"&&recovery.role===role)button(r,"Acknowledge recorded action",async()=>{await api.acknowledge(true);await refresh();say("Receipt reviewed. Nothing replayed.");});return;}
 const offline=!navigator.onLine,hold=q.safety.blocked||offline;
 const plan=section("Accepted fictional agreement","Illustrative allowances only. These are not BFit's published or actual customer terms.");
 for(const w of q.service.windows)plan.append(el("p",names[w.kind]+": "+(w.available===null?"availability needs review":w.available+" available")+" · "+w.used+" used"));
 if(hold)section("Coaching on hold",offline?"Reconnect before recording or reconciling any coaching request. Saved requests remain visible; unsubmitted changes are not recorded.":"Do not practice or film exercises while safety is unresolved. Existing obligations remain visible. Previously completed delivery evidence may still be reviewed.");
 if(role==="coach"&&q.dashboard?.ok){
  const d=section("Coach workload","Only this fictional agreement is represented. Total capacity is unknown.");
  d.append(el("p","Open obligations: "+q.dashboard.counts.open),el("p","Needs review: "+q.dashboard.counts.review),el("p","Overdue: "+q.dashboard.counts.overdue),el("p","Deadline unknown: "+q.dashboard.counts.unknownDeadline),el("p","Unestimated tasks: "+q.dashboard.workload.unknownEstimates),el("p","Remaining capacity: "+(q.dashboard.workload.remainingMinutes===null?"Unknown":q.dashboard.workload.remainingMinutes+" minutes")));
  d.append(el("p","Review items that need reconciliation first, then due work. Missing deadlines and estimates are not treated as zero."));
 }
 if(role==="client"&&!hold){
  for(const w of q.service.windows.filter(w=>w.available>0)){
   const s=section(names[w.kind],w.kind==="video-review"?"Included in this coaching agreement; does not use a purchased review credit. No recording or upload here.":"Request only; no actual message or appointment.");
   if(w.kind==="check-in"){
    const items=Object.keys(metricNames).map(key=>[key,tick(s,metricNames[key])]);button(s,"Preview selected check-in fields",async()=>{const selection=items.filter(([,n])=>n.checked).map(([k])=>k);if(!selection.length){say("Select at least one field.");return;}preview={window:w.id,share:exampleShare(selection)};draw();say("Preview only. Nothing shared.");root.querySelector("#checkin-preview")?.focus();});
    if(preview?.window===w.id){const p=el("fieldset");p.id="checkin-preview";p.tabIndex=-1;p.append(el("legend","Check-in sharing preview"),el("p","Recipient: your assigned fictional coach. Only the selected fields below are included. No actual message is sent."));for(const [k,v] of Object.entries(preview.share.preview.fields))p.append(el("p",metricNames[k]+": "+(v===null?"Not recorded":v)));const consent=tick(p,"I approve these exact fictional fields for my coach.");button(p,"Record fictional check-in",async()=>{if(!consent.checked){say("Confirm the exact sharing preview.");return;}await save("request",uid(),{window:w.id,minutes:null,sharing:preview.share});});button(p,"Cancel sharing preview",async()=>{preview=null;draw();say("Preview cancelled. No record saved.");focusSection(names[w.kind]);});s.append(p);}
   }else if(w.kind==="consultation"){
    const l=el("label","Requested consultation minutes"),n=el("input");n.type="number";n.min=1;n.max=q.state.agreement.windows.find(x=>x.id===w.id).maxMinutes;n.step=1;l.append(n);s.append(l);
    button(s,"Request fictional consultation",async()=>{if(!n.value||!n.checkValidity()){say("Enter a duration within the accepted example limit.");return;}await save("request",uid(),{window:w.id,minutes:n.valueAsNumber,sharing:null});});
   }else{const confirm=tick(s,"Confirm fictional request.");button(s,w.kind==="video-review"?"Request included fictional review":"Record fictional coaching question request",async()=>{if(!confirm.checked){say("Confirm the fictional request.");return;}await save("request",uid(),{window:w.id,minutes:null,sharing:null});});}
  }
 }
 const ordered=q.state.tasks.map((t,i)=>({t,i}));
 if(role==="coach"&&q.dashboard?.ok){const rank=new Map(q.dashboard.rows.map((row,i)=>[row.id,i]));ordered.sort((a,b)=>(rank.get(a.t.id)??Infinity)-(rank.get(b.t.id)??Infinity)||a.i-b.i);}
 for(const {t,i} of ordered){
  const s=section(names[t.kind]+" "+(i+1),"Status: "+t.status);
  if(t.shared)for(const [k,v] of Object.entries(t.shared.fields))s.append(el("p",metricNames[k]+": "+(v===null?"Not recorded":v)));
  if(t.minutes!==null)s.append(el("p","Requested minutes: "+t.minutes));
  if(t.revision)s.append(el("p","Example revision reviewed; not activated."));
  if(role==="coach"&&!hold&&t.status==="requested"&&t.kind==="check-in"){
   const reviewed=tick(s,"I reviewed the exact fictional check-in."),revision=tick(s,"Include separately approved fictional plan revision.");
   button(s,"Approve fictional check-in feedback",async()=>{if(!reviewed.checked){say("Human review confirmation required.");return;}await save("approve",t.id,{feedback:uid(),revision:revision.checked?exampleRevision():null,evidenceMatched:true});});
  }
  if(t.kind==="video-review"){includedPanel(s,t,hold);continue;}
  if(t.kind==="consultation"&&t.status==="requested")s.append(el("p","Request recorded; no appointment booked."));
  if(t.kind==="message"&&t.status==="requested")s.append(el("p","Question request recorded; no actual question or message sent."));
  if(role==="coach"&&!hold&&t.status==="requested"&&["message","consultation"].includes(t.kind)){
   const checked=tick(s,"I reviewed this fictional "+(t.kind==="message"?"question request.":"consultation request."));
   button(s,"Approve fictional "+(t.kind==="message"?"question response":"consultation response"),async()=>{if(!checked.checked){say("Human review confirmation required.");return;}await save("approve",t.id,{feedback:uid(),revision:null,evidenceMatched:true});});
  }
  if(t.kind==="consultation"&&t.status!=="requested")s.append(el("p","Response status only; no appointment booked or completed."));
  if(role==="coach"&&!offline&&t.status==="approved"){
   const verified=tick(s,"I checked the fictional delivery evidence.");
   for(const outcome of ["confirmed","uncertain"])button(s,"Record "+outcome+" "+(t.kind==="check-in"?"check-in":t.kind==="consultation"?"consultation response":"question response")+" delivery",async()=>{if(!verified.checked){say("Confirm delivery evidence.");return;}await save("delivery",t.id,{feedback:t.feedback,receipt:uid(),outcome,verified:true});});
  }
  if(role==="coach"&&!offline&&t.status==="uncertain"){const checked=tick(s,"I reconciled the original fictional receipt.");button(s,"Reconcile "+(t.kind==="check-in"?"check-in":t.kind==="consultation"?"consultation response":"question response")+" delivery",async()=>{if(!checked.checked){say("Confirm original receipt evidence.");return;}await save("reconcile",t.id,{receipt:t.receipt,verified:true});});}
 }
}
connect();await refresh();say(q?.ok?"Fictional coaching records loaded.":"Records unavailable.");
window.addEventListener("online",()=>{if(!busy)void refresh();});window.addEventListener("offline",()=>{if(!busy)void refresh();});
