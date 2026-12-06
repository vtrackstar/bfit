import {emptyLog,loadLog,saveLog,editEntry,progress,backupJSON,restoreJSON,exportCSV,localDate,storageKey,safetySourceForPlan,preserveInterruptions,ensureCanClear} from "./workout-tracker.mjs";

const el=(tag,text,attrs={})=>{
  const node=document.createElement(tag);
  if(text!==null)node.textContent=text;
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  return node;
};
function download(text,name,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const link=el("a",null,{href:url,download:name});
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Mount only inside the delivered Train/Track surface, never inside a free learning guide.
export function mountTracker(root,plan,{storage,clock=()=>new Date()}={}){
  // This sample is intentionally not the delivered paid Train adapter. Prevent a parallel unguarded paid tracker.
  if(safetySourceForPlan(plan)!=="paid-tracker-preview")throw Error("Use the guarded paid Train interface for delivered programs.");
  let log=emptyLog(plan),storageBlocked=false,observedRaw=null,hasSnapshot=false;
  let safety=null;
  const safetyHost=el("section",null,{"aria-label":"Training safety"});
  const interruptedPicker=el("select",null,{"aria-label":"Workout interrupted by symptoms"});
  interruptedPicker.append(el("option","Choose the workout you stopped (optional)",{value:""}));
  for(const s of plan.sessions)interruptedPicker.append(el("option","Week "+s.planned_week+" — "+s.label,{value:s.session_id}));
  const interruptedButton=el("button","Record interrupted workout",{type:"button"});
  const interruptedHelp=el("p","Stop exercising first. If you interrupted a workout, you can record it here without earning completion credit. Previous notes are retained.");
  const interruptedControls=el("div",null);interruptedControls.append(interruptedHelp,interruptedPicker,interruptedButton);
  const heading=el("h2","Your workout progress");
  const summary=el("p",null,{"aria-live":"polite","data-summary":""});
  const meter=el("progress",null,{"aria-label":"Required workouts completed"});
  const message=el("p","",{"role":"status","aria-live":"polite","data-message":""});
  const intro=el("p","Mark workouts complete as you go, or enter earlier workouts from your paper log. Optional workouts do not count toward your required total.");
  const privacy=el("p","Your log saves the date you trained and the time you enter it, using your device clock. It stays in this browser unless you download and share it. Download a backup before switching devices or clearing your browser. Safety pauses are local to this browser and may not carry over to another device or backup. If you stopped because of symptoms, follow the advice you received before returning to training.");
  const controls=el("div",null,{"class":"tracker-actions"});
  const backup=el("button","Download backup",{type:"button"});
  const csv=el("button","Download workout log",{type:"button"});
  const file=el("input",null,{type:"file",accept:".json,application/json",id:"bfit-restore"});
  const restoreLabel=el("label","Restore a BFit backup",{for:"bfit-restore"});
  const clear=el("button","Clear saved progress",{type:"button"});
  controls.append(csv,backup,restoreLabel,file,clear);
  const list=el("div",null,{"class":"tracker-sessions"});
  root.replaceChildren(heading,safetyHost,interruptedControls,intro,summary,meter,message,list,privacy,controls);
  function announce(text){message.textContent=text;}
  try {
    storage??=window.localStorage;
    const source=safetySourceForPlan(plan);
    if(source&&globalThis.BFitManualSafety)safety=globalThis.BFitManualSafety.create(source,storage,{today:()=>localDate(clock())});
    observedRaw=storage.getItem(storageKey(plan));hasSnapshot=true;
    log=observedRaw===null?emptyLog(plan):loadLog(plan,storage);
    if(storage.getItem(storageKey(plan))!==observedRaw)throw Error("Saved progress changed.");
  } catch {
    storageBlocked=true;
    announce("Saved progress could not be loaded. Restore a backup or clear saved progress to start again. Your existing saved data has not been replaced.");
  }
  function updateSummary(){
    if(storageBlocked){summary.textContent="Saved progress is unavailable.";meter.hidden=true;return;}
    const p=progress(plan,log,clock());
    summary.textContent=p.required? p.completed+" of "+p.required+" required workouts marked complete ("+Math.floor(p.percent)+"%)":"This plan has no required workouts.";
    meter.hidden=!p.required;meter.max=p.required||1;meter.value=p.completed;
  }
  function ensureCurrent(){
    if(!hasSnapshot||storage.getItem(storageKey(plan))!==observedRaw)throw Error("Saved progress changed in another tab. Reload before editing, restoring or clearing your log.");
  }
  function safetyBlocked(){return !safety||!safety.canTrain();}
  function ensureSafety(){if(safetyBlocked())throw Error("Training is paused. Previous records remain available. Follow the safety guidance before editing or restoring progress.");}
  function persist(next){ensureCurrent();saveLog(plan,next,storage);observedRaw=JSON.stringify(next);if(storage.getItem(storageKey(plan))!==observedRaw)throw Error("Saved progress could not be confirmed. Reload before editing.");}
  function commit(next){
    if(storageBlocked){announce("Restore a backup or clear saved progress before editing.");return false;}
    try { ensureSafety();persist(next);log=next;updateSummary();announce("Progress saved on this device.");return true; }
    catch (err) {announce("Progress could not be saved. "+err.message);return false;}
  }
  function renderRows(){
    list.replaceChildren();
    let currentWeek=null,group;
    for(const s of plan.sessions){
      if(currentWeek!==s.planned_week){
        currentWeek=s.planned_week;group=el("section",null,{"aria-label":"Week "+currentWeek});
        group.append(el("h3","Week "+currentWeek));list.append(group);
      }
      const e=log.entries.find(x=>x.session_id===s.session_id);
      const field=el("fieldset",null,{"data-session":s.session_id});
      field.append(el("legend",s.label+(s.required?"":" (optional)")));
      const check=el("input",null,{type:"checkbox",id:"check-"+s.session_id});
      check.checked=["completed","adapted"].includes(e.status);check.disabled=e.status==="interrupted";
      const checkLabel=el("label","Mark workout complete",{for:check.id});
      const row=el("div",null,{"class":"tracker-check"});row.append(check,checkLabel);field.append(row);
      const dateCopy=e=>e.status==="interrupted"?"Interrupted workout — no completion credit.":e.completed_on?"Date trained: "+e.completed_on+(e.completed_on>localDate(clock())?" — future date; not counted. Correct the date.":""):["completed","adapted"].includes(e.status)?"Date trained: not entered":"";
      const dateSummary=el("p",dateCopy(e));field.append(dateSummary);
      const details=el("details",null);details.append(el("summary","Edit workout details or log an earlier workout"));
      const status=el("select",null,{id:"status-"+s.session_id});
      for(const [value,label] of [["not_started","Not yet completed"],["missed","Missed"],["completed","Completed"],["adapted","Completed with a planned adjustment"],["interrupted","Interrupted — no completion credit"]]){
        status.append(el("option",label,{value}));
      }
      status.value=e.status;status.disabled=e.status==="interrupted";
      const date=el("input",null,{type:"date",id:"date-"+s.session_id,max:localDate(clock())});date.value=e.completed_on;
      const source=el("select",null,{id:"source-"+s.session_id});
      for(const [value,label] of [["native","Logged today"],["historical","Earlier workout"],["paper","Paper log"],["import","Imported log"]])source.append(el("option",label,{value}));
      source.value=e.entry_source||"historical";
      const notes=el("textarea",null,{id:"notes-"+s.session_id,maxlength:"1000",rows:"2"});notes.value=e.notes;
      for(const [label,control] of [["Workout status",status],["Date you trained (leave blank if unknown)",date],["How you're entering this workout",source],["Training notes (optional)",notes]])details.append(el("label",label,{for:control.id}),control);
      const stamp=el("p",e.recorded_at?"First entered: "+new Date(e.recorded_at).toLocaleString()+" (device time)":"Not logged yet.");details.append(stamp);
      const save=el("button","Save workout details",{type:"button"});
      details.append(save);field.append(details);group.append(field);
      const refresh=()=>{
        const current=log.entries.find(x=>x.session_id===s.session_id);
        check.checked=["completed","adapted"].includes(current.status);check.disabled=current.status==="interrupted";
        dateSummary.textContent=dateCopy(current);
        status.value=current.status;status.disabled=current.status==="interrupted";date.value=current.completed_on;source.value=current.entry_source||"historical";notes.value=current.notes;
        stamp.textContent=current.recorded_at?"First entered: "+new Date(current.recorded_at).toLocaleString()+" (device time)":"Not logged yet.";
      };
      check.addEventListener("change",()=>{
        try{
          const patch={status:check.checked?"completed":"not_started",entry_source:"native"};
          const next=editEntry(plan,log,s.session_id,patch,clock());
          if(commit(next))refresh();else check.checked=["completed","adapted"].includes(log.entries.find(x=>x.session_id===s.session_id).status);
        }catch(err){announce(err.message);check.checked=["completed","adapted"].includes(log.entries.find(x=>x.session_id===s.session_id).status);}
      });
      save.addEventListener("click",()=>{
        try{
          const next=editEntry(plan,log,s.session_id,{status:status.value,completed_on:date.value,entry_source:source.value,notes:notes.value},clock());
          if(commit(next))refresh();
        }catch(err){announce(err.message);}
      });
    }
  }
  function refresh(){
    updateSummary();renderRows();const blocked=safetyBlocked();
    csv.disabled=storageBlocked;backup.disabled=storageBlocked;
    for(const field of list.querySelectorAll("fieldset"))field.disabled=storageBlocked||blocked;
    file.disabled=blocked;clear.disabled=blocked||(!storageBlocked&&log.entries.some(e=>e.status==="interrupted"));
    interruptedControls.hidden=!blocked;
    interruptedButton.disabled=storageBlocked||!safety;
    if(!safety){safetyHost.textContent="The safety check is unavailable for this plan. Training and editing are paused; previous records remain available.";}
  }
  function mountSafety(){
    if(safety)safety.mount(safetyHost,{onStop:()=>{mountSafety();refresh();},onReturn:()=>{mountSafety();refresh();}});
  }
  interruptedButton.addEventListener("click",()=>{
    if(!safetyBlocked()||!safety||storageBlocked)return;
    if(!interruptedPicker.value){announce("Choose the workout you stopped.");return;}
    try{
      const next=editEntry(plan,log,interruptedPicker.value,{status:"interrupted"},clock());
      persist(next);log=next;refresh();announce("Interrupted workout recorded. It does not count toward completion. Previous notes are retained.");
    }catch(err){announce("Interrupted workout could not be saved. "+err.message);}
  });
  window.addEventListener("storage",event=>{
    if(event.key===null||event.key?.startsWith("bfit-safety-v1:")){mountSafety();refresh();}
  });
  csv.addEventListener("click",()=>download(exportCSV(plan,log),"bfit-workout-log.csv","text/csv;charset=utf-8"));
  backup.addEventListener("click",()=>download(backupJSON(plan,log),"bfit-workout-backup.json","application/json"));
  file.addEventListener("change",async()=>{
    const chosen=file.files?.[0];if(!chosen)return;
    try{
      if(chosen.size>3000000)throw Error("Choose a valid BFit backup.");
      ensureSafety();const restored=restoreJSON(plan,await chosen.text(),clock());
      const next=preserveInterruptions(plan,log,restored);
      if(!window.confirm("Replace this program's saved progress with this backup?"))return;
      ensureSafety();persist(next);log=next;storageBlocked=false;refresh();announce("Backup restored.");
    }catch(err){announce("Backup not restored. "+err.message);}
    finally{file.value="";}
  });
  clear.addEventListener("click",()=>{
    if(!window.confirm("Clear this program's saved progress from this device? Download a backup first if you want to keep it."))return;
    try{ensureSafety();ensureCurrent();ensureCanClear(plan,log);storage.removeItem(storageKey(plan));if(storage.getItem(storageKey(plan))!==null)throw Error("Clearing could not be confirmed. Reload before editing.");observedRaw=null;log=emptyLog(plan);storageBlocked=false;refresh();announce("Saved progress cleared from this device.");}
    catch(err){announce("Saved progress could not be cleared. "+err.message);}
  });
  mountSafety();refresh();
}
