import { inspectAuthority, mutateAuthority } from "../runtime/common-transaction.fixture.mjs";
import { createPersonalLocalStore } from "../shared/workout-import/personal-store-adapter-candidate.mjs";
import { createPersonalAttemptRecord } from "../shared/workout-import/personal-records-candidate.mjs";
import { prepareSavedPersonalSession, restoreActivePersonalSession } from "../shared/workout-import/saved-program-runner.mjs";
import { startSessionRun, recordSet, skipCurrentSet, finishCurrentMovement, finishSessionRun } from "../shared/workout-import/native-session-runner-candidate.mjs";

const store=createPersonalLocalStore({inspectAuthority,mutateAuthority});
const library=document.querySelector("#library");
const runner=document.querySelector("#runner");
const historyContent=document.querySelector("#history-content");
const statusNode=document.querySelector("#status");
let current=null;
let actionInProgress=false;
let startingSession=false;
const setLibraryStarting=busy=>library.querySelectorAll("button[data-session-action]").forEach(control=>{control.disabled=busy||control.dataset.activeAttempts==="multiple";});
const setRunnerBusy=busy=>{runner.setAttribute("aria-busy",String(busy));runner.querySelectorAll("button,input").forEach(control=>{control.disabled=busy;});};
const focusRunnerHeading=()=>{const heading=runner.querySelector("h3")??runner.querySelector("h2");heading?.focus({preventScroll:true});};
const makeId=prefix=>prefix+"_"+crypto.randomUUID();
const now=()=>new Date().toISOString();
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(className)node.className=className;return node;};
const button=(text,handler,secondary=false)=>{const node=el("button",text,secondary?"secondary":"");node.type="button";node.addEventListener("click",handler);return node;};
const status=text=>{statusNode.textContent=text;};
const range=value=>value.min===value.max?String(value.min):value.min+"–"+value.max;
const formatDate=value=>{try{return new Date(value).toLocaleString();}catch{return value;}};
function movementPreview(movement){
  const target=movement.target??{},sets=range(target.sets),metric=movement.executionMetric;
  if(metric==="distance")return sets+" set(s) · "+range(target.athletic.distance)+" "+target.athletic.distance.unit;
  if(metric==="elapsed-time")return sets+" set(s) · "+range(target.athletic.time)+" "+target.athletic.time.unit;
  if(metric==="hold-duration")return sets+" set(s) · "+range(target.athletic.duration)+" "+target.athletic.duration.unit+" hold";
  if(metric==="sprint-time")return sets+" set(s) · "+target.athletic.distance.value+" "+target.athletic.distance.unit+" sprint · "+range(target.athletic.time)+" "+target.athletic.time.unit;
  const reps=range(target.reps)+" reps";
  const load=metric==="loaded-repetitions"&&target.load? " · "+target.load.value+" "+target.load.unit:"";
  return sets+" set(s) · "+reps+load;
}

function formatHistoryEntry(attempt,programs,entry){
  const program=programs.find(item=>item.id===attempt.programId);
  const session=program?.sessions.find(item=>item.id===attempt.sessionId);
  const movement=session?.movements.find(item=>item.id===entry.movementId);
  const name=movement?.name??"Movement";
  const setLabel="Set "+(entry.setIndex+1);
  const metric=movement?.executionMetric;
  const actual=entry.athleticResult?.actual??{};
  if(metric==="distance"&&actual.distance)return name+" ("+setLabel+"): "+actual.distance.value+" "+actual.distance.unit;
  if(metric==="elapsed-time"&&actual.time)return name+" ("+setLabel+"): "+actual.time.value+" "+actual.time.unit;
  if(metric==="hold-duration"&&actual.duration)return name+" ("+setLabel+"): "+actual.duration.value+" "+actual.duration.unit+" hold";
  if(metric==="sprint-time"&&actual.distance&&actual.time)return name+" ("+setLabel+"): "+actual.distance.value+" "+actual.distance.unit+" in "+actual.time.value+" "+actual.time.unit;
  const load=entry.load!==null&&entry.load!==undefined?" · "+entry.load+" "+entry.loadUnit:"";
  return name+" ("+setLabel+"): "+entry.reps+" reps"+load;
}
function renderHistory(attempts,programs=[]){
  historyContent.replaceChildren();
  if(!attempts.length){historyContent.append(el("p","No imported workout sessions recorded yet.","muted"));return;}
  for(const attempt of [...attempts].sort((a,b)=>b.startedAt.localeCompare(a.startedAt)).slice(0,20)){
    const row=el("div","","history-row");
    const program=programs.find(item=>item.id===attempt.programId);
    const session=program?.sessions.find(item=>item.id===attempt.sessionId);
    const label=attempt.status==="active"?"In progress":attempt.status==="completed"?"Completed":"Completed with skips";
    const sessionName=session?.sourceSessionLabel??"Workout session";
    row.append(el("strong",(program?.name??"Saved workout")+" · "+sessionName+" · "+label),el("p",formatDate(attempt.startedAt)+" · "+attempt.entries.length+" result(s) saved · "+attempt.skipped.length+" skipped","muted"));
    const recent=attempt.entries.slice(-3).map(entry=>formatHistoryEntry(attempt,programs,entry));
    if(recent.length)row.append(el("p",recent.join(" · "),"muted"));
    historyContent.append(row);
  }
}
function renderLibrary(data){
  library.replaceChildren();
  if(!data.programs.length){
    const empty=el("section","","panel");
    empty.append(el("h2","No imported programs yet"),el("p","Import a CSV, TSV, Excel or Word workout file, review it, and save it to this device."));
    const link=el("a","Import a workout");link.href="./import.html";link.className="action";empty.append(link);
    library.append(empty);return;
  }
  const actions=el("div","","library-actions");
  const importLink=el("a","Import another workout");importLink.href="./import.html";importLink.className="action";
  actions.append(importLink);library.append(actions);
  for(const program of data.programs){
    const panel=el("section","","panel");
    panel.append(el("h2",program.name),el("p",program.sessions.length+" saved session(s) · Imported "+formatDate(program.createdAt),"muted"));
    for(const session of [...program.sessions].sort((a,b)=>a.order-b.order)){
      const section=el("div","","movement");
      const title=session.sourceSessionLabel??("Session "+(session.order+1));
      section.append(el("h3",title));
      const context=[session.sourceContext?.phase? "Phase "+session.sourceContext.phase:null,session.sourceContext?.week? "Week "+session.sourceContext.week:null,session.sourceContext?.day??session.sourceContext?.date??null].filter(Boolean).join(" · ");
      section.append(el("p",context||session.dayType,"muted"));
      if(session.movements.length){
        const preview=el("ul",undefined,"movement-preview");
        for(const movement of session.movements.slice(0,4)){
          const group=movement.group?movement.group+" · ":"";
          preview.append(el("li",group+movement.name+" · "+movementPreview(movement)));
        }
        if(session.movements.length>4)preview.append(el("li",(session.movements.length-4)+" more movement(s)"));
        section.append(preview);
      }
      if(session.dayType!=="training"||!session.movements.length){
        section.append(el("p","This is a rest or non-executable day. No workout was created for it.","muted"));
      }else{
        const attempts=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id);
        const active=attempts.filter(a=>a.status==="active");
        const action=button(active.length===1?"Resume session":active.length>1?"Review active attempts":"Start session",()=>void startSession(program,session,data));
        action.dataset.sessionAction="true";action.dataset.activeAttempts=active.length>1?"multiple":String(active.length);
        if(active.length>1||startingSession)action.disabled=true;
        section.append(el("p",attempts.length?attempts.length+" attempt(s) · "+attempts.filter(a=>a.status==="completed").length+" completed":"No sessions recorded yet","muted"),action);
      }
      panel.append(section);
    }
    library.append(panel);
  }
}
async function loadLibrary(){
  const data=await store.read(indexedDB);
  if(data.status!=="ready"){
    library.replaceChildren(el("p","Your saved programs need a local-record check before they can be opened.","muted"));
    historyContent.replaceChildren(el("p","Workout history is unavailable until the local records are checked.","muted"));
    status("Saved Personal records could not be validated. No changes were made.");
    return;
  }
  renderLibrary(data);
  renderHistory(data.attempts,data.programs);
  status(data.programs.length+" imported program(s) available on this device.");
}
async function persistState(nextState){
  if(!current)return false;
  try{
    const attempt=createPersonalAttemptRecord(current.program,current.session.id,nextState,{attemptId:current.attemptId,idFactory:()=>makeId("bfit_attempt")});
    status("Writing session history to this device…");
    const saved=await store.saveAttempt(indexedDB,attempt,{expectedRevision:current.revision});
    if(saved?.ok!==true){
      status(saved?.error??"Your records changed. Refresh and review the session before continuing.");
      return false;
    }
    status("Verifying saved session history…");
    const readback=await store.read(indexedDB);
    const savedAttempt=readback.status==="ready"?readback.attempts.find(item=>item.id===current.attemptId&&item.programId===current.program.id):null;
    const readbackProblems=[];
    if(readback.status!=="ready")readbackProblems.push("local record validation failed");
    else if(!savedAttempt)readbackProblems.push("attempt missing after save");
    else {
      if(savedAttempt.status!==attempt.status)readbackProblems.push("status "+savedAttempt.status+" != "+attempt.status);
      if(savedAttempt.entries.length!==attempt.entries.length)readbackProblems.push("results "+savedAttempt.entries.length+" != "+attempt.entries.length);
      else if(JSON.stringify(savedAttempt.entries)!==JSON.stringify(attempt.entries))readbackProblems.push("saved result values differ");
      if(JSON.stringify(savedAttempt.skipped)!==JSON.stringify(attempt.skipped))readbackProblems.push("saved skip details differ");
      if(savedAttempt.skipped.length!==attempt.skipped.length)readbackProblems.push("skips "+savedAttempt.skipped.length+" != "+attempt.skipped.length);
      if(JSON.stringify(savedAttempt.remainingMovementIds)!==JSON.stringify(attempt.remainingMovementIds))readbackProblems.push("remaining movement list differs");
    }
    if(readbackProblems.length){
      status("The saved set did not match local readback. Keep the current records unchanged and refresh. ("+readbackProblems.join("; ")+")");
      return false;
    }
    current.revision=readback.revision;
    current.state=nextState;
    renderLibrary(readback);
    renderHistory(readback.attempts,readback.programs);
    renderRunner();
    focusRunnerHeading();
    status("Set saved to this device. Your session history is up to date.");
    return true;
  }catch(error){
    status("The set was not saved: "+String(error?.message??error));
    return false;
  }
}
async function startSession(program,session,data){
  if(startingSession)return;
  if(actionInProgress){status("A session update is still saving. Try again when it finishes.");return;}
  startingSession=true;setLibraryStarting(true);
  try{
    const prepared=prepareSavedPersonalSession(program,session.id);
    if(prepared.status!=="READY_FOR_RUNNER_REVIEW"){status(prepared.reason??"This session cannot be started safely.");return;}
    const active=data.attempts.filter(a=>a.programId===program.id&&a.sessionId===session.id&&a.status==="active");
    if(active.length>1){status("More than one unfinished attempt exists. Review your saved history before starting another.");return;}
    const currentRevision=data.revision;
    if(active.length===1){
      try{
        current={program,session,plan:prepared.plan,state:restoreActivePersonalSession(session,prepared.plan,active[0]),attemptId:active[0].id,revision:currentRevision};
        renderRunner();focusRunnerHeading();status("Resumed your saved session.");
      }catch(error){current=null;status("This saved session needs review before it can resume: "+String(error?.message??error));}
      return;
    }
    const attemptId=makeId("bfit_attempt");
    const state=startSessionRun(prepared.plan,{startedAt:now()});
    current={program,session,plan:prepared.plan,state,attemptId,revision:currentRevision};
    if(await persistState(state))status("Session started. Your progress is saved as you record each set.");
    else current=null;
  }finally{
    startingSession=false;setLibraryStarting(false);
  }
}
function renderRunner(){
  runner.replaceChildren();
  if(!current){runner.classList.add("hidden");return;}
  runner.classList.remove("hidden");
  const panel=el("section","","panel");
  const heading=el("h2",current.program.name);heading.tabIndex=-1;
  panel.append(heading,el("p",current.session.sourceSessionLabel??("Session "+(current.session.order+1)),"muted"));
  const context=[current.session.sourceContext?.phase? "Phase "+current.session.sourceContext.phase:null,current.session.sourceContext?.week? "Week "+current.session.sourceContext.week:null,current.session.sourceContext?.day??current.session.sourceContext?.date??null].filter(Boolean).join(" · ");
  if(context)panel.append(el("p",context,"muted"));
  if(current.state.status!=="active"){
    panel.append(el("p",current.state.status==="completed"?"Session completed and saved.":"Session ended with work remaining. Your completed sets and skips are saved."));
    panel.append(button("Back to my programs",()=>{current=null;runner.classList.add("hidden");void loadLibrary();},true));
    runner.append(panel);return;
  }
  const movement=current.plan.movements[current.state.activeMovementIndex];
  if(!movement){
    panel.append(el("p","No active movement remains. End the session to save its final status."));
    panel.append(button("Finish session",()=>void endSession(),true));
    runner.append(panel);return;
  }
  const target=movement.target;
  const movementHeading=el("h3",movement.name);movementHeading.tabIndex=-1;
  panel.append(movementHeading);
  const sourceMovement=movement.sourceMovement??{};
  if(sourceMovement.group)panel.append(el("p","Program group: "+sourceMovement.group,"muted"));
  if(sourceMovement.role||sourceMovement.kind)panel.append(el("p",[sourceMovement.role,sourceMovement.kind].filter(Boolean).join(" · "),"muted"));
  panel.append(el("p","Target sets: "+range(target.sets),"muted"));
  panel.append(el("p","Set "+(current.state.activeSetIndex+1)+" of "+target.sets.max,"muted"));
  const metric=target.metric;
  const athletic=["distance","elapsed-time","hold-duration","sprint-time"].includes(metric);
  const addNumberInput=(id,labelText,unit,step="0.01")=>{
    const label=el("label",labelText+(unit?" ("+unit+")":""));
    const input=document.createElement("input");input.id=id;input.type="number";input.min="0";input.step=step;input.required=true;input.inputMode="decimal";
    label.append(input);panel.append(label);return input;
  };
  let reps=null,load=null,distance=null,time=null,duration=null;
  if(athletic){
    const a=target.athletic;
    if(metric==="distance"){
      panel.append(el("p","Target distance: "+range(a.distance)+" "+a.distance.unit,"target"));
      distance=addNumberInput("actual-distance","Actual distance",a.distance.unit);
    }else if(metric==="elapsed-time"){
      panel.append(el("p","Target time: "+range(a.time)+" "+a.time.unit,"target"));
      time=addNumberInput("actual-time","Actual elapsed time",a.time.unit);
    }else if(metric==="hold-duration"){
      panel.append(el("p","Target hold: "+range(a.duration)+" "+a.duration.unit,"target"));
      duration=addNumberInput("actual-duration","Actual hold duration",a.duration.unit);
    }else{
      panel.append(el("p","Sprint distance: "+a.distance.value+" "+a.distance.unit,"target"));
      panel.append(el("p","Target sprint time: "+range(a.time)+" "+a.time.unit,"muted"));
      distance=addNumberInput("actual-distance","Actual measured distance",a.distance.unit);
      time=addNumberInput("actual-time","Actual sprint time",a.time.unit);
    }
  }else{
    panel.append(el("p","Target: "+range(target.reps)+" reps","target"));
    if(metric==="loaded-repetitions"){
      panel.append(el("p","Target load: "+target.load.value+" "+target.load.unit+" · "+target.loadBasis+" · "+target.sideBasis,"muted"));
    }
    if(target.rest)panel.append(el("p","Rest: "+target.rest.value+" "+target.rest.unit,"muted"));
    if(target.tempo)panel.append(el("p","Tempo: "+target.tempo,"muted"));
    const repsLabel=el("label","Reps completed");
    reps=document.createElement("input");reps.id="actual-reps";reps.type="number";reps.min="1";reps.step="1";reps.required=true;reps.inputMode="numeric";
    repsLabel.append(reps);panel.append(repsLabel);
    if(metric==="loaded-repetitions"){
      const loadLabel=el("label","Actual load ("+target.load.unit+")");
      load=document.createElement("input");load.id="actual-load";load.type="number";load.min="0";load.step="0.1";load.required=true;load.inputMode="decimal";
      loadLabel.append(load);panel.append(loadLabel);
    }
  }
  const save=button(athletic?"Save result":"Save set",async()=>{
    if(actionInProgress)return;
    actionInProgress=true;setRunnerBusy(true);
    const readNumber=(input,label,min=0)=>{
      if(!input||!input.value.trim())throw new Error("Enter "+label+" before saving.");
      const value=Number(input.value);
      if(!Number.isFinite(value)||value<min)throw new Error(label+" must be a valid number"+(min>0?" greater than zero.":"."));
      return value;
    };
    let actual;
    try{
      if(metric==="distance")actual={distance:{value:readNumber(distance,"the measured distance",0.000001),unit:target.athletic.distance.unit}};
      else if(metric==="elapsed-time")actual={time:{value:readNumber(time,"the elapsed time",0.000001),unit:target.athletic.time.unit}};
      else if(metric==="hold-duration")actual={duration:{value:readNumber(duration,"the hold duration",0.000001),unit:target.athletic.duration.unit}};
      else if(metric==="sprint-time")actual={
        distance:{value:readNumber(distance,"the measured sprint distance",0.000001),unit:target.athletic.distance.unit},
        time:{value:readNumber(time,"the sprint time",0.000001),unit:target.athletic.time.unit}
      };
      else{
        actual={reps:readNumber(reps,"completed reps",1)};
        if(load){actual.load=readNumber(load,"the actual load");actual.loadUnit=target.load.unit;actual.loadBasis=target.loadBasis;actual.sideBasis=target.sideBasis;}
      }
      const next=recordSet(current.state,current.plan,actual,{recordedAt:now()});
      status("Saving result to this device…");
      await persistState(next);
    }catch(error){status(String(error?.message??error));}
    finally{actionInProgress=false;setRunnerBusy(false);}
  });
  panel.append(save);
  const reasonLabel=el("label","Reason for skipping or finishing early (required)");
  const reason=document.createElement("input");reason.id="skip-reason";reason.maxLength=240;reason.placeholder="e.g. Ran out of time or stopped due to discomfort";
  reasonLabel.append(reason);panel.append(reasonLabel);
  panel.append(button("Skip this set",async()=>{
    if(actionInProgress)return;
    if(!reason.value.trim()){status("Enter a reason before skipping a set.");reason.focus();return;}
    actionInProgress=true;setRunnerBusy(true);
    try{const next=skipCurrentSet(current.state,current.plan,reason.value,{recordedAt:now()});await persistState(next);}
    catch(error){status(String(error?.message??error));}
    finally{actionInProgress=false;setRunnerBusy(false);}
  },true));
  panel.append(button("Finish this movement",async()=>{
    if(actionInProgress)return;
    if(!reason.value.trim()){status("Enter a reason before finishing a movement early.");reason.focus();return;}
    actionInProgress=true;setRunnerBusy(true);
    try{const next=finishCurrentMovement(current.state,current.plan,reason.value,{recordedAt:now()});await persistState(next);}
    catch(error){status(String(error?.message??error));}
    finally{actionInProgress=false;setRunnerBusy(false);}
  },true));
  panel.append(button("End session and save remaining work as incomplete",()=>void endSession(),true));
  runner.append(panel);
}
async function endSession(){
  if(!current||current.state.status!=="active"||actionInProgress)return;
  actionInProgress=true;setRunnerBusy(true);
  try{
    const next=finishSessionRun(current.state,current.plan,now());
    await persistState(next);
  }catch(error){status(String(error?.message??error));}
  finally{actionInProgress=false;setRunnerBusy(false);}
}
void loadLibrary();
