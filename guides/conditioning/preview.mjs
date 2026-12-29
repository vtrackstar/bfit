import { phases, seconds } from './engine.mjs';
import { metricOptions, outputRecord, manualLand } from './recording.mjs';
import { slotStatus, scheduledVisit } from './calendar.mjs';
import { validProfile, appNew, appCurrent, appStart, appInterrupt, appTimer, appSave, appRecovery, appSafetyHold, appOutside, appCalendarEdit, appNextCycle, appAcknowledge, appReport, appBackup, appRestore } from './app-state.mjs';
const $=id=>document.getElementById(id),form=$("setup"),panel=$("workout-panel");
const STORE="bfit.conditioning.public.v1",DAY=86400000;
const today=()=>{const d=new Date();return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY);};
const date=n=>new Intl.DateTimeFormat(undefined,{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(n*DAY));
const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const modeNames={walk:"Walking",march:"Marching",bike:"Stationary bike",row:"Rowing machine",elliptical:"Elliptical",stairs:"Stair machine",run:"Running",swim:"Swimming",circuit:"Movement circuit"};
const actionText={"complete-setup":"Complete your activity and equipment setup.","reassess-dose":"I couldn’t select a suitable workout. Review your activity and available time before trying again.","reassess-slot":"Review your activity and training goal before starting.","already-trained-today":"You have already logged a guide workout today.","medical-review":"Stop. Seek appropriate medical assessment before returning to exercise. The guide cannot determine whether it is safe for you to return.","emergency":"Stop and seek emergency help immediately if you have emergency symptoms.","pause-mode":"Pause this activity and seek appropriate advice about the pain before returning.","reassess-after-illness":"Follow appropriate advice before returning after illness.","easy-or-rest":"A demanding workout does not fit your readiness or current training. Rest or choose suitable easy activity.","outside-work-or-rest":"You've recorded demanding activity today. Rest or mark a suitable outside activity as covering this slot.","recover-or-rest":"Allow more recovery before training.","check-recovery":"Record your recovery from the previous workout first.","reassess-goal":"Your previous workouts were for a different goal. Review your plan and choose to start with an easier workout.","walk-or-run-guide":"Choose walking or use Run Strong if you are learning to run.","learn-movements":"Learn the movements before starting this circuit.","lessons-or-land":"Choose supervised swimming lessons or a familiar land activity.","choose-pool":"Enter a pool length and unit.","easy-or-reschedule":"There isn’t enough time for this workout, including warm-up and recovery. Choose another day or activity.","reschedule":"Choose another day or time.","steady-first":"Build up your comfortable, steady exercise first.","optional-rest":"Rest today; optional activity is not required.","not-due":"No workout is scheduled for today."};
const msg=(id,s)=>{$(id).textContent=s;};
let app=null,settings=null,storedRaw=null,storageBlocked=false,setupStep=0,decision=null,ledger=null,unsavedConcern=false;
const ledgerSource="build-conditioning";
try{ledger=globalThis.BFitSafetyLedger.createStore(localStorage);}catch{}
const safetyStatus=()=>unsavedConcern?{ok:false,blocked:true}:ledger?ledger.inspect(ledgerSource):{ok:false,blocked:true};
const foreignHold=q=>!q.ok||q.active.some(h=>h.source!==ledgerSource);
function reportConcern(scope){const q=safetyStatus();if(q.ok&&q.active.some(h=>h.source===ledgerSource&&h.scope===scope))return true;const r=ledger?.report(ledgerSource,scope);if(!r?.ok){unsavedConcern=true;msg("workout-message","Stop exercising. Your concern could not be saved. Follow healthcare advice; reload only when storage is available.");return false;}return true;}
function stopShared(){if(!safetyStatus().blocked||!app?.active||app.active.safetyInterrupted)return;try{commit(appInterrupt(app,today()));}catch(e){storageBlocked=true;msg("storage-message","Training is stopped. The interrupted record could not be saved; keep your existing backup.");}}
function canTrain(){return !storageBlocked&&!safetyStatus().blocked&&!app?.history.logs.some(l=>l.warning||l.pain);}
function assertTraining(){if(!canTrain()){stopShared();throw Error("Training paused for safety. Follow healthcare advice before returning.");}}
function sharedPanel(){const q=safetyStatus();return '<section class="panel safety"><h3>Training paused for safety</h3><p>Stop training and follow healthcare advice. Seek emergency help immediately for emergency symptoms.</p><p>'+(!q.ok?'Safety records cannot be checked or saved on this device.':foreignHold(q)?'A safety concern from another BFit guide remains active. You can confirm an appropriate return for a concern recorded here, but the other restriction remains until resolved in its originating guide.':'Your concern remains recorded. On a later day, after appropriate professional advice, confirm your current status below. This does not reopen automated Conditioning workouts after a recorded symptom event.')+'</p>'+(!q.ok||!q.active.some(h=>h.source===ledgerSource)?'':'<form id="shared-return"><label class="check"><input name="advice" type="checkbox" required> I consulted a qualified healthcare professional and returning to suitable activity is consistent with their advice.</label><label class="check"><input name="safe" type="checkbox" required> I have no concerning symptoms now.</label><button type="submit">Record my return after getting advice</button></form>')+'</section>';}

function publicDose(d){return d&&d.mode!=="swim"&&d.effort[1]<=7&&(!d.original||publicDose(d.original));}
function publicState(a){return a.history.logs.every(l=>publicDose(l.dose))&&(!a.active||publicDose(a.active.ticket.dose)&&a.active.profile.hardOptIn!==true&&a.active.profile.mode!=="swim");}
function pack(a,setting){if(!validSettings(setting)||!publicState(a))throw Error("This training option is unavailable in the public guide.");return JSON.stringify({version:1,kind:"bfit-conditioning-public",app:JSON.parse(appBackup(a,today())),settings:setting});}
function validSettings(s){return s&&Object.keys(s).every(k=>["budget","profile"].includes(k))&&Number.isInteger(s.budget)&&s.budget>=300&&s.budget<=5400&&validProfile(s.profile)&&s.profile.mode!=="swim"&&s.profile.hardOptIn!==true&&s.profile.specialization!=="repeat-hard";}
function decode(raw){if(raw.length>8000000)throw Error("Backup is too large");const o=JSON.parse(raw);if(o.version!==1||o.kind!=="bfit-conditioning-public"||!Object.keys(o).every(k=>["version","kind","app","settings"].includes(k))||!validSettings(o.settings))throw Error("Unsupported conditioning backup");const a=appRestore(JSON.stringify(o.app),today());if(!publicState(a))throw Error("Backup contains unavailable training options.");return {app:a,settings:o.settings};}

function recordNotice(message,original){
 let panel=document.getElementById('record-notice');
 if(!panel){
  panel=document.createElement('section');panel.id='record-notice';panel.setAttribute('role','alert');panel.tabIndex=-1;
  const heading=document.createElement('h2');heading.textContent='Check your saved record';
  panel.append(heading,document.createElement('p'));document.getElementById('main').prepend(panel);
 }
 panel.querySelector('p').textContent=message;
 if(typeof original==='string'&&!panel.querySelector('button')){
  const button=document.createElement('button');button.type='button';button.textContent='Download original record';
  button.onclick=()=>{const link=document.createElement('a'),url=URL.createObjectURL(new Blob([original],{type:'text/plain;charset=utf-8'}));link.href=url;link.download='conditioning-original.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
  panel.append(button);
 }
}
function commit(next,newSettings=settings){
 if(storageBlocked)throw Error("Storage conflict or unavailable storage. Keep your existing file and reload before continuing.");
 const raw=pack(next,newSettings);
 try{if(localStorage.getItem(STORE)!==storedRaw){storageBlocked=true;throw Error("Another tab changed your records. Reload before continuing.");}localStorage.setItem(STORE,raw);if(localStorage.getItem(STORE)!==raw)throw Error('Save not confirmed. Review your record before continuing.');storedRaw=raw;}
 catch(e){storageBlocked=true;queueMicrotask(render);msg("storage-message","Your changes could not be saved. The records in this tab have not been updated. Download an existing backup if you have one.");throw e;}
 app=next;settings=newSettings;
}
function guard(fn,where="workout-message"){try{fn();}catch(e){if(storageBlocked)render();msg(where,e.message||"Unable to complete this action.");}}
function optionDays(){const d=today();const opts=Array.from({length:7},(_,i)=>'<option value="'+i+'">'+esc(date(d+i))+'</option>').join("");$("days").innerHTML='<label>First day<select name="day1">'+opts+'</select></label><label>Second day<select name="day2"><option value="">None</option>'+opts+'</select></label><label>Optional easy day<select name="optional"><option value="">None</option>'+opts+'</select></label>';form.elements.day2.value="3";}
function profileFromForm(){const f=new FormData(form),v=k=>f.get(k),checked=k=>f.has(k);const p={goal:v("goal"),mode:v("mode"),setup:v("setup").trim(),comfortableMinutes:Number(v("comfortableMinutes")),existingHard:v("existingHard")==="false"?false:true,restricted:v("restricted")!=="false",vigorousSuitable:v("vigorousSuitable")==="true",recentRun:checked("recentRun"),movementsFamiliar:checked("movementsFamiliar"),waterCompetent:checked("waterCompetent"),tempoOptIn:v("goal")==="A"&&checked("tempoOptIn"),hardOptIn:false,specialization:v("goal")==="B"&&v("specialization")==="repeat"?"repeat":"power",rebaseline:!!app&&settings?.profile.goal!==v("goal")&&checked("rebaseline"),poolLength:Number(v("poolLength")),poolUnit:v("poolUnit"),recovery:"unknown"};return {profile:p,budget:Number(v("minutes"))*60};}
function getDays(){const a=[Number(form.elements.day1.value)];if(form.elements.day2.value!=="")a.push(Number(form.elements.day2.value));return [a,form.elements.optional.value===""?null:Number(form.elements.optional.value)];}
function fillForm(){if(!settings)return;for(const [k,v] of Object.entries(settings.profile)){const el=form.elements[k];if(!el)continue;if(el.type==="checkbox")el.checked=v===true;else el.value=String(v);}form.elements.minutes.value=settings.budget/60;updateSetupFields();}
function updateSetupFields(){
 const mode=form.elements.mode.value,goal=form.elements.goal.value,minutes=Number(form.elements.comfortableMinutes.value);
 $("swim-fields").hidden=mode!=="swim";$("run-fields").hidden=mode!=="run";$("circuit-fields").hidden=mode!=="circuit";
 const land=!["swim","circuit"].includes(mode);
 const prior=app?.history.logs.some(l=>l.dose.mode===mode&&l.dose.kind==="steady"&&l.dose.minutes>=15&&l.status==="full"&&!l.warning&&!l.pain);
 const changed=!!settings&&settings.profile.goal!==goal;
 $("advanced-fields").hidden=!land||!(minutes>=15||prior||changed);
 $("tempo-fields").hidden=goal!=="A";$("work-capacity-fields").hidden=goal!=="B";$("rebaseline-fields").hidden=!changed;
 if($("advanced-fields").hidden){form.elements.tempoOptIn.checked=false;form.elements.hardOptIn.checked=false;form.elements.specialization.value="power";form.elements.rebaseline.checked=false;}
 if(!changed)form.elements.rebaseline.checked=false;
}
function setupReview(){
 const st=profileFromForm(),p=st.profile;
 const label=p.goal==="A"?"Build Stamina — keep going longer":"Improve Work Capacity — recover between efforts";
 let html='<p><strong>'+esc(label)+'</strong></p><p>'+esc(modeNames[p.mode])+' · '+esc(p.setup)+' · '+st.budget/60+' minutes available</p>';
 if(!app){
 const trial=appNew(today(),[0,3],null),sl=appCurrent(trial).calendar.slots[0];
 const result=scheduledVisit(appCurrent(trial).calendar,trial.history,appCurrent(trial).replacements,{...p,recovery:"normal"},sl.id,today(),st.budget);
 html+=result.dose?'<h4>Possible first workout</h4>'+doseCard(result.dose)+'<p class="small">Assumes you feel normally recovered and have no new symptoms today. The actual recommendation is checked again before you start.</p>':'<p class="warning">'+esc(actionText[result.action]??"No suitable starting workout yet. Review your answers.")+'</p>';
 }else html+='<p>Your existing history will be used to select your next workout. Your records are not reset.</p>';
 $("setup-review").innerHTML=html;
}
function scheduleSummary(){const [days,opt]=getDays();$("schedule-summary").textContent=app&&today()<appCurrent(app).calendar.start+28?"Your scheduled dates stay the same. To change a date, use Move day in your calendar.":days.map(d=>date(today()+d)).join(", ")+(opt!==null?" · optional "+date(today()+opt):"");}
function showStep(n,focus=false){
 setupStep=Math.max(0,Math.min(4,n));updateSetupFields();
 for(const section of form.querySelectorAll("[data-step]"))section.hidden=Number(section.dataset.step)!==setupStep;
 $("setup-count").textContent="Step "+(setupStep+1)+" of 5";$("setup-progress").value=setupStep+1;
 $("setup-back").hidden=setupStep===0;$("setup-next").hidden=setupStep===4;$("setup-save").hidden=setupStep!==4;
 if(setupStep===3)setupReview();if(setupStep===4)scheduleSummary();
 if(focus){const heading=form.querySelector('[data-step="'+setupStep+'"] h3');heading.focus({preventScroll:true});heading.scrollIntoView({block:"start",behavior:"instant"});}
}
function validateStep(n){
 const section=form.querySelector('[data-step="'+n+'"]');
 for(const el of section.querySelectorAll("input,select")){
  if(el.closest("[hidden]")&&el.closest("[hidden]")!==section)continue;
  if(!el.checkValidity()){showStep(n);el.reportValidity();return false;}
 }
 if(n===1&&!form.elements.setup.value.trim()){showStep(n);msg("plan-message","Enter a short description of your activity setup.");form.elements.setup.focus();return false;}
 if(n===4&&(!app||today()>=appCurrent(app).calendar.start+28)){const [days,opt]=getDays();if(new Set(days).size!==days.length||days.includes(opt)){showStep(n);msg("plan-message","Choose different days for each workout.");return false;}}
 return true;
}
function validateSetup(){for(let n=0;n<5;n++){showStep(n);if(!validateStep(n))return false;}showStep(4);return true;}
function due(){return app&&slotStatus(appCurrent(app).calendar,app.history,appCurrent(app).replacements,today()).find(x=>x.status==="due");}
const statusText={full:"Completed",shortened:"Shortened",skipped:"Skipped",external:"Outside activity",missed:"Missed",due:"Today",upcoming:"Upcoming"};
function drawCalendar(){if(!app){$("calendar").innerHTML="";return;}const c=appCurrent(app),rows=slotStatus(c.calendar,app.history,c.replacements,today());$("calendar").innerHTML='<div class="panel"><h3>Four-week schedule</h3>'+rows.map(r=>'<div class="calendar-row"><span>'+esc(date(r.day))+' · '+(r.kind==="optional"?"Optional easy":"Primary")+'</span><strong>'+statusText[r.status]+'</strong>'+(!app.active&&r.status==="due"?'<button data-skip="'+esc(r.id)+'">Skip</button>':"")+(!app.active&&["due","upcoming"].includes(r.status)?'<button data-move="'+esc(r.id)+'">Move day</button>':"")+'</div>').join("")+(today()>=c.calendar.start+28&&!app.active?'<p>Choose days above for your next four weeks.</p><button id="next-cycle">Start next four-week block</button>':"")+'</div>';}
function doseDesc(d){if(d.kind==="swim")return d.lengths+" familiar pool lengths · "+d.pool+" "+d.unit+" per length · rest at the wall until comfortable";if(d.kind==="steady")return d.minutes+" min of steady activity (plus warm-up and cooldown)";if(d.kind==="bouts")return d.minutes+" min of movement, split into short periods with rests";if(d.kind==="circuit")return d.rounds+" rounds · four stations · "+d.w+" sec movement / "+d.r+" sec rest";return d.n+" efforts: "+d.w+" sec of movement, then "+d.r+" sec of easy recovery after each";}
function doseCard(d){
 const totals={warm:0,work:0,recovery:0,cool:0};
 for(const p of phases(d)??[])totals[p.type]+=p.seconds;
 const fmt=n=>Math.floor(n/60)+" min"+(n%60?" "+n%60+" sec":"");
 return '<p><strong>'+esc(totalText(d))+'</strong> · Effort '+d.effort.join("–")+'/10</p><p>'+esc(doseDesc(d))+'</p><p class="small">'+Object.entries(totals).filter(([,n])=>n>0).map(([k,n])=>esc(({warm:"Warm-up",work:"Main movement",recovery:"Easy recovery",cool:"Cooldown"})[k])+": "+fmt(n)).join(" · ")+'</p><p>'+esc(d.effort[1]<=3?"Comfortable conversation; slow down if speaking is difficult.":d.effort[1]<=5?"Steady effort; full sentences should still be possible.":"Controlled challenging effort; keep movement smooth.")+'</p>'+movementHelp(d);
}
function totalText(d){const s=seconds(d);return s===null?"Time varies with rest at the pool wall":Math.floor(s/60)+" min"+(s%60?" "+s%60+" sec":"")+" planned total";}
const movementCues={walk:"Start on a familiar, even route. Walk slowly first, then settle into comfortable steps.",march:"Clear your floor space. March at an easy pace, lifting each foot a comfortable height.",bike:"Adjust the seat and controls before starting. Pedal lightly. Change either the resistance or how fast you pedal, one at a time.",row:"Secure your feet. Push with your legs, then open your hips slightly and pull toward your lower ribs. Straighten your arms first, lean forward slightly from the hips, then bend your knees.",elliptical:"Use the handles for balance while mounting. Start with low resistance and smooth, comfortable steps.",stairs:"Use the handrails for safe support. Set a low speed before increasing the pace; stop the machine safely before stepping off.",run:"Begin with a comfortable walk or easy jog on familiar ground. Do not increase pace just to meet a watch number.",swim:"Use a familiar stroke and pool length, with a buddy and lifeguard. Rest at the wall until comfortable; record afterward.",circuit:"Set up a sturdy chair against a wall, a stable raised push-up surface and a low secure step with support. Use marching instead of the step if needed."};
const movementReferences={"walk":[["BFIT-00050","Easy walk"]],"march":[["BFIT-00144","Marching in place"]],"bike":[["BFIT-00142","Stationary bike"]],"row":[["BFIT-00143","Rowing machine"]],"run":[["BFIT-00166","Run–walk intervals"],["BFIT-00176","Easy run"]],"circuit":[["BFIT-00150","Sit-to-stand"],["BFIT-00174","Standing march"],["BFIT-00002","Incline push-up"],["BFIT-00145","Low alternating step-up"]],"elliptical":[["BFIT-00263","Elliptical machine"]],"stairs":[["BFIT-00264","Stair-climbing machine"]],"swim":[["BFIT-00265","Easy recreational swimming"]]};
function movementHelp(d){return '<p><strong>Before you begin:</strong> '+esc(movementCues[d.mode])+'</p>'+((movementReferences[d.mode]||[]).length?'<p class="small">Written movement references: '+movementReferences[d.mode].map(([id,name])=>'<a href="../../exercise-library/#'+id+'" target="_blank" rel="noopener noreferrer">'+esc(name)+'</a>').join(' · ')+'. Follow the setup, time and effort shown in your workout.</p>':'')+'<p class="small"><a href="#movement-help">See setup and movement instructions</a></p>';}
function feedbackForm(manual,d){let actual="";
 if(manual){if(d.kind==="swim")actual='<label>Lengths actually completed<input name="lengths" type="number" min="0" max="'+d.lengths+'" required></label><label>Swimming time in seconds (blank if unknown)<input name="swimSeconds" type="number" min="1" max="7200"></label><label>Wall rest in seconds (blank if unknown)<input name="restSeconds" type="number" min="0" max="7200"></label>';
 else actual='<label>What did you complete?<select name="completion"><option value="partial">Part of the workout / enter details</option><option value="full">Every phase exactly as planned</option><option value="none">No exercise</option></select></label><div id="manual-detail"><p class="small">Record actual seconds for every part you started, including a partial phase. Leave only unstarted parts blank. If you cooled down early, enter that time separately below.</p>'+phases(d).map((p,i)=>'<label>'+esc(({warm:"Warm-up",work:"Movement",recovery:"Easy recovery",cool:"Cooldown"})[p.type])+' '+(i+1)+' · planned '+p.seconds+' sec<input name="phase'+i+'" type="number" min="0" max="'+(p.type==="recovery"?p.seconds*2:p.seconds)+'" placeholder="Actual seconds"></label>').join("")+'<label>Early cooldown seconds (optional; only if not entered above)<input name="earlyCooldown" type="number" min="0" max="'+d.cool+'" placeholder="Leave blank if none"></label></div>';}
 const options=metricOptions(d.mode),measurement=options.length?'<details class="depth"><summary>Optional: record a measurement</summary><p class="small">Use the same equipment and measurement each time. Record the main work only (exclude warm-up, recovery and cooldown). Leave both fields blank if unsure.</p><label>Measurement<select name="unit"><option value="">None</option>'+options.map(o=>'<option value="'+esc(o.unit)+'">'+esc(o.label)+'</option>').join("")+'</select></label><label>Value<input name="output" type="number" min="0" max="1000000" step="any"></label></details>':"";
 return '<form id="feedback"><h3>Save what you actually did</h3>'+actual+measurement+'<label>How hard did the workout feel? (0–10; leave blank if you did not exercise)<input name="effort" type="number" min="0" max="10"></label><label>Could you keep your movements smooth and under control?<select name="quality" required><option value="">Choose</option><option value="true">Yes</option><option value="false">No / unsure</option></select></label><p>Reporting pain or concerning symptoms stops affected training and may pause other BFit guides that share this safety check in your browser. Your actual workout record remains available. Seek emergency help immediately for emergency symptoms.</p><label>Why did you stop?<select name="reason"><option value="other">Finished or other</option><option value="time">Time</option><option value="fatigue">Fatigue</option><option value="pain">Pain</option><option value="symptoms">Concerning symptoms</option></select></label><label class="check"><input type="checkbox" name="warning"> I experienced concerning symptoms</label><label class="check"><input type="checkbox" name="pain"> I experienced pain during movement</label><label class="check"><input type="checkbox" name="confirmed" required> I confirm this record reflects what I actually did</label><button type="submit" class="primary">Save workout</button></form>';
}
function decisionCopy(r){const k=r.recommendation??r.action;const messages={base:"Start with an amount of exercise that feels manageable and fits your available time.",steady:"Keep doing steady activity so you have similar workouts to compare.",interval:"Your recorded steady training supports controlled intervals.",repeat:"Repeat a similar session before making it harder. How you feel the next day matters too.",progress:"Your recent similar workouts and recovery meet this guide’s rule for a small increase. Change one part of the workout at a time.", "level-up":"Your recent records support the next steady training stage.","hold-cap":"Stay at this level; the plan does not keep increasing difficulty indefinitely.","return-easier":"After a longer break, use an easier session to reassess how you respond.","repeat-return":"After a break, repeat a manageable workout rather than catching up.","reduce":"Your recent recovery, effort or movement suggests doing a little less.","repeat-planned":"Return to the planned workout before making it harder. A shortened session doesn’t count toward an increase.","restore-planned":"Your recent similar, shorter workouts support returning to the previous amount of work.","rebaseline":"A changed goal needs an easier starting point.","reassess-hard":"Return to controlled effort rather than automatically resuming harder work.","optional-easy":"This is optional easy movement, not a progression requirement.","shortened":"Available time is limited; the session is shortened without cutting required recovery."};return (r.action==="shortened"&&k!=="shortened"?"Your available time also affects how much you can do. ":"")+(messages[k]??"This workout is selected from your activity, recent records, current recovery and available time. The two-session progression rule is a coaching choice, not a biological threshold.");}
const focusedEnabled=document.documentElement.dataset.bfitFocusGuide==="v1"&&Boolean($("focus-back"));
let focusRequested=false;
const storageStatus=$("storage-message"),storageStatusMarker=document.createComment("original storage status position");
if(focusedEnabled)storageStatus.before(storageStatusMarker);
function paintConditioningFocus(){if(!focusedEnabled)return;const main=$("main");if(!focusRequested||!app?.active){delete main.dataset.focusView;focusRequested=false;if(storageStatusMarker.parentNode&&storageStatus.previousSibling!==storageStatusMarker)storageStatusMarker.after(storageStatus);return;}if(storageStatus.parentNode!==$("focus-storage"))$("focus-storage").append(storageStatus);main.dataset.focusView=app.active.method==="manual"||app.active.timer?.state==="finished"||app.active.safetyInterrupted||safetyStatus().blocked?"review":"exercise";$("focus-context").textContent=app.active.method==="manual"?"Manual record":main.dataset.focusView==="review"?"Review workout":"Conditioning · "+modeNames[app.active.ticket.dose.mode];}
function leaveConditioningFocus(move=false){if(!focusedEnabled)return true;if(app?.active?.timer?.state==="running"){command("pause");if(app.active?.timer?.state==="running")return false;}focusRequested=false;paintConditioningFocus();if(move){$("hero-next").focus({preventScroll:true});$("hero-next").scrollIntoView({block:"center"});}return true;}
if(focusedEnabled){$("focus-back").onclick=()=>guard(()=>leaveConditioningFocus(true));window.addEventListener("popstate",()=>{if(location.hash!=="#workout")guard(()=>leaveConditioningFocus());});}
// Keep controls attached to the same workout across phase changes and re-renders.
function workout(){
 const prior=panel.dataset.session,session=app?.active?.ticket.id;
 const same=session&&session===prior,focused=panel.contains(document.activeElement)?document.activeElement:null;
 const reason=$("end-reason")?.value,cool=$("end-cool")?.checked;
 const instructions=panel.querySelector(".bfit-focus-detail")?.open;
 const timerControl=focused?.closest("[data-timer],[data-stop-warning]");
 drawWorkout();
 panel.dataset.session=session||"";
 const t=app?.active?.timer;
 if(!t)return;
 if(same&&$("end-reason")){
  if(reason)$("end-reason").value=reason;
  $("end-cool").checked=!!cool;
  const details=panel.querySelector(".bfit-focus-detail");
  if(details&&instructions)details.open=true;
 }
 const feedback=$("feedback");
 if(feedback){
  const summary=document.createElement("p");
  summary.id="timer-summary";
  const totals={warm:0,work:0,recovery:0,cool:0};
  for(const part of t.actual)totals[part.type]+=part.seconds;
  const labels={warm:"Warm-up",work:"Movement",recovery:"Recovery",cool:"Cooldown"};
  const parts=Object.entries(totals).filter(([,seconds])=>seconds>0).map(([key,seconds])=>labels[key]+" "+clockText(seconds));
  summary.textContent=parts.length?"Recorded time (minutes and seconds) · "+parts.join(" · "):"No full seconds were recorded. Saving marks this visit as skipped.";
  if(t.interrupted)summary.textContent+=" The timer was interrupted. Only confirmed time is included.";
  feedback.querySelector("h3").after(summary);
  if(!parts.length){
   for(const input of feedback.querySelectorAll('[name="effort"],[name="quality"],[name="unit"],[name="output"]')){
    input.disabled=true;input.closest("details")?.setAttribute("hidden","");input.closest("label").hidden=true;
   }
  }
 }
 if(feedback&&t.reason){
  const choice=feedback.elements.reason;
  choice.value=t.reason;choice.disabled=true;
  const help=document.createElement("p");help.className="small";
  help.textContent="The timer recorded this reason. Use the boxes below to report any additional symptoms.";
  choice.closest("label").after(help);
  for(const k of ["warning","pain"])if(t[k]){feedback.elements[k].checked=true;feedback.elements[k].disabled=true;}
 }
 if(!same||!focused)return;
 let target;
 if(feedback&&timerControl){target=feedback.querySelector("h3");target.tabIndex=-1;}
 else if(focused.id)target=$(focused.id);
 else if(timerControl)target=timerControl.hasAttribute("data-stop-warning")?panel.querySelector("[data-stop-warning]"):panel.querySelector('[data-timer="'+timerControl.dataset.timer+'"]')||panel.querySelector(".actions [data-timer]");
 else if(focused.matches("summary"))target=panel.querySelector(".bfit-focus-detail summary");
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:"nearest"});}
}
function drawWorkout(){const q=safetyStatus();if(q.blocked&&!app?.active){panel.innerHTML=sharedPanel();return;}if(!app){panel.innerHTML='<p>Build your plan first.</p><a class="primary" href="#plan">Build my plan</a>';return;}
 if(app.active){const x=app.active,d=x.ticket.dose,t=x.timer;if(x.safetyInterrupted||q.blocked){panel.innerHTML=(q.blocked?sharedPanel():'<p class="safety">Workout interrupted. Record only what you actually completed; do not resume this workout.</p>')+feedbackForm(x.method==="manual",d);return;}const timed=focusedEnabled&&x.method!=="manual"&&t.state!=="finished";const context='<p class="small">'+esc(date(x.ticket.day))+'</p>'+(decision?'<div class="panel"><h4>Why this workout?</h4><p>'+esc(decisionCopy(decision))+'</p></div>':'<p class="small">Saved workout. Its dose stays fixed while you record it.</p>');let content='<div class="panel"><h3>'+esc(modeNames[d.mode])+'</h3>'+(timed?'<p class="bfit-focus-dose">'+esc(totalText(d))+' · Effort '+d.effort.join("–")+'/10</p><p class="bfit-focus-dose">'+esc(movementCues[d.mode])+'</p>':doseCard(d)+context);
 if(x.method==="manual"||t.state==="finished")content+=feedbackForm(x.method==="manual",d);
 else {const p=phases(d)[t.index],remaining=Math.ceil((t.targetMs-t.elapsedMs)/1000),old=x.ticket.day!==today();const labels={warm:"Warm up gradually",work:d.kind==="circuit"?["Chair squat","Standing march","Stable incline push-up","Supported low step-up or march"][Math.floor((t.index-1)/2)%4]:(d.effort[1]<=3?"Keep the movement easy; conversation should feel comfortable.":d.effort[1]<=5?"Settle into a steady pace; full sentences should still be possible.":d.effort[1]<=7?"Work at a controlled, challenging effort; keep the movement smooth.":"Work hard but repeatably; stop if the effort becomes uncontrolled."),recovery:"Ease off and let your breathing settle",cool:"Ease down gradually"};content+='<p class="status">'+esc(labels[p.type])+'</p><p class="small">Phase '+(t.index+1)+' of '+phases(d).length+' · '+esc(t.state)+(old?' · Earlier workout; finish and save it.':'')+'</p><div id="clock" class="clock" aria-label="Time remaining">'+clockText(remaining)+'</div><div class="actions">'+(!old?(['ready','paused','interrupted'].includes(t.state)?'<button data-timer="start" class="primary">'+(t.state==="ready"?"Start phase":"Resume")+'</button>':t.state==="running"?'<button data-timer="pause">Pause</button>':t.state==="awaiting"?'<button data-timer="advance" class="primary">Confirm phase & continue</button>':""):"")+(!old&&p.type==="recovery"&&!t.extended&&["running","paused","awaiting"].includes(t.state)?'<button data-timer="extend">Add comfortable recovery</button>':"")+'</div><button data-stop-warning class="warning">Stop for concerning symptoms</button><fieldset><legend>Need to stop?</legend><p>Choosing pain or concerning symptoms stops affected training. Follow healthcare advice before returning; seek emergency help immediately for emergency symptoms.</p><label>Reason<select id="end-reason"><option value="time">Time</option><option value="fatigue">Fatigue</option><option value="other">Other</option><option value="pain">Pain</option><option value="symptoms">Concerning symptoms</option></select></label><label class="check"><input type="checkbox" id="end-cool"> Ease down with cooldown if safe</label><button data-timer="end">Finish early</button></fieldset><p class="small">Stop for warning symptoms. Do not wait for the timer. The timer waits for you to confirm each completed phase. Screen lock or backgrounding interrupts timing; use manual recording if you cannot safely operate the phone.</p>';}
 if(timed)content+='<details class="bfit-focus-detail"><summary>Workout plan and instructions</summary>'+doseCard(d)+context+'</details>';
 panel.innerHTML=content+"</div>";return;}
 if(app.history.logs.some(l=>l.warning||l.pain)){panel.innerHTML='<p class="safety">Automated training remains paused. Follow your healthcare professional’s individualized activity instructions. <a href="#safety-review">Review your safety record</a>.</p>';return;}const sl=due();if(!sl){const future=slotStatus(appCurrent(app).calendar,app.history,appCurrent(app).replacements,today()).find(x=>x.status==="upcoming");panel.innerHTML='<p>No workout is scheduled for today.'+(future?' Your next workout is '+esc(date(future.day))+'.':'')+' See <a href="#calendar">your schedule</a> or <a href="#progress">review your progress</a>.</p>';return;}
 panel.innerHTML='<div class="panel"><h3>'+esc(date(sl.day))+' · '+(sl.kind==="optional"?"Optional easy":"Primary workout")+'</h3><form id="start-workout"><label>How recovered do you feel now?<select name="recovery" required><option value="">Choose</option><option value="normal">Normal for me</option><option value="extra">More tired than usual</option><option value="limiting">Fatigue limits usual activities</option><option value="unknown">Not sure</option></select></label><p>Reporting pain, uncertainty or concerning symptoms can pause training here and in other BFit guides that share this safety check. Follow healthcare advice before returning. Seek emergency help immediately for emergency symptoms.</p><label class="check"><input type="checkbox" name="currentSevere"> I have emergency symptoms now</label><label class="check"><input type="checkbox" name="warning"> Concerning symptoms during or after activity</label><label class="check"><input type="checkbox" name="pain"> Pain or uncertainty about pain in this activity</label><label class="check"><input type="checkbox" name="postIllness"> Returning after recent illness and not yet assessed</label><label>Recording method<select name="method"><option value="timer">Timer with confirmed phases</option><option value="manual">Manual record</option></select></label><button type="submit" class="primary">Check today’s workout</button></form></div>';
}
function clockText(s){return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
function progress(){if(!app){$("progress-panel").innerHTML="<p>Records appear after you save a workout.</p>";return;}
 const chosen=Number($("report-cycle")?.value??appCurrent(app).calendar.start);const r=appReport(app,app.cycles.some(c=>c.calendar.start===chosen)?chosen:appCurrent(app).calendar.start,today());const p=r.primary;
 let html='<label>Review training block<select id="report-cycle">'+app.cycles.map(c=>'<option value="'+c.calendar.start+'"'+(c.calendar.start===r.start?" selected":"")+'>'+esc(date(c.calendar.start))+'</option>').join("")+'</select></label><div class="panel"><h3>'+esc(date(r.start))+' – '+esc(date(r.end))+'</h3><p><strong>'+p.full+' of '+r.plannedPrimary+'</strong> primary workouts completed in full · '+p.shortened+' shortened · '+p.external+' covered by outside activity · '+p.missed+' missed</p><p>Optional completed: '+r.optional.full+' · Outside activity entries: '+r.outsideLogged+' · Recovery not yet reported: '+r.unknownRecovery+'</p>';
 for(const [mode,m] of Object.entries(r.byMode)){html+='<p><strong>'+esc(modeNames[mode])+'</strong>: '+(m.workSeconds/60).toFixed(1)+' min known work · '+(m.recoverySeconds/60).toFixed(1)+' min known recovery · '+(m.knownTotalSeconds/60).toFixed(1)+' min known total'+(m.unknownWorkVisits?' · '+m.unknownWorkVisits+' visits with unknown work time':'')+(m.unknownTotalVisits?' · '+m.unknownTotalVisits+' visits with unknown total time':'')+'</p>';for(const [pool,len] of Object.entries(m.lengthsByPool))html+='<p>'+len+' lengths in '+esc(pool)+' pool</p>';}
 if(r.reviewDue)html+='<p>Your four-week review is ready. Attendance shows consistency, not proof of improved fitness. Compare similar workouts and next-day recovery before increasing difficulty.</p>'+(r.reviewedDay===null&&!app.active?'<button id="ack-review">Mark review read</button>':'');
 if(r.comparisons.length)html+='<h3>Comparable workout records</h3>'+r.comparisons.map(c=>'<p>'+esc(modeNames[c.mode])+' · '+esc(c.setup)+': '+esc(c.first)+' to '+esc(c.last)+' '+esc(c.unit)+' · '+esc(c.interpretation)+'</p>').join("");
 html+='</div><h3 id="recovery-reports" tabindex="-1">Recovery reports</h3><p>Tell me how you felt the day after the workout, not just how you feel now. Normal means usual daily tasks felt normal; extra fatigue means you felt more tired than usual; limiting means fatigue made everyday tasks harder. Missing recovery information can prevent progression.</p>';
 const logs=app.history.logs.filter(l=>l.source!=="prior"&&l.status!=="skipped").slice().sort((a,b)=>Number(b.recovery==="unknown"&&b.day<today())-Number(a.recovery==="unknown"&&a.day<today())||b.day-a.day);
 const holds=app.history.logs.filter(l=>l.warning||l.pain);if(holds.length)html+='<div class="panel safety" id="safety-review" tabindex="-1"><h3>Returning after a safety pause</h3><p>Stop and seek appropriate assessment before resuming the affected activity. For emergency symptoms, call emergency services immediately. Your safety report remains in your history.</p><p>If a qualified healthcare professional has assessed you and given you an individualized return plan, follow their activity, intensity, duration and stop instructions instead of this guide’s automated workouts. Ask what to do if symptoms recur and when to reassess.</p><p>You can record activity you have already completed under their guidance using the outside activity record below. It does not remove the pause, unlock an automated workout or count as readiness evidence. Do not enter medical documents or diagnoses here.</p><p><a href="https://professional.heart.org/en/science-news/exercise-related-acute-cardiovascular-events-and-potential-deleterious-adaptations/top-things-to-know">AHA guidance on warning symptoms during exercise</a></p><ul>'+holds.map(l=>'<li>'+esc(date(l.day))+' · '+(l.warning?'Concerning symptoms — automated training paused':'Pain — affected activity paused')+'</li>').join("")+'</ul></div>';
 html+=logs.length?logs.map(l=>'<div class="panel"><strong>'+esc(date(l.day))+' · '+esc(modeNames[l.dose.mode])+'</strong><p>'+esc(statusText[l.status])+' · Recovery: '+esc(l.recovery)+(l.output!==undefined?' · Reported main-work measurement: '+esc(l.output)+' '+esc(l.unit):"")+'</p>'+(!app.active&&l.day<today()?'<form class="recover" data-id="'+esc(l.id)+'"><label>How did you feel the following day?<select name="recovery" required><option value="">Choose</option><option value="normal">Normal</option><option value="extra">More tired than usual</option><option value="limiting">Fatigue limited daily activities</option><option value="unknown">Cannot remember / not sure</option></select></label><button type="submit">'+(l.recovery==="unknown"?"Save recovery":"Correct recovery")+'</button><p class="small">'+(l.recovery!=="unknown"?"Correcting a previous answer removes this workout’s progression credit.":"")+'</p></form>':'')+'</div>').join(""):"<p>No completed activity recorded yet.</p>";
 if(!app.active)html+='<details class="depth"><summary>Record an outside activity already completed</summary><form id="outside"><label>Activity<input name="activity" maxlength="100" required></label><label>Minutes (blank if unknown)<input name="minutes" type="number" min="1" max="1440"></label><label>Effort<select name="intensity"><option value="unknown">Unknown</option><option value="easy">Easy</option><option value="steady">Steady</option><option value="challenging">Challenging</option><option value="hard">Hard</option></select></label>'+(holds.length?'<p class="small">Activity recorded here does not lift any safety pause or replace a scheduled guide workout.</p>':'<label class="check"><input name="replace" type="checkbox"> Covers today’s primary slot, if applicable</label>')+'<button type="submit">Save outside activity</button></form></details>';
 $("progress-panel").innerHTML=html;
 for(const f of $("progress-panel").querySelectorAll("form.recover")){
  const log=logs.find(l=>l.id===f.dataset.id);
  if(log&&log.recovery!=="unknown")f.elements.recovery.value=log.recovery;
 }
}
function nextAction(){
 let title="Start here",copy="Choose an activity and a goal. No lessons or previous plan are required.",label="Find my first workout",href="#plan";
 if(app){
  const c=appCurrent(app),rows=slotStatus(c.calendar,app.history,c.replacements,today()),sl=rows.find(r=>r.status==="due"),future=rows.find(r=>r.status==="upcoming");
  const pending=app.history.logs.filter(l=>l.status!=="skipped"&&l.source!=="prior"&&l.day<today()&&l.recovery==="unknown").sort((a,b)=>b.day-a.day)[0];
  const hold=app.history.logs.some(l=>l.warning||l.pain);
  if(app.active){title="Your unfinished workout";copy="Your workout is saved. Return to finish or record what you actually did.";label="Resume workout";href="#workout";}
  else if(hold){title="Your safety pause";copy="Review your recorded safety guidance before returning to exercise.";label="Review safety guidance";href="#safety-review";}
  else if(settings.profile.restricted===true){title="Check your exercise restrictions";copy="Your plan indicates a restriction or uncertainty. Seek appropriate advice before starting.";label="Review your safety answers";href="#plan";}
  else if(pending){title="How did you recover?";copy="Record how you felt the day after your workout on "+date(pending.day)+". This helps guide your next session.";label="Report recovery";href="#recovery-reports";}
  else if(sl){title="Ready for your next workout?";copy="You have "+(sl.kind==="optional"?"an optional easy":"a")+" workout scheduled today. Check how you feel before starting.";label="Open today’s workout";href="#workout";}
  else if(today()>=c.calendar.start+28){title="Time to review your four weeks";copy="Look at what you completed, then choose your next training block when ready.";label="Review my progress";href="#progress";}
  else {title="Your next scheduled workout";copy=future?"Your next "+(future.kind==="optional"?"optional easy ":"")+"workout is "+date(future.day)+". You don't need to make up missed workouts.":"No more workouts are scheduled in this block. Review your progress.";label=future?"See my schedule":"Review my progress";href=future?"#calendar":"#progress";}
 }
 $("next-title").textContent=title;$("next-copy").textContent=copy;
 for(const id of ["hero-next","next-link"]){$(id).textContent=label;$(id).href=href;}
 $("hero-progress").hidden=!app;$("next-action").hidden=!app;
}
// Keep desktop contents available; compact mobile contents remain optional.
if(document.documentElement.dataset.bfitJourney==="v1"&&matchMedia("(min-width: 761px)").matches)$("contents").open=true;
function focusSection(id){const el=$(id);if(!el)return;if(focusedEnabled){if(id==="workout"&&app?.active){focusRequested=true;paintConditioningFocus();el.tabIndex=-1;el.focus({preventScroll:true});window.scrollTo({top:0,behavior:"instant"});return;}if(focusRequested&&!leaveConditioningFocus())return;}el.focus({preventScroll:true});el.scrollIntoView({block:"start",behavior:"instant"});if(document.documentElement.dataset.bfitJourney==="v1"){const target=id==="plan"?form.querySelector('[data-step="'+setupStep+'"] h3'):id==="workout"?$("start-workout"):null;if(target&&!target.closest("[hidden]")){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"start",behavior:"instant"});}}}
function render(){if(!storageBlocked)stopShared();
 if(storageBlocked){
  focusRequested=false;paintConditioningFocus();
  const message=storedRaw===null?'Training paused. Browser storage is unavailable or has changed. Reload to check your saved record.':app?'Training paused. Storage changed or the save was not confirmed. Download the last record from this tab before reloading. Unsaved changes are not included.':'Training paused. The saved record could not be opened. Keep a private copy before seeking help.';
  recordNotice(message,storedRaw);
  $("next-title").textContent="Check your saved record";$("next-copy").textContent=message;
  for(const id of ["hero-next","next-link"]){$(id).href="#record-notice";$(id).textContent="Review saved record";}
  panel.textContent=message;$("calendar").replaceChildren();
  document.querySelectorAll("main input,main select,main button").forEach(el=>{if(!el.closest("#record-notice")&&el.id!=="export")el.disabled=true;});
  $("export").disabled=!app;return;
 }
 drawCalendar();workout();progress();nextAction();paintConditioningFocus();const q=safetyStatus();if(q.blocked){$("next-title").textContent="Training paused for safety";$("next-copy").textContent="Stop training and follow appropriate healthcare advice.";for(const id of ["hero-next","next-link"]){$(id).textContent="Review safety guidance";$(id).href="#workout";}}form.querySelectorAll("input,select,button").forEach(el=>el.disabled=!!app?.active||q.blocked||storageBlocked);}
function command(cmd,value){if(cmd==="end"&&["pain","symptoms"].includes(value?.reason)){reportConcern(value.reason==="pain"?"local":"broad");commit(appTimer(app,cmd,today(),Math.floor(performance.now()),{...value,cooldown:false}));}else if(cmd==="hidden"||cmd==="end"){if(safetyStatus().blocked){stopShared();render();return;}commit(appTimer(app,cmd,today(),Math.floor(performance.now()),value));}else{assertTraining();commit(appTimer(app,cmd,today(),Math.floor(performance.now()),value));}render();}
document.addEventListener("change",e=>{if(e.target.id==="report-cycle"){progress();$("report-cycle")?.focus({preventScroll:true});}if(e.target.name==="completion"&&$("manual-detail"))$("manual-detail").hidden=e.target.value!=="partial";});
form.addEventListener("change",()=>{updateSetupFields();if(setupStep===3)setupReview();if(setupStep===4)scheduleSummary();});
$("setup-next").addEventListener("click",()=>{msg("plan-message","");if(validateStep(setupStep))showStep(setupStep+1,true);});
$("setup-back").addEventListener("click",()=>showStep(setupStep-1,true));
form.addEventListener("submit",e=>{e.preventDefault();if(safetyStatus().blocked||storageBlocked){render();return;}if(setupStep!==4){if(validateStep(setupStep))showStep(setupStep+1,true);return;}if(!validateSetup())return;guard(()=>{const s=profileFromForm();if(!validSettings(s))throw Error("Complete your activity setup.");const [days,opt]=getDays();const n=app??appNew(today(),days,opt);commit(n,s);msg("plan-message",app.active?"":"Plan saved. Check today's workout when ready. To move an existing training day, use the calendar below.");render();focusSection("next-action");},"plan-message");});
document.addEventListener("click",e=>{const jump=e.target.closest('a[href^="#"]');if(jump){const dest=jump.getAttribute("href").slice(1);const target=$(dest);if(target?.hasAttribute("tabindex")){e.preventDefault();if(location.hash!=="#"+dest)history.pushState(null,"","#"+dest);focusSection(dest);}}if(e.target.closest('a[href="#movement-help"]')){if(focusRequested)guard(()=>leaveConditioningFocus());$("movement-help").open=true;}const b=e.target.closest("button");if(!b)return;guard(()=>{
 if((b.dataset.move||b.dataset.skip||b.id==="next-cycle")&&safetyStatus().blocked){render();return;}if(b.dataset.move){const c=appCurrent(app),sl=c.calendar.slots.find(x=>x.id===b.dataset.move),available=Array.from({length:7},(_,i)=>c.calendar.start+sl.week*7+i).filter(d=>d>=today()&&!c.calendar.slots.some(x=>x.id!==sl.id&&x.day===d));const old=$("move-form");if(old)old.remove();const f=document.createElement("form");f.id="move-form";f.dataset.id=sl.id;f.innerHTML='<label>New day<select name="day">'+available.map(d=>'<option value="'+d+'">'+esc(date(d))+'</option>').join("")+'</select></label><button type="submit">Save new day</button>';b.closest(".calendar-row").append(f);f.querySelector("select").focus();}
 else if(b.dataset.skip){commit(appCalendarEdit(app,"skip",b.dataset.skip,null,today()));render();}
 else if(b.id==="next-cycle"){if(!validateSetup())return;const [days,opt]=getDays();const s=profileFromForm();if(!validSettings(s))throw Error("Complete your activity setup.");commit(appNextCycle(app,today(),days,opt,today()),s);render();}
 else if(b.id==="ack-review"){commit(appAcknowledge(app,Number($("report-cycle").value),today()));render();}
 else if(b.hasAttribute("data-stop-warning")){command("end",{reason:"symptoms",cooldown:false});msg("workout-message","Stop exercising. Seek emergency help for emergency symptoms; otherwise seek appropriate assessment before returning.");}
 else if(b.dataset.timer){const cmd=b.dataset.timer;if(cmd==="extend")command(cmd,Math.min(30,phases(app.active.ticket.dose)[app.active.timer.index].seconds));else if(cmd==="end")command(cmd,{reason:$("end-reason").value,cooldown:$("end-cool").checked});else command(cmd);}
 });});
document.addEventListener("submit",e=>{const f=e.target;if(f===form)return;e.preventDefault();guard(()=>{const data=new FormData(f),v=k=>data.get(k),checked=k=>data.has(k);
 if(f.id==="shared-return"){const q=safetyStatus();if(!q.ok||!q.active.some(h=>h.source===ledgerSource)||!checked("advice")||!checked("safe"))throw Error("Confirm appropriate return in the originating guide.");if(app?.active)throw Error("Save your interrupted workout first.");for(const h of q.active.filter(h=>h.source===ledgerSource)){if(!ledger.resolve(ledgerSource,h.id,{advice:true,safeNow:true}).ok)throw Error("Keep training stopped today. Return on a later day consistent with professional advice.");}render();return;}
 if(f.id==="move-form"){if(safetyStatus().blocked)throw Error("Training paused for safety.");commit(appCalendarEdit(app,"move",f.dataset.id,Number(v("day")),today()));render();msg("plan-message","Training day updated.");return;}
 if(f.id==="start-workout"){
 const sl=due();if(!sl)throw Error("No due workout");const p={...settings.profile,recovery:v("recovery"),currentSevere:checked("currentSevere"),warning:checked("warning"),pain:checked("pain"),postIllness:checked("postIllness")};
 if(p.currentSevere||p.warning||p.pain){
 const kind=p.currentSevere||p.warning?"warning":"pain";
 reportConcern(kind==="warning"?"broad":"local");
 commit(appSafetyHold(app,p.mode,p.setup,"safety-"+crypto.randomUUID(),kind,today()));
 render();msg("workout-message",actionText[p.currentSevere?"emergency":kind==="warning"?"medical-review":"pause-mode"]);return;
 }
 assertTraining();const rec=scheduledVisit(appCurrent(app).calendar,app.history,appCurrent(app).replacements,p,sl.id,today(),settings.budget);
 const r=appStart(app,p,sl.id,today(),settings.budget,"session-"+crypto.randomUUID(),v("method"));
 if(!r.app.active){msg("workout-message",actionText[r.action]??"No suitable workout yet. Review your plan.");$("workout-message").focus?.();return;}decision=rec;commit(r.app);msg("workout-message","");render();focusSection("workout");return;}
 if(f.id==="feedback"){
 const d=app.active.ticket.dose,reason=app.active.timer?.reason||v("reason"),warning=checked("warning")||reason==="symptoms",pain=checked("pain")||reason==="pain";
 if(warning||pain)reportConcern(warning?"broad":"local");stopShared();
 let l={...outputRecord(d.mode,v("unit"),v("output")),confirmed:checked("confirmed"),effort:v("effort")===""?null:Number(v("effort")),quality:v("quality")==="true",warning,pain,reason};
 if(app.active.method==="manual"){let actual,status,recoveryExtended=false;if(d.kind==="swim"){const lengths=Number(v("lengths"));actual=lengths?{lengths,swimSeconds:v("swimSeconds")===""?null:Number(v("swimSeconds")),restSeconds:v("restSeconds")===""?null:Number(v("restSeconds"))}:[];status=lengths===0?"skipped":lengths===d.lengths?"full":"shortened";}
 else{const choice=v("completion");if(choice==="full"){if(warning||pain||app.active.safetyInterrupted)throw Error("Use the partial record for a safety interruption.");({actual,status,recoveryExtended}=manualLand(d,phases(d).map(p=>String(p.seconds)),""));}else if(choice==="none"){({actual,status,recoveryExtended}=manualLand(d,phases(d).map(()=>""),""));}else{({actual,status,recoveryExtended}=manualLand(d,phases(d).map((_,i)=>v("phase"+i)),v("earlyCooldown")));}}
 l={...l,status,actual,recoveryExtended};if(status==="skipped"){l.effort=null;delete l.output;delete l.unit;}
 }
 const savedId=app.active.ticket.id;
 commit(appSave(app,l,today()));decision=null;
 const saved=app.history.logs.find(record=>record.id===savedId);
 msg("workout-message",saved?.warning||saved?.pain?"Record saved. Follow the safety guidance before returning.":saved?.status==="skipped"?"Visit saved as skipped. No recovery check is needed.":"Workout saved. Complete your recovery check the following day before reviewing the next workout.");render();focusSection("next-action");return;}
 if(f.classList.contains("recover")){
 const previous=app.history.logs.find(l=>l.id===f.dataset.id)?.recovery;
 if(previous&&previous!=="unknown"&&previous!==v("recovery")&&!confirm("Change the saved recovery answer? The workout will remain in your log but will no longer count toward progression.")){f.elements.recovery.value=previous;f.elements.recovery.focus();return;}
 commit(appRecovery(app,f.dataset.id,v("recovery"),today()));render();msg("storage-message","Recovery report saved. Review the next step suggested by the guide.");focusSection("next-action");return;}
 if(f.id==="outside"){const id="outside-"+crypto.randomUUID(),sl=due();let n=appOutside(app,{id,day:today(),activity:v("activity").trim(),minutes:v("minutes")===""?null:Number(v("minutes")),intensity:v("intensity")},today());if(checked("replace")&&canTrain()&&sl?.kind==="primary"&&!app.history.logs.some(l=>l.warning||l.pain))n=appCalendarEdit(n,"replace",sl.id,id,today());commit(n);render();}
 });});
$("export").addEventListener("click",()=>guard(()=>{if(!app)throw Error("No saved plan yet.");const url=URL.createObjectURL(new Blob([pack(app,settings)],{type:"application/json"}));const link=document.createElement("a");link.href=url;link.download="bfit-conditioning.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},"storage-message"));
$("import").addEventListener("change",async e=>{try{if(safetyStatus().blocked)throw Error("Import cannot remove a recorded safety concern.");if(app&&(app.active||app.history.logs.length||app.history.external.length))throw Error("Existing records cannot be overwritten in this guide.");const file=e.target.files[0];if(!file)return;if(file.size>8000000)throw Error("Backup is too large");const n=decode(await file.text());if(safetyStatus().blocked)throw Error("Safety status changed. Import stopped.");commit(n.app,n.settings);fillForm();showStep(4);render();msg("storage-message","Backup restored.");}catch(err){if(storageBlocked)render();msg("storage-message",err.message);}finally{e.target.value="";}});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&app?.active?.timer?.state==="running")guard(()=>command("hidden"));});
window.addEventListener("storage",e=>{if(e.key===null||e.key===STORE&&e.newValue!==storedRaw){storageBlocked=true;msg("storage-message","Another tab changed your saved records. Reload this page before making changes.");}if(storageBlocked||e.key?.startsWith("bfit-safety-v1:"))render();});
setInterval(()=>{if(!app?.active?.timer||app.active.timer.state!=="running"||storageBlocked)return;guard(()=>{if(safetyStatus().blocked){stopShared();render();return;}const t=app.active.timer;if(app.active.ticket.day!==today()){command("hidden");return;}const next=appTimer(app,"tick",today(),Math.floor(performance.now()));commit(next);if(next.active.timer.state!==t.state)render();else if($("clock"))$("clock").textContent=clockText(Math.ceil((next.active.timer.targetMs-next.active.timer.elapsedMs)/1000));});},1000);
optionDays();
if(matchMedia("(max-width:760px)").matches)$("contents").open=false;
$("contents").addEventListener("click",e=>{if(e.target.closest("a")&&matchMedia("(max-width:760px)").matches)$("contents").open=false;});
try{storedRaw=localStorage.getItem(STORE);if(storedRaw!==null){const n=decode(storedRaw);app=n.app;settings=n.settings;fillForm();}}catch(e){storageBlocked=true;msg("storage-message","Your saved training record could not be loaded. Keep the original record; do not replace it.");}
showStep(settings?4:0);render();
