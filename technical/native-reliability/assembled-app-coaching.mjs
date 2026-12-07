// Fictional interface: never sends messages, schedules calls, or shares actual workouts.
import {openCoachingFixture,exampleShare,exampleRevision} from "/technical/native-reliability/common-coaching-adapter.fixture.mjs";
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")throw Error("Local fictional preview only");
const root=document.getElementById("screen"),status=document.getElementById("status");
let role="client",api,q,recovery,busy=false,preview=null;
const names={"check-in":"Weekly check-in","video-review":"Included video review","message":"Coaching question","consultation":"Consultation"};
const metricNames={"session-count":"Recorded sessions","planned-session-count":"Planned sessions","training-minutes":"Training minutes"};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function section(title,desc){const s=el("section");s.append(el("h2",title));if(desc)s.append(el("p",desc));root.append(s);return s;}
function button(s,label,fn){const b=el("button",label);b.type="button";b.className="action";b.onclick=()=>void execute(fn);s.append(b);return b;}
function tick(s,label){const l=el("label"),n=el("input");n.type="checkbox";l.append(n,document.createTextNode(label));s.append(l);return n;}
function say(t){status.textContent=t;}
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
 await api.acknowledge(true);preview=null;await refresh();say("Fictional coaching record saved.");
}
function draw(){
 root.replaceChildren(el("h1","Individual coaching"));
 const switcher=section("Diagnostic role","Role switching is for fabricated records only. It is not authentication.");
 switcher.append(el("p","Current view: "+role));button(switcher,role==="client"?"Switch to fictional coach":"Switch to fictional client",async()=>{preview=null;role=role==="client"?"coach":"client";connect();await refresh();say("Fictional role changed.");});
 if(!q?.ok||!recovery){section("Records unavailable","Do not replace existing records.");return;}
 if(recovery.status!=="no-draft"){const r=section("Review an interrupted save",recovery.status==="committed-receipt"?"A matching receipt exists. Do not repeat the action.":"No matching receipt. Keep the unfinished action for review.");if(recovery.status==="committed-receipt"&&recovery.role===role)button(r,"Acknowledge recorded action",async()=>{await api.acknowledge(true);await refresh();say("Receipt reviewed. Nothing replayed.");});return;}
 const hold=q.safety.blocked||!navigator.onLine;
 const plan=section("Accepted fictional agreement","Illustrative allowances only. These are not BFit's published or actual customer terms.");
 for(const w of q.service.windows)plan.append(el("p",names[w.kind]+": "+(w.available===null?"availability needs review":w.available+" available")+" · "+w.used+" used"));
 if(hold)section("Coaching on hold","Do not practice or film exercises while safety is unresolved. Existing obligations remain visible.");
 if(role==="coach"&&q.dashboard?.ok){
  const d=section("Coach workload","Only this fictional agreement is represented. Total capacity is unknown.");
  d.append(el("p","Open obligations: "+q.dashboard.counts.open),el("p","Needs review: "+q.dashboard.counts.review),el("p","Unestimated tasks: "+q.dashboard.workload.unknownEstimates),el("p","Remaining capacity: "+(q.dashboard.workload.remainingMinutes===null?"Unknown":q.dashboard.workload.remainingMinutes+" minutes")));
 }
 if(role==="client"&&!hold){
  for(const w of q.service.windows.filter(w=>w.available>0)){
   const s=section(names[w.kind],w.kind==="video-review"?"Included in this coaching agreement; does not use a purchased review credit. No recording or upload here.":"Request only; no actual message or appointment.");
   if(w.kind==="check-in"){
    const items=Object.keys(metricNames).map(key=>[key,tick(s,metricNames[key])]);button(s,"Preview selected check-in fields",async()=>{const selection=items.filter(([,n])=>n.checked).map(([k])=>k);if(!selection.length){say("Select at least one field.");return;}preview={window:w.id,share:exampleShare(selection)};draw();say("Preview only. Nothing shared.");});
    if(preview?.window===w.id){const p=el("fieldset");p.append(el("legend","Check-in sharing preview"));for(const [k,v] of Object.entries(preview.share.preview.fields))p.append(el("p",metricNames[k]+": "+(v===null?"Not recorded":v)));const consent=tick(p,"I approve these exact fictional fields for my coach.");button(p,"Record fictional check-in",async()=>{if(!consent.checked){say("Confirm the exact sharing preview.");return;}await save("request",uid(),{window:w.id,minutes:null,sharing:preview.share});});button(p,"Cancel sharing preview",async()=>{preview=null;draw();say("Preview cancelled. No record saved.");});s.append(p);}
   }else if(w.kind==="consultation"){
    const l=el("label","Requested consultation minutes"),n=el("input");n.type="number";n.min=1;n.max=q.state.agreement.windows.find(x=>x.id===w.id).maxMinutes;n.step=1;l.append(n);s.append(l);
    button(s,"Request fictional consultation",async()=>{if(!n.value||!n.checkValidity()){say("Enter a duration within the accepted example limit.");return;}await save("request",uid(),{window:w.id,minutes:n.valueAsNumber,sharing:null});});
   }else{const confirm=tick(s,"Confirm fictional request.");button(s,w.kind==="video-review"?"Request included fictional review":"Record fictional coaching question request",async()=>{if(!confirm.checked){say("Confirm the fictional request.");return;}await save("request",uid(),{window:w.id,minutes:null,sharing:null});});}
  }
 }
 for(const [i,t] of q.state.tasks.entries()){
  const s=section(names[t.kind]+" "+(i+1),"Status: "+t.status);
  if(t.shared)for(const [k,v] of Object.entries(t.shared.fields))s.append(el("p",metricNames[k]+": "+(v===null?"Not recorded":v)));
  if(t.minutes!==null)s.append(el("p","Requested minutes: "+t.minutes));
  if(t.revision)s.append(el("p","Example revision reviewed; not activated."));
  if(role==="coach"&&!hold&&t.status==="requested"&&t.kind==="check-in"){
   const reviewed=tick(s,"I reviewed the exact fictional check-in."),revision=tick(s,"Include separately approved fictional plan revision.");
   button(s,"Approve fictional check-in feedback",async()=>{if(!reviewed.checked){say("Human review confirmation required.");return;}await save("approve",t.id,{feedback:uid(),revision:revision.checked?exampleRevision():null,evidenceMatched:true});});
  }
  // Included clips stay queued until their own clip lifecycle is connected. No fake completed review.
  if(t.kind==="video-review"&&t.status==="requested")s.append(el("p","Awaiting the included-review workflow. Purchased credits are unchanged."));
  if(t.kind==="consultation"&&t.status==="requested")s.append(el("p","Request recorded; no appointment booked."));
  if(role==="coach"&&t.status==="approved"){
   const verified=tick(s,"I checked the fictional delivery evidence.");
   for(const outcome of ["confirmed","uncertain"])button(s,outcome==="confirmed"?"Record confirmed check-in delivery":"Record uncertain check-in delivery",async()=>{if(!verified.checked){say("Confirm delivery evidence.");return;}await save("delivery",t.id,{feedback:t.feedback,receipt:uid(),outcome,verified:true});});
  }
  if(role==="coach"&&t.status==="uncertain"){const checked=tick(s,"I reconciled the original fictional receipt.");button(s,"Reconcile check-in delivery",async()=>{if(!checked.checked){say("Confirm original receipt evidence.");return;}await save("reconcile",t.id,{receipt:t.receipt,verified:true});});}
 }
}
connect();await refresh();say(q?.ok?"Fictional coaching records loaded.":"Records unavailable.");
window.addEventListener("online",()=>{if(!busy)void refresh();});window.addEventListener("offline",()=>{if(!busy)void refresh();});
