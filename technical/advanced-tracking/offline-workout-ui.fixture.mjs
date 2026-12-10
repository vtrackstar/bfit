// Offline session view. Only explicitly saved local entries count; server acceptance is separate.
export function renderOfflineSession({batch,timers,tripCommands=batch.commands.length,out,el,card,button,act,offlineShell,sync,append,discard,pause,resume,reopen}){
 const p=batch.packet,n=card("Downloaded workout — offline logging"),records=batch.commands.filter(c=>c.type==="record"),started=p.wasStarted||batch.commands.some(c=>c.type==="start"),closed=batch.commands.some(c=>c.type==="close");
 const expired=Date.now()<p.downloadedAt||Date.now()-p.downloadedAt>86400000*(p.captureDays??1);
 const locked=batch.sealed||expired;
 n.append(el("h3",p.title+" · "+p.date),el("p","Saved on this browser only. No confirmed training credit until server synchronization."),el("p",records.length+" of "+p.sequence.length+" bouts recorded locally · "+batch.receipts.length+" of "+batch.commands.length+" commands acknowledged by server",{id:"offline-batch-count"}));
 if(expired)n.append(el("p","Download expired. Existing entries are retained; reconnect to synchronize."));
 if(batch.conflict)n.append(el("p","Server conflict. Pending work retained. No automatic overwrite or retry of rejected changes."));
 if(!batch.sealed)n.append(button(batch.localPaused?"Resume local logging":"Pause local logging",()=>act(batch.localPaused?resume:pause,batch.localPaused?"Local logging resumed.":"Local logging paused.")));
 if(batch.localPaused)n.append(el("p","Local logging paused. Stop affected exercise if pain occurs; seek appropriate professional guidance. Resuming logging is not medical clearance."));
 if(!started&&!locked&&!batch.localPaused)n.append(button("Start downloaded workout",()=>act(()=>append("start",{}),"Start saved locally.")));
 if(!batch.commands.length&&!batch.sealed)n.append(button("Discard unused download",()=>act(discard,"Unused download removed.")));
 if(started&&!closed&&!locked&&!batch.localPaused){const next=p.lines.find(l=>l.timer&&!records.some(c=>c.lineId===l.id));if(next)timers?.mount(next,n);}
 for(const [i,t] of p.sequence.entries()){
  const l=p.lines.find(x=>x.id===t.lineId),rec=records.find(x=>x.lineId===t.lineId&&x.bout===t.bout),section=el("section");
  section.append(el("h3","Step "+(i+1)+" · "+l.raw),el("p",l.basis+" · bout "+t.bout+(t.round?" · round "+t.round:"")));
  if(rec){section.append(el("p",rec.status+" · "+Object.entries(rec.values).map(([k,v])=>k+": "+v).join(" · "),{class:"workspace-source"}));n.append(section);continue;}
  if(started&&!closed&&!locked&&!batch.localPaused){
   const f=el("form"),label=el("label","Offline result status"),status=el("select",null,{"aria-label":"Offline result status "+(i+1)});
   for(const a of ["completed","partial","skipped"])status.append(el("option",a,{value:a}));label.append(status);f.append(label);
   const inputs=l.fields.filter(x=>!(l.omitLastRest&&t.bout===l.bouts&&x.key==="rest")).map(x=>{const label=el("label",x.key+" ("+x.unit+")"),input=el("input",null,{type:"number",step:"any",inputmode:"decimal","aria-label":"Offline "+x.key+" "+(i+1)});label.append(input);f.append(label);return [x.key,input];});
   f.addEventListener("submit",e=>{e.preventDefault();const values={};if(status.value!=="skipped")for(const [k,v] of inputs){if(v.value!=="")values[k]=Number(v.value);}act(()=>append("record",{lineId:l.id,bout:t.bout,status:status.value,values,correctionId:null}),"Result saved locally — pending synchronization.");});
   f.append(el("button","Save offline result "+(i+1),{type:"submit"}));section.append(f);
  }else section.append(el("p","Not recorded locally."));
  n.append(section);
 }
 if(started&&!closed&&!locked&&records.length){n.append(button("Finish offline completed",()=>act(()=>append("close",{completion:"completed"}),"Completion saved locally.")),button("Finish offline partial",()=>act(()=>append("close",{completion:"partial"}),"Partial completion saved locally.")));}
 if(offlineShell)n.append(button("Reconnect and reopen",reopen));
 else if(tripCommands&&!batch.conflict)n.append(button(batch.sealed?"Retry offline synchronization":"Confirm and synchronize offline workout",()=>act(sync,"Offline workout synchronized.")));
 if(batch.conflict)n.append(el("pre",JSON.stringify(batch.commands.filter(c=>!batch.receipts.some(r=>r.commandId===c.id)),null,2),{class:"workspace-source"}));
 n.append(el("p","Stop affected exercise if pain occurs. Offline logging is not training clearance. Unsaved typing is not retained."));out.append(n);
}
