import {createOfflineBatchStore,syncOfflineBatch,reviewOfflineConflict,exportOfflineRecovery} from "./offline-workout-batch.fixture.mjs";
import {createScratchpad,bindScratchForm} from "./workspace-scratchpad.fixture.mjs";
import {createTimerPanel} from "./workspace-guidance-timer.fixture.mjs";
import {renderOfflineSession} from "./offline-workout-ui.fixture.mjs";
import {createPrescriptionCache} from "./workspace-prescription-cache.fixture.mjs";
import {createWorkspaceOutbox} from "./workspace-outbox.fixture.mjs";
import {createDurableClient} from "./durable-workspace-client.fixture.mjs";
import {createDurableEditor} from "./durable-workout-editor.fixture.mjs";
const nonce=document.querySelector('meta[name="fixture-nonce"]').content;
const headers={"X-Fixture-Nonce":nonce};
const offlineShell=!nonce;
let shellReady=false,shellMessage="Offline opening not prepared.";
async function prepareShell(){if(!nonce||!navigator.serviceWorker)return;try{await navigator.serviceWorker.register('/workspace-shell-worker.fixture.js');await navigator.serviceWorker.ready;await new Promise(resolve=>{if(navigator.serviceWorker.controller)return resolve();navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});});shellReady=true;shellMessage='Offline opening prepared on this browser.';}catch{shellMessage='Offline opening could not be prepared.';}const n=document.getElementById('shell-status');if(n)n.textContent=shellMessage;}
const transport={
 async read(date){if(offlineShell)throw Object.assign(Error("offline shell"),{code:"offline"});let r;try{r=await fetch("/fixture/report?date="+encodeURIComponent(date),{headers,cache:"no-store"});}catch{throw Object.assign(Error("network"),{code:"offline"});}if(!r.ok)throw Object.assign(Error("read"),{code:[401,403].includes(r.status)?"denied":"unavailable"});return r.json();},
 async append(command){if(offlineShell)throw Error("Reconnect with a fresh online page.");const r=await fetch("/fixture/command",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(command),cache:"no-store"});if(!r.ok&&r.status!==409)throw Error("save");return r.json();}
};
const scope={tenant:"fixture-team",subject:"fixture-owner",epoch:1};
const outbox=createWorkspaceOutbox({...scope,device:"fixture-browser"});
const deviceScope={...scope,device:"fixture-browser"},batchStore=createOfflineBatchStore(deviceScope);
let batch=null,batchUnavailable=false,travelSession=null,travelDate="2027-09-03",travelChoices=[],conflictReview=null,conflictBatch=null,archives=[];
const cache=createPrescriptionCache({...scope,device:"fixture-browser"});
const client=createDurableClient({transport,scope,outbox,cache,newId:()=>"fixture-"+crypto.randomUUID()});
const $=id=>document.getElementById(id),el=(tag,t=null,attrs={})=>{const n=document.createElement(tag);if(t!==null)n.textContent=t;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
const say=t=>$("message").textContent=t;
let tab="Today",selectedSession=null,step=0,date="2027-09-01",running=false;
const card=title=>{const n=el("section",null,{class:"card"});n.append(el("h2",title));return n;};
const button=(t,fn,disabled=false)=>{const n=el("button",t,{type:"button"});n.disabled=disabled;n.addEventListener("click",fn);return n;};
const scratch=createScratchpad(deviceScope,{storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}});
const timers=createTimerPanel({el,button,scratch});
const action=async(fn,success)=>{if(running)return;timers.clear();running=true;const inputs=[...document.querySelectorAll("button,input,select,textarea")];inputs.forEach(x=>x.disabled=true);say("Checking saved state…");try{const r=await fn();say(["loaded","saved","cache-cleared","local-saved","synced"].includes(r.status)?success:r.status==="offline-cached"?"Offline reference only. Reconnect before recording results.":r.reason??"Review required.");}catch{say("Workspace unavailable.");}finally{try{batch=await batchStore.read();archives=await batchStore.archives();batchUnavailable=false;}catch{batchUnavailable=true;}running=false;render();}};
const write=(type,fields,version,onSaved)=>action(async()=>{if(await batchStore.read())return {status:"review",reason:"Finish offline synchronization first."};const result=await client.submit(type,fields,version);if(result.status==="saved")onSaved?.();return result;},"Saved to local test database.");
const editor=createDurableEditor({el,button,card,say,write,preview:async(type,fields,expectedVersion)=>{const r=await fetch("/fixture/preview",{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({id:"fixture-"+crypto.randomUUID(),epoch:1,expectedVersion,type,...fields}),cache:"no-store"});return r.json();}});
const labels={reps:"Repetitions",load:"Load (kg)",rpe:"Perceived effort",strength_direct_set:"Qualifying strength set (0 or 1)",hypertrophy_direct_set:"Qualifying hypertrophy set (0 or 1)",elapsed:"Time (s)",hold:"Hold time (s)",distance:"Distance (m)"};
function saveArchiveFile(value){
 const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"})),a=el("a",null,{href:url,download:"bfit-fictional-recovery-"+(value.archivedAt??value.exportedAt)+".json"});
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function conflictReports(b){return Promise.all([...new Set(b.commands.map(c=>c.date))].map(d=>transport.read(d)));}
function conflictPanel(out){
 if(!batch?.conflict)return;
 const n=card("Review synchronization conflict");
 n.append(el("p","No pending result will be automatically added or overwritten. Compare the saved results with your local entries. Archive keeps a separate recovery copy on this browser; it does not import results into training history."));
 if(!offlineShell)n.append(button("Compare with saved training records",()=>action(async()=>{
  const b=await batchStore.read(),reports=await conflictReports(b);conflictReview=reviewOfflineConflict(deviceScope,b,reports);conflictBatch=b;return {status:"local-saved"};
 },"Conflict comparison ready.")));
 if(conflictReview){
  n.append(el("p","Compared at saved version "+conflictReview.version+" · "+conflictReview.acknowledged+" acknowledged · "+conflictReview.pending+" pending"));
  for(const row of conflictReview.rows){
   n.append(el("h3",row.date+" · "+(row.exercise??row.type)+(row.bout?" · bout "+row.bout:"")),el("p",row.classification.replaceAll("-"," ")),el("pre",JSON.stringify({local:row.local,server:row.server},null,2),{class:"workspace-source"}));
  }
  n.append(el("p","Matching measurements alone do not confirm synchronization. Archived entries can be manually reviewed and re-entered in the ordinary logger where eligible."));
  if(!offlineShell){
   const label=el("label","Keep unresolved entries in a separate local recovery archive and unlock normal logging"),confirm=el("input",null,{type:"checkbox"});label.prepend(confirm);n.append(label);
   const b=button("Archive conflict and unlock",()=>action(async()=>{
    if(!confirm.checked)return {status:"review",reason:"Confirm local archive first."};
    const latest=await batchStore.read(),reports=await conflictReports(latest),fresh=reviewOfflineConflict(deviceScope,latest,reports);
    if(JSON.stringify(fresh)!==JSON.stringify(conflictReview)){conflictReview=fresh;conflictBatch=latest;return {status:"review",reason:"Saved records changed. Review the updated comparison."};}
    await batchStore.apply({type:"archive-conflict",expectedBatch:conflictBatch,reports,review:fresh,confirmed:true,now:Date.now()});
    date=latest.packet.date;conflictReview=null;conflictBatch=null;travelSession=null;selectedSession=null;tab="Today";await client.read(date);
    return {status:"local-saved"};
   },"Conflict archived locally. Unconfirmed results were not imported."),true);
   confirm.addEventListener("change",()=>b.disabled=!confirm.checked);n.append(b);
  }
 }
 out.append(n);
}
function archivePanel(out){
 if(!archives.length)return;
 const n=card("Local recovery archives");n.append(el("p","Fictional private training copies stored on this browser; not confirmed training results. Export to a secure location if needed. Browser storage may be cleared or evicted."));
 for(const a of archives){
  const section=el("section"),label=el("label","I understand this deletes only this local recovery copy"),confirm=el("input",null,{type:"checkbox"});label.prepend(confirm);
  const remove=button("Delete local recovery archive",()=>action(async()=>{if(!confirm.checked)return {status:"review",reason:"Confirm deletion first."};await batchStore.apply({type:"delete-archive",expectedArchive:a,confirmed:true});return {status:"local-saved"};},"Local recovery archive deleted. Server records unchanged."),true);
  confirm.addEventListener("change",()=>remove.disabled=!confirm.checked);
  section.append(el("p",new Date(a.archivedAt).toLocaleString()+" · "+a.review.pending+" unresolved actions"),button("Export recovery archive",()=>saveArchiveFile(a)),el("p","Export before deleting if you still need these entries. Exported files are not deleted."),label,remove);n.append(section);
 }
 out.append(n);
}
function scratchPanel(out){const n=card("Device-only recovery");n.append(el("p","Unfinished typing and paused timer checkpoints are private local copies, not saved results. Matching workout context is required for restoration. Older versions are not restored. Clear removes these copies only."));const lab=el("label","Confirm clear unfinished typing and timer checkpoints"),yes=el("input",null,{type:"checkbox"});lab.prepend(yes);const clear=button("Clear local recovery scratchpad",()=>{if(!yes.checked)return;timers.clear();if(scratch.clear(true)){say("Local recovery scratchpad cleared.");render();}else say("Local scratchpad could not be cleared.");},true);yes.addEventListener("change",()=>clear.disabled=!yes.checked);n.append(lab,clear);out.append(n);}
function render(){
 timers.clear();
 const st=client.state(),r=st.snapshot,out=$("content");if(st.date&&st.date!==date){date=st.date;selectedSession=null;step=0;tab="Today";}out.replaceChildren();$("heading").textContent=tab;
 out.append(el("p",offlineShell?"Offline shell · Reconnect to verify access.":shellMessage,{id:"shell-status"}));
 if(!offlineShell&&!shellReady)out.append(button("Prepare offline opening",()=>{prepareShell();}));
 const blocked=batchUnavailable||!!batch||!!st.pending||!r||!["loaded","saved"].includes(st.status);
 $("nav").replaceChildren(...["Today","Program","Workout","Progress","Recovery"].map(t=>{const b=button(t,()=>{tab=t;render();},blocked||t==="Workout"&&!selectedSession);if(t===tab)b.setAttribute("aria-current","page");return b;}));
 out.append(el("p","Storage: "+st.status.replaceAll("-"," ")+" · version "+(r?.version??"unknown"),{id:"storage-state"}));
 if(batchUnavailable){out.append(el("p","Local workout storage needs review. No writes enabled."),button("Reload saved records",()=>location.reload()));return;}
 if(batch){
  scratchPanel(out);conflictPanel(out);archivePanel(out);
  const all=[{packet:batch.packet,localPaused:batch.localPaused},...(batch.additional??[])];
  const selected=all.find(x=>x.packet.sessionId===travelSession)??all[0],p=selected.packet;
  travelSession=p.sessionId;
  const n=card("Downloaded travel workouts");
  n.append(el("p",all.length+" of 7 sessions downloaded · "+batch.commands.length+" local actions · "+batch.receipts.length+" acknowledged"));
  n.append(el("p","Up to seven days of local capture per travel download. Synchronization sends all saved actions in order and releases all downloads, including unused ones."));
  if(batch.commands.length)n.append(button("Export pending workout copy",()=>{try{saveArchiveFile(exportOfflineRecovery(deviceScope,batch,Date.now()));}catch{say("Recovery copy unavailable. Local records remain unchanged.");}}),el("p","Export is a private recovery copy, not a confirmed result or import. Keep it secure."));
  const lab=el("label","Downloaded session"),sel=el("select",null,{"aria-label":"Downloaded session"});
  for(const x of all){const q=x.packet;sel.append(el("option",q.date+" · "+q.title,{value:q.sessionId}));}sel.value=p.sessionId;sel.addEventListener("change",()=>{travelSession=sel.value;render();});lab.append(sel);n.append(lab);
  if(!offlineShell&&!batch.sealed&&batch.packet.captureDays===7&&all.length<7){
   const dl=el("label","Additional workout date"),ds=el("select",null,{"aria-label":"Additional workout date"});for(const d of ["2027-09-01","2027-09-02","2027-09-03"])ds.append(el("option",d,{value:d}));ds.value=travelDate;ds.addEventListener("change",()=>{travelDate=ds.value;travelChoices=[];render();});dl.append(ds);n.append(dl,button("Find additional workouts",()=>action(async()=>{const fresh=await transport.read(travelDate);if(fresh.version!==batch.packet.baseVersion){travelChoices=[];return {status:"review",reason:"Saved version changed. Synchronize or review the existing trip first."};}travelChoices=(fresh.day.workout.sessions??[]).filter(x=>!all.some(y=>y.packet.sessionId===x.id)&&["scheduled","started"].includes(x.status.lifecycle)).map(x=>({id:x.id,title:x.title}));return {status:"local-saved"};},"Additional workout search complete.")));
   for(const x of travelChoices)n.append(button("Download additional session — "+x.title,()=>action(async()=>{const fresh=await transport.read(travelDate);await batchStore.apply({type:"download-additional",report:fresh,sessionId:x.id,now:Date.now()});travelSession=x.id;travelChoices=[];return {status:"local-saved"};},"Additional workout downloaded.")));
  }
  out.append(n);
  const local={...batch,packet:p,localPaused:selected.localPaused,commands:batch.commands.filter(c=>c.sessionId===p.sessionId),receipts:batch.receipts.filter(r=>batch.commands.some(c=>c.sessionId===p.sessionId&&c.id===r.commandId))};
  renderOfflineSession({batch:local,timers,scratch,tripCommands:batch.commands.length,out,el,card,button,act:action,offlineShell,sync:async()=>{const result=await syncOfflineBatch({scope:deviceScope,store:batchStore,transport,confirmed:true});if(result.status==="synced"){date=p.date;tab="Today";selectedSession=null;travelSession=null;travelChoices=[];await client.read(date);}return result.status==="conflict"?{...result,reason:"Server conflict. Pending entries retained."}:result;},append:async(kind,fields,onSaved)=>{await batchStore.apply({type:"append",sessionId:p.sessionId,kind,fields,id:"fixture-"+crypto.randomUUID(),now:Date.now()});onSaved?.();return {status:"local-saved"};},pause:async()=>{await batchStore.apply({type:"pause-local",sessionId:p.sessionId});return {status:"local-saved"};},resume:async()=>{await batchStore.apply({type:"resume-local",sessionId:p.sessionId,confirmed:true});return {status:"local-saved"};},discard:async()=>{const remaining=await batchStore.apply({type:"discard-empty",sessionId:p.sessionId,confirmed:true});travelSession=null;travelChoices=[];if(!remaining)await client.read(p.date);return {status:"local-saved"};},reopen:()=>location.reload()});return;
 }
 if(st.pending){
  const n=card(st.status==="conflict"?"Another change needs review":"Save status");
  n.append(el("p",st.status==="conflict"?"Your requested change was rejected. Review the latest saved records before re-entering it.":st.pending.receipt?"The database confirmed your save. The refreshed view is unavailable.":"A pending save was kept in this browser. The result is unknown. Retry the same request, not a new entry."),el("p","Pending action: "+st.pending.command.type),el("pre",JSON.stringify(st.pending.command,null,2),{class:"workspace-source"}));
  n.append(offlineShell?button("Reconnect and reopen",()=>location.reload()):st.status==="conflict"?button("Review latest saved records",()=>action(()=>client.reviewConflict(true),"Latest state loaded; review before re-entering.")):button("Retry same save",()=>action(()=>client.retry(),"Saved state confirmed.")));
  out.append(n);return;
 }
 if(st.cachedDay&&st.status==="offline-cached"){
  archivePanel(out);scratchPanel(out);
  const d=st.cachedDay,n=card("Offline workout reference");
  n.append(el("p","Previously loaded prescription · version "+d.version+" · "+new Date(d.savedAt).toLocaleString()),el("p","Read-only. Actual results, recovery and pending changes are not included. This may be outdated."));
  const lab=el("label","Cached sample date"),sel=el("select");for(const day of ["2027-09-01","2027-09-02","2027-09-03"])sel.append(el("option",day,{value:day}));sel.value=date;sel.addEventListener("change",()=>action(()=>client.read(sel.value),"Saved records loaded."));lab.append(sel);n.append(lab);
  for(const s of d.sessions){n.append(el("h3",s.title));for(const l of s.lines)n.append(el("p",l.raw+" · "+l.bouts+" bouts · "+l.basis+(l.rounds?" · "+l.rounds+" rounds":"")));}
  n.append(el("pre",d.raw||"No saved prescription.",{class:"workspace-source"}),button("Reconnect and refresh",()=>offlineShell?location.reload():action(()=>client.read(date),"Saved records loaded.")),button("Clear offline reference",()=>action(()=>client.clearCache(),"Offline reference cleared.")));out.append(n);return;
 }
 archivePanel(out);scratchPanel(out);
 if(!r){out.append(button("Reload saved records",()=>offlineShell?location.reload():action(()=>client.read(date),"Saved records loaded.")));return;}
 const dates=el("label","Sample date"),sel=el("select");for(const d of ["2027-09-01","2027-09-02","2027-09-03"])sel.append(el("option",d,{value:d}));sel.value=date;sel.addEventListener("change",()=>{date=sel.value;selectedSession=null;step=0;tab="Today";action(async()=>{batch=await batchStore.read();if(batch)return {status:"local-saved"};return client.read(date);},"Saved records loaded.");});dates.append(sel);out.append(dates,button("Refresh saved records",()=>action(()=>client.read(date),"Saved records loaded.")));
 out.append(button("Clear offline reference",()=>action(()=>client.clearCache(),"Offline reference cleared.")));
 out.append(el("p","Unfinished typing is recovered locally when available. Use Save unfinished entry for a verified database draft."));
 const day=r.day,sessions=day.workout.sessions??[],paused=r.paused.includes(date),s=sessions.find(x=>x.id===selectedSession);
 out.append(button(paused?"Resume sample logging":"Pause sample logging",()=>write(paused?"resume":"pause",{date,...(paused?{confirmed:true}:{})},r.version)));
 if(paused)out.append(el("p","Sample logging paused. Resume is not medical clearance."));
 if(tab==="Today"){
  if(!sessions.length)out.append(el("p",day.source.candidate?.dayType==="rest"?"Planned rest day.":"No assigned workouts."));
  for(const s of sessions){const n=card(s.title);n.append(el("p",s.status.completedBouts+"/"+s.status.plannedBouts+" prescribed bouts completed"),button("Open workout",()=>{selectedSession=s.id;step=Math.max(0,s.sequence.findIndex(t=>!s.lines.find(l=>l.id===t.lineId).attempts.some(a=>a.bout===t.bout)));tab="Workout";render();}));if(!offlineShell&&!paused&&["scheduled","started"].includes(s.status.lifecycle))n.append(button("Download session for offline logging",()=>action(async()=>{const fresh=await transport.read(date);if(fresh.version!==r.version)return {status:"review",reason:"Refresh before downloading."};await batchStore.apply({type:"download",report:fresh,sessionId:s.id,now:Date.now(),captureDays:7});return {status:"local-saved"};},"Workout downloaded. Local logging only.")));out.append(n);}
 }else if(tab==="Program"){
  editor.program(r,out);
 }else if(tab==="Workout"&&s){
  const t=s.sequence[step],l=s.lines.find(x=>x.id===t.lineId),target={date,sessionId:s.id,lineId:l.id,bout:t.bout},prev=l.attempts.find(a=>a.bout===t.bout),draft=r.drafts.find(x=>x.sessionId===s.id&&x.lineId===l.id&&x.bout===t.bout),n=card(s.title);
  n.append(el("p","Step "+(step+1)+" of "+s.sequence.length),el("p",l.raw),el("p",l.basis==="total"?"Total":l.basis+" side"));
  if(s.status.lifecycle==="scheduled")n.append(button("Start workout",()=>write("start",{date,sessionId:s.id},r.version),paused));
  if(s.status.lifecycle==="started"||prev){
   const f=el("form"),statusLabel=el("label","Result status"),status=el("select");
   for(const x of ["completed","partial","skipped",...(["jump","throw","sprint","skill"].includes(l.kind)?["invalid"]:[])])status.append(el("option",x,{value:x}));status.value=draft?.status??prev?.status??"completed";statusLabel.append(status);f.append(statusLabel);
   const fields=l.loggingFields.filter(x=>!(l.context.kind==="endurance"&&l.context.finalRecovery===false&&t.bout===l.bouts&&x.key==="rest"));
   const inputs=fields.map(x=>{const lab=el("label",labels[x.key]??x.key+" ("+x.unit+")"),i=el("input",null,{type:"number",step:"any",inputmode:"decimal"});i.value=draft?draft.values[x.key]??"":prev?.metrics.find(m=>m.key===x.key)?.value??"";lab.append(i);f.append(lab);return [x.key,i];});
   const scratchTarget={mode:"online",...target,version:r.version,head:prev?.id??null,downloadedAt:null};
   const localDraft=bindScratchForm({scratch,target:scratchTarget,status,inputs,form:f,el,button});
   const raw=()=>Object.fromEntries(inputs.map(([k,i])=>[k,i.value]));
   const base=()=>({...target,status:status.value,correctionId:draft?draft.correctionId:prev?.id??null});
   f.addEventListener("submit",e=>{e.preventDefault();if(localDraft.blocked())return say("Restore or discard local typing first.");const values={};if(status.value!=="skipped")for(const [k,v] of Object.entries(raw())){if(v.trim()!==""){if(!Number.isFinite(Number(v)))return say("Check the number.");values[k]=Number(v);}}write("record",{...base(),values},r.version,localDraft.clear);});
   f.append(button("Save unfinished entry",()=>{if(localDraft.blocked())return say("Restore or discard local typing first.");write("save-result-draft",{...base(),values:raw()},r.version,localDraft.clear);}),el("button",prev?"Save correction":"Record result",{type:"submit"}));
   n.append(f,el("p",draft?"Saved unfinished entry recovered.":prev?"Recorded result.":"No saved entry for this bout."));
   if(draft)n.append(button("Discard saved draft",()=>write("discard-result-draft",target,r.version)));
   if(prev?.status==="completed")n.append(button("Review matched benchmark",()=>write("benchmark",{attemptId:prev.id,conditions:"matched",confirmed:true},r.version)));
  }
  if(s.status.lifecycle==="started"&&!paused&&!l.attempts.length)timers.mount(l,n,{mode:"online",date,sessionId:s.id,lineId:l.id,bout:0,version:r.version,head:null,downloadedAt:null});
  n.append(button("Previous step",()=>{step--;render();},step===0),button("Next step",()=>{step++;render();},step===s.sequence.length-1));
  if(s.status.lifecycle==="started")n.append(button("Finish completed",()=>write("close",{date,sessionId:s.id,completion:"completed"},r.version)),button("Finish partial",()=>write("close",{date,sessionId:s.id,completion:"partial"},r.version)));
  out.append(n);editor.adjustments(r,s,t,l,out);
 }else if(tab==="Progress"){
  const n=card("Saved performance and workload");for(const w of day.workload.metrics??[])n.append(el("p",w.measure+" · planned "+w.planned+" · observed "+(w.actualKnownSubtotal??"not logged")+" · extra "+(w.extraKnownSubtotal??"not logged")));
  for(const s of r.performance.series??[])n.append(el("p","Best reviewed: "+(s.best===null?"not established":s.best+" "+s.unit)));
  out.append(n);
 }else if(tab==="Recovery"){
  const n=card("Recovery check-in"),f=el("form"),old=r.recovery.find(x=>x.date===date);
  const fields=[["sleep","Sleep (hours)"],["fatigue","Fatigue (1–5)"],["soreness","Soreness (1–5)"]].map(([k,title])=>{const lab=el("label",title),i=el("input",null,{type:"number",step:"any"});i.value=old?.[k]??"";lab.append(i);f.append(lab);return[k,i];});
  f.append(el("button","Save recovery",{type:"submit"}));f.addEventListener("submit",e=>{e.preventDefault();write("recovery",{date,values:Object.fromEntries(fields.map(([k,i])=>[k,i.value===""?null:Number(i.value)]))},r.version);});n.append(f);out.append(n);
 }
}
action(async()=>{batch=await batchStore.read();if(batch)return {status:"local-saved"};return client.read(date);},"Saved records loaded.");
