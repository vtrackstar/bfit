// Only the fixed fictional review order. Role switch is a diagnostic, NOT authentication.
import {openVideoFixture,pointer,request} from "/technical/native-reliability/common-video-adapter.fixture.mjs";
if(location.hostname!=="127.0.0.1"||location.protocol!=="http:")throw Error("Local fictional preview only");
const root=document.getElementById("screen"),status=document.getElementById("status");
let role="client",api,q,recovery,busy=false;
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function section(title,description){const s=el("section");s.append(el("h2",title));if(description)s.append(el("p",description));root.append(s);return s;}
function say(t){status.textContent=t;}
function button(s,text,fn){const b=el("button",text);b.className="action";b.type="button";b.onclick=()=>void execute(fn);s.append(b);return b;}
function tick(s,text){const l=el("label"),n=el("input");n.type="checkbox";l.append(n,document.createTextNode(text));s.append(l);return n;}
function number(s,label,min,max){const l=el("label",label),n=el("input");n.type="number";n.min=min;n.max=max;n.step=1;n.inputMode="numeric";l.append(n);s.append(l);return n;}
function connect(){api=openVideoFixture({idb:indexedDB,L:BFitSafetyLedger,role,online:()=>navigator.onLine,confirmed:true});}
async function execute(fn){if(busy)return;busy=true;for(const b of root.querySelectorAll("button"))b.disabled=true;try{await fn();}catch{say("Save outcome needs review. Do not repeat this action.");await refresh();}finally{busy=false;for(const b of root.querySelectorAll("button"))b.disabled=false;}}
async function refresh(){try{q=await api.inspect();recovery=await api.review();}catch{q=null;recovery=null;}draw();}
const uid=()=> "fixture-"+crypto.randomUUID();
async function save(action,credit,task,data){
 say("Checking save — not yet confirmed.");
 const args={expected:q.state.version,action,credit,task,confirmed:true,data};
 const pre=await api.preflight(args,q.revision);
 if(!pre.ok){await refresh();say("Action not saved. Review the order or safety record.");return;}
 say("Checking save — not yet confirmed.");
 const d=await api.prepare(args,q.revision),r=await api.commit(d);
 if(!r.ok||(await api.review()).status!=="committed-receipt"){await refresh();say("Save outcome needs review. Do not repeat.");return;}
 await api.acknowledge(true);await refresh();say("Fictional record saved on this device.");
}
function draw(){
 root.replaceChildren(el("h1","Video reviews"));
 const switcher=section("Diagnostic role","These views use fabricated records only. Switching roles does not authenticate anyone.");
 switcher.append(el("p","Current view: "+role));
 button(switcher,role==="client"?"Switch to fictional coach":"Switch to fictional client",async()=>{role=role==="client"?"coach":"client";connect();await refresh();say("Fictional role changed.");});
 if(!q?.ok||!recovery){section("Records unavailable","Return to the app. Do not replace existing records.");return;}
 const s=q.state;
 if(recovery.status!=="no-draft"){const r=section("Review an interrupted save",recovery.status==="committed-receipt"?"Matching receipt exists. Do not repeat the action.":"No matching receipt. Keep the unfinished action for review.");if(recovery.status==="committed-receipt"&&recovery.role===role)button(r,"Acknowledge recorded action",async()=>{await api.acknowledge(true);await refresh();say("Receipt reviewed. Nothing replayed.");});return;}
 const count=section("Your review package","Fictional accepted schedule: December 4–31, 2026. Diagnostic date: December 7, 2026.");
 for(const state of ["available","reserved","submitted","reviewed","delivered","uncertain"])count.append(el("p",state.charAt(0).toUpperCase()+state.slice(1)+": "+s.credits.filter(c=>c.state===state).length));
 if(q.safety.blocked||!navigator.onLine)section("Review on hold","Do not film or attempt further exercise while safety or access is unresolved.");
 const hold=q.safety.blocked||!navigator.onLine,uncertain=s.credits.some(c=>c.state==="uncertain");
 if(role==="client"&&!hold&&!uncertain&&s.credits.some(c=>c.state==="available")){
  const c=s.credits.find(c=>c.state==="available"),r=section("Reserve a review","Use a familiar movement. Do not film new, painful or maximum-effort practice just for review.");
  const familiar=tick(r,"This is a familiar movement."),safe=tick(r,"No pain or uncertainty about symptoms.");
  button(r,"Reserve fictional review",async()=>{if(!familiar.checked||!safe.checked){say("Confirm movement familiarity and symptom status first.");return;}await save("reserve",c.id,uid(),{movement:"fixture-familiar-movement",familiar:true,safetyClear:true,schedule:s.agreement.schedule});});
 }
 for(const task of s.tasks){
  const c=s.credits.find(x=>x.id===task.credit),r=section("Review "+(s.tasks.indexOf(task)+1),c.state==="uncertain"?"Delivery needs reconciliation. Do not send again.":c.state==="reviewed"?"Feedback approved; delivery not confirmed.":c.state==="delivered"?"Fictional delivery confirmed.":c.state==="submitted"&&task.resend?"Clearer clip requested — same review credit.":"Status: "+c.state);
  if(role==="client"&&!hold&&!uncertain&&(c.state==="reserved"||c.state==="submitted"&&task.resend)){
   r.append(el("p","No file upload is available in this diagnostic. Enter only fictional clip metadata."));
   const seconds=number(r,"Example clip duration in seconds",1,s.agreement.maxSeconds),consent=tick(r,"Confirm fictional private submission."),safe=tick(r,"No pain or uncertainty about symptoms.");
   button(r,"Record fictional clip",async()=>{if(!seconds.checkValidity()||!seconds.value||!consent.checked||!safe.checked){say("Check the example duration and both confirmations.");return;}await save("submit",c.id,task.id,{pointer:pointer("footage",uid(),task.id),angles:1,seconds:[seconds.valueAsNumber],consent:true,safetyClear:true});});
  }
  if(role==="coach"&&!hold&&!uncertain&&c.state==="submitted"&&!task.resend){
   button(r,"Request clearer clip",()=>save("request-resend",c.id,task.id,{reason:"clearer-same-movement"}));
   const reviewed=tick(r,"I reviewed the latest fictional clip and approved feedback.");
   button(r,"Approve fictional feedback",async()=>{if(!reviewed.checked){say("Human review confirmation required.");return;}await save("approve-feedback",c.id,task.id,{pointer:pointer("feedback",uid(),task.id),submission:task.submissions.at(-1),safetyClear:true});});
  }
  if(role==="coach"&&!uncertain&&c.state==="reviewed"){
   const verified=tick(r,"I checked the fictional delivery evidence.");
   for(const outcome of ["confirmed","uncertain"])button(r,outcome==="confirmed"?"Record confirmed fictional delivery":"Record uncertain fictional delivery",async()=>{if(!verified.checked){say("Review the delivery evidence first.");return;}await save("record-delivery",c.id,task.id,{feedback:task.feedback,receipt:uid(),outcome});});
  }
  if(role==="coach"&&c.state==="uncertain"){
   const checked=tick(r,"I reconciled the original fictional receipt.");
   button(r,"Reconcile original delivery",async()=>{if(!checked.checked){say("Confirm original receipt evidence.");return;}await save("reconcile-delivery",c.id,task.id,{receipt:task.delivery.receipt,feedback:task.feedback,verified:true,outcome:"confirmed"});});
  }
  if(c.state==="delivered"){
   r.append(el("p","Follow-up questions used: "+c.followupsUsed+" of "+s.agreement.followups));
   if(role==="client"&&!hold&&!uncertain&&c.followupsUsed<s.agreement.followups){const consent=tick(r,"Confirm fictional follow-up submission.");button(r,"Record fictional follow-up question",async()=>{if(!consent.checked){say("Confirm the fictional submission.");return;}await save("followup",c.id,task.id,{question:pointer("question",uid(),task.id),consent:true});});}
   if(role==="coach"&&!hold&&!uncertain)for(const item of task.followups.filter(x=>!x.answer)){const confirmed=tick(r,"I reviewed the fictional follow-up.");button(r,"Record fictional answer",async()=>{if(!confirmed.checked){say("Human review confirmation required.");return;}await save("answer-followup",c.id,task.id,{question:item.question,answer:pointer("answer",uid(),task.id),safetyClear:true});});}
   if(task.followups.some(x=>x.answer))r.append(el("p","Fictional follow-up answered."));
  }
 }
}
connect();await refresh();say(q?.ok?"Fictional review records loaded.":"Records unavailable.");
window.addEventListener("online",()=>{if(!busy)void refresh();});window.addEventListener("offline",()=>{if(!busy)void refresh();});
