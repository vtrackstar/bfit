import {emptyLog,loadLog,saveLog,editEntry,progress,backupJSON,restoreJSON,exportCSV,localDate,storageKey} from "./workout-tracker.mjs";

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
  let log=emptyLog(plan),storageBlocked=false,observedRaw=null,hasSnapshot=false;
  const heading=el("h2","Your workout progress");
  const summary=el("p",null,{"aria-live":"polite","data-summary":""});
  const meter=el("progress",null,{"aria-label":"Required workouts completed"});
  const message=el("p","",{"role":"status","aria-live":"polite","data-message":""});
  const intro=el("p","Mark workouts complete as you go, or enter earlier workouts from your paper log. Optional workouts do not count toward your required total.");
  const privacy=el("p","Your log saves the date you trained and the time you enter it, using your device clock. It stays in this browser unless you download and share it. Download a backup before switching devices or clearing your browser.");
  const controls=el("div",null,{"class":"tracker-actions"});
  const backup=el("button","Download backup",{type:"button"});
  const csv=el("button","Download workout log",{type:"button"});
  const file=el("input",null,{type:"file",accept:".json,application/json",id:"bfit-restore"});
  const restoreLabel=el("label","Restore a BFit backup",{for:"bfit-restore"});
  const clear=el("button","Clear saved progress",{type:"button"});
  controls.append(csv,backup,restoreLabel,file,clear);
  const list=el("div",null,{"class":"tracker-sessions"});
  root.replaceChildren(heading,intro,summary,meter,message,list,privacy,controls);
  function announce(text){message.textContent=text;}
  try {
    storage??=window.localStorage;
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
  function persist(next){ensureCurrent();saveLog(plan,next,storage);observedRaw=JSON.stringify(next);if(storage.getItem(storageKey(plan))!==observedRaw)throw Error("Saved progress could not be confirmed. Reload before editing.");}
  function commit(next){
    if(storageBlocked){announce("Restore a backup or clear saved progress before editing.");return false;}
    try { persist(next);log=next;updateSummary();announce("Progress saved on this device.");return true; }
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
      check.checked=["completed","adapted"].includes(e.status);
      const checkLabel=el("label","Mark workout complete",{for:check.id});
      const row=el("div",null,{"class":"tracker-check"});row.append(check,checkLabel);field.append(row);
      const dateCopy=e=>e.completed_on?"Date trained: "+e.completed_on+(e.completed_on>localDate(clock())?" — future date; not counted. Correct the date.":""):["completed","adapted"].includes(e.status)?"Date trained: not entered":"";
      const dateSummary=el("p",dateCopy(e));field.append(dateSummary);
      const details=el("details",null);details.append(el("summary","Edit workout details or log an earlier workout"));
      const status=el("select",null,{id:"status-"+s.session_id});
      for(const [value,label] of [["not_started","Not yet completed"],["missed","Missed"],["completed","Completed"],["adapted","Completed with a planned adjustment"]]){
        status.append(el("option",label,{value}));
      }
      status.value=e.status;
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
        check.checked=["completed","adapted"].includes(current.status);
        dateSummary.textContent=dateCopy(current);
        status.value=current.status;date.value=current.completed_on;source.value=current.entry_source||"historical";notes.value=current.notes;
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
  function refresh(){updateSummary();renderRows();csv.disabled=storageBlocked;backup.disabled=storageBlocked;for(const field of list.querySelectorAll("fieldset"))field.disabled=storageBlocked;}
  csv.addEventListener("click",()=>download(exportCSV(plan,log),"bfit-workout-log.csv","text/csv;charset=utf-8"));
  backup.addEventListener("click",()=>download(backupJSON(plan,log),"bfit-workout-backup.json","application/json"));
  file.addEventListener("change",async()=>{
    const chosen=file.files?.[0];if(!chosen)return;
    try{
      if(chosen.size>3000000)throw Error("Choose a valid BFit backup.");
      const next=restoreJSON(plan,await chosen.text(),clock());
      if(!window.confirm("Replace this program's saved progress with this backup?"))return;
      persist(next);log=next;storageBlocked=false;refresh();announce("Backup restored.");
    }catch(err){announce("Backup not restored. "+err.message);}
    finally{file.value="";}
  });
  clear.addEventListener("click",()=>{
    if(!window.confirm("Clear this program's saved progress from this device? Download a backup first if you want to keep it."))return;
    try{ensureCurrent();storage.removeItem(storageKey(plan));observedRaw=null;log=emptyLog(plan);storageBlocked=false;refresh();announce("Saved progress cleared from this device.");}
    catch(err){announce("Saved progress could not be cleared. "+err.message);}
  });
  refresh();
}
