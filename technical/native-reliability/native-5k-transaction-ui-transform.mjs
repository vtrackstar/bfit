// Isolated native 5K UI binding. No measured completion, clinical return, live migration or device guarantee.
import {nativeMeasurementHelper} from "./native-5k-measurement-helper.mjs";
export function transform5KTransactionUI(native,{enableMeasurement=false,enableOwnerReview=false,enableReturn=false}={}){
 const section=(a,b)=>{const i=native.indexOf(a),j=native.indexOf(b,i+1);if(i<0||j<=i)throw Error("Native 5K anchor "+a);return native.slice(i,j);};
 const loop=native.split("\n").find(l=>l.trim().startsWith("while(delta>0&&a.index<a.phases.length)"));if(!loop)throw Error("Native advance loop missing");
 let c=native.slice(0,native.indexOf("function currentRecord()"));
 c=c.replace("(function(){","(async function(){");
 c=c.replace(/const ledgerSource="first-5k";[^\n]*\nconst ledgerStatus=[^\n]*\n/,'const ledgerSource="first-5k";let health={ok:false,blocked:true};const ledgerStatus=()=>health;\n');
 if(c.includes("createStore(localStorage)"))throw Error("Legacy ledger not removed");
 c+=`const {createNative5KFixture}=await import("/technical/native-reliability/common-5k-lifecycle.fixture.mjs");
 const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");
 const f=createNative5KFixture({idb:indexedDB,E,L:globalThis.BFitSafetyLedger,validate:validateSnapshot,phases,totals,commitRecord,advance,day,confirmed:true${enableMeasurement?",measurementRecord":""}});
 const recovery=createRecoveryFixture(indexedDB,"first-5k"),owner="synthetic-"+crypto.randomUUID();
 let confirmed=null,draft=null,busy=false,held=false,stopRequested=false,checkpointTask=null,pauseTask=null,finishTask=null;
 ${enableOwnerReview?`const {acquireTimerPageLock}=await import("/technical/native-reliability/5k-page-lock.fixture.mjs");let pageLock=await acquireTimerPageLock(navigator.locks);let pageRetired=false;`:""}
 function advance(a,delta){${loop}}
 ${enableMeasurement?nativeMeasurementHelper(native):""}
 function currentRecord(){return !held&&health.ok&&!health.blocked&&blockedRaw===null;}
 function save(){throw Error("Legacy native save not admitted");}
 `;
 c+=section("function validateSnapshot(","try{const raw=localStorage.getItem(key)");
 c+=section("function phases(","function tick(){");
 c+=section("function nextPanel()","function bind(");
 // Native render's external hold path cannot mutate the committed snapshot because currentRecord() rejects blocked safety.
 c+=`
 function accept(r){
  if(!r.ok)throw Error(r.error||"Confirmed records unavailable");
  confirmed=r;health=r.safety||health;
  data=r.data??{version:1,state:null,active:null,pending:null};
 }
 async function refresh(){accept(await f.inspect());}
 ${enableReturn?`function ownPause(){return health.ok&&health.blocked&&health.active.length>0&&health.active.every(h=>h.source===ledgerSource)&&data.state?.paused&&!data.active&&!data.pending&&!confirmed?.attempt?.running;}
 function showOwnPause(message){if(!ownPause()||draft)return false;${enableOwnerReview?"if(!pageLock||pageRetired)return false;":""}held=false;blockedRaw=null;stopRequested=true;render();if(message)msg(message);return true;}`:""}
 function exportJSON(value,name){const u=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function review(message){
  held=true;stopRequested=true;if(running)stop();blockedRaw=JSON.stringify(data);show("setup",false);show("dashboard",false);show("backupReview",true);
  const panel=$("backupReview");for(const el of panel.querySelectorAll("[data-diagnostic]"))el.remove();
  const b=(label,fn)=>{const el=document.createElement("button");el.type="button";el.dataset.diagnostic="true";el.textContent=label;el.onclick=async()=>{try{await fn();}catch(e){msg("Records need review. "+e.message);}};panel.append(el);};
  b("Export confirmed evidence",async()=>exportJSON(await f.exportEvidence(true),"bfit-fictional-5k-confirmed.json"));
  if(draft){b("Export unfinished action",()=>exportJSON(draft,"bfit-fictional-5k-draft.json"));b("Review saved receipt",async()=>{
   const evidence=await f.exportEvidence(true),result=recovery.classify(draft,evidence);
   if(result.status!=="committed-receipt"){msg("No verified matching receipt. Keep the draft and do not replay it.");return;}
   msg("Matching committed receipt found. Do not repeat this action.");
   b("Acknowledge recorded action",async()=>{await refresh();await recovery.acknowledge(draft,await f.exportEvidence(true),true);draft=null;held=false;blockedRaw=null;
    if(confirmed.attempt){review("The recorded timer attempt needs owner review. No automatic takeover.");return;}
    render();msg("Recorded action reviewed. No action was replayed.");});
  });}
  ${enableOwnerReview?`if(pageLock&&!pageRetired&&!draft&&confirmed?.attempt&&confirmed.data?.active&&(confirmed.data.active.day===day()||confirmed.data.active.finished)&&health.ok&&!health.blocked&&!confirmed.data.state.paused){
   const p=document.createElement("p");p.dataset.diagnostic="true";p.textContent="Review only the confirmed elapsed time. Unobserved time is not added. This will not start your timer.";panel.append(p);
   b("Keep saved timer paused",async()=>{if(!pageLock||pageRetired||busy||draft)return;const old=confirmed.attempt;const args={owner,previousOwner:old.owner,sequence:old.sequence,confirmed:true};held=false;blockedRaw=null;const ok=await manual("reviewAttempt",args);if(ok){stopRequested=true;msg("Saved timer reviewed. No time was added. Start only when ready.");}});
  }`:""}
  b("Report safety uncertainty",()=>report("unsure"));
  msg(message);
 }
 async function manual(method,args,{quiet=false}={}){
  if(busy||held||draft||(health.blocked${enableReturn?`&&!["acknowledgeSafety","returnAfterConcern"].includes(method)`:""})${enableOwnerReview?"||!pageLock||pageRetired":""})return false;busy=true;
  if(!quiet)msg("Saving — not yet confirmed.");
  try{
   draft=await recovery.prepare({method,args},confirmed.revision);
   const r=await f.act(method,args,confirmed.revision,draft.id);if(!r.ok)throw Error(r.error);
   await refresh();const evidence=await f.exportEvidence(true);
   if(recovery.classify(draft,evidence).status!=="committed-receipt")throw Error("Receipt unavailable");
   await recovery.acknowledge(draft,evidence,true);draft=null;
   ${enableReturn?`if(method==="acknowledgeSafety"&&showOwnPause("Safety acknowledged. Training remains stopped."))return true;`:""}
   if(held||health.blocked){review("Training stopped. Review the confirmed safety record.");return false;}
   render();if(!quiet)msg("Saved on this device.");return true;
  }catch(e){review("Save outcome needs review. Stop practice and do not repeat this action.");return false;}finally{busy=false;}
 }
 async function checkpoint(visible=true){
  if(!running||busy||held${enableOwnerReview?"||!pageLock||pageRetired":""})return false;
  busy=true;const now=performance.now(),delta=Math.max(0,(now-lastTick)/1000);
  try{
   const r=await f.act("checkpoint",{owner,sequence:confirmed.attempt.sequence,delta,visible},confirmed.revision);
   if(!r.ok)throw Error(r.error);
   await refresh();lastTick=now;
   if(held||health.blocked){review("Training stopped. Review the confirmed safety record.");return false;}
   if(!confirmed.attempt?.running||stopRequested){stop();}
   render();return true;
  }catch(e){review("Timer save outcome needs review. Stop practice; keep your recorded evidence.");return false;}finally{busy=false;}
 }
 function requestCheckpoint(visible){
  if(checkpointTask)return checkpointTask;
  const work=checkpoint(visible);checkpointTask=work;
  void work.finally(()=>{if(checkpointTask===work)checkpointTask=null;});
  return work;
 }
 function pause(){
  if(held)return Promise.resolve(false);
  if(pauseTask)return pauseTask;
  stopRequested=true;if(running)stop();
  msg("Stopping timer — confirming saved elapsed time.");
  const work=(async()=>{
   if(checkpointTask)await checkpointTask;
   if(held||!confirmed.attempt)return false;
   if(busy){review("Timer stop needs review. Do not continue this workout.");return false;}
   if(confirmed.attempt.running&&!await manual("pause",{owner,sequence:confirmed.attempt.sequence},{quiet:true}))return false;
   render();msg("Timer paused. Confirmed elapsed time is kept.");return true;
  })();
  pauseTask=work;void work.finally(()=>{if(pauseTask===work)pauseTask=null;});return work;
 }
 function finish(){
  if(held)return Promise.resolve(false);if(finishTask)return finishTask;
  const work=(async()=>{if(!await pause())return false;if(data.active?.finished)return true;if(!data.active||!confirmed.attempt)return false;return manual("finish",{owner,sequence:confirmed.attempt.sequence});})();
  finishTask=work;void work.finally(()=>{if(finishTask===work)finishTask=null;});return work;
 }
 async function report(answer){
  held=true;stopRequested=true;if(running)stop();msg("Stop training now. Recording concern — not yet confirmed.");
  try{const r=await f.report(answer);if(!r.ok)throw Error(r.error);await refresh();const message=r.nativePreserved?"Safety concern and interrupted work recorded. Training remains stopped.":"Safety concern recorded. Interrupted work was not confirmed.";
  ${enableReturn?`if(showOwnPause(message))return;`:""}review(message);}
  catch(e){review("Stop training. The safety report could not be confirmed. Follow healthcare advice.");}
 }
 function symptom(source){
  const value=val(source==="pre"?"symptoms":source==="log"?"postSymptoms":"nextSymptoms");
  const recoveryValue=source==="pre"?val("recovery"):source==="recover"?val("nextRecovery"):"unknown";
  return ["localized","sharp","unsure","urgent"].includes(value)?value:recoveryValue==="limited"?"unsure":null;
 }
 function bind(id,fn){$(id).addEventListener("submit",e=>{e.preventDefault();void fn();});}
 bind("intake",async()=>{
  if(!$("ready").checked){await report("unsure");return;}
  if(num("target")!==null||historyEntry().length){msg("This diagnostic admits only initial unmeasured practice.");return;}
  await manual("intake",{goal:val("goal"),days:Number(val("days")),walkMin:Number(val("walk")),healthHold:false});
 });
 bind("pre",async()=>{const concern=symptom("pre");if(concern){await report(concern);return;}if($("assess").checked||$("pace").checked){msg("Measured assessment is not admitted in this diagnostic.");return;}await manual("plan",{symptoms:val("symptoms"),recovery:val("recovery"),hardActivityToday:$("other").checked});});
 $("start").onclick=async()=>{if(running||busy||held)return;stopRequested=false;
  if(await manual("start",{owner},{quiet:true})){if(held||stopRequested)return;initAudio();running=true;keepAwake();lastTick=performance.now();handle=setInterval(()=>void requestCheckpoint(!document.hidden),1000);paintTimer();}};
 $("pause").onclick=()=>void pause();
 $("finish").onclick=()=>void finish();
 bind("logForm",async()=>{const concern=symptom("log");if(concern){await report(concern);return;}${enableMeasurement?`if($("segmentConfirm").checked||data.active?.decision.feature){msg("Feature segment measurement is not admitted.");return;}const args={owner,effort:val("effort"),symptoms:val("postSymptoms"),measurement:measurement(),done:$("done").checked,representative:$("representative").checked};try{measurementRecord(data.active,args);}catch(e){msg(e.message);return;}await manual("log",args);`:`if(measurement()||$("done").checked||$("representative").checked||$("segmentConfirm").checked){msg("This diagnostic admits only an unmeasured partial record.");return;}await manual("log",{owner,effort:val("effort"),symptoms:val("postSymptoms")});`}});
 bind("recoverForm",async()=>{const concern=symptom("recover");if(concern){await report(concern);return;}if(!data.pending||day()<=data.pending.record.day){msg("Your workout is saved. Come back tomorrow to confirm recovery.");return;}await manual("recover",{recovery:val("nextRecovery"),symptoms:val("nextSymptoms")});});
 for(const [id,source] of [["symptoms","pre"],["recovery","pre"],["postSymptoms","log"],["nextSymptoms","recover"],["nextRecovery","recover"]])$(id).addEventListener("change",()=>{const concern=symptom(source);if(concern)void report(concern);});
 for(const id of ${enableReturn?`["goalForm"]`:`["goalForm","reentryForm","returnForm"]`})$(id).addEventListener("submit",e=>{e.preventDefault();msg("This action is not admitted in the fictional diagnostic.");});
 for(const id of ${enableReturn?`["ack","discard","certificate","import","sharedReturnButton","saveWorkout","convert"]`:`["ack","ackPain","discard","certificate","import","sharedReturnButton","saveWorkout","convert"]`})$(id).onclick=()=>msg("This action is not admitted in the fictional diagnostic.");
 ${enableReturn?`
 $("ackPain").onclick=async()=>{if(!ownPause()||busy||held||draft)return;await manual("acknowledgeSafety",{understood:true});};
 bind("returnForm",async()=>{
  if(!ownPause()||!data.state.safetyAcknowledged||busy||held||draft)return;
  const args={advice:$("cleared").checked,safeNow:$("symptomFree").checked,walkMin:Number(val("returnWalk"))};
  if(!args.advice||!args.safeNow){msg("Confirm healthcare advice and that concerning symptoms have resolved.");return;}
  const today=new Date(day()*86400000).toISOString().slice(0,10);
  if(health.active.some(h=>h.day>=today)){msg("Keep training stopped today. Confirm return on a later day, consistent with professional advice.");return;}
  if(args.walkMin<5){msg("Continue following healthcare advice. A new starting plan is not available yet.");return;}
  if(await manual("returnAfterConcern",args)){msg("Your starting plan has been reassessed. Follow your healthcare professional’s advice.");}
 });
 bind("reentryForm",async()=>{
  if(data.state?.paused||!data.state?.reentryNeeded||busy||held||draft||health.blocked)return;
  const args={walkMin:Number(val("reentryWalk")),ready:$("reentryReady").checked};
  if(!args.ready||args.walkMin<5){msg("Confirm readiness and a comfortable starting ability before resuming.");return;}
  if(await manual("reentry",args))msg("Your starting plan is ready. Your previous training remains saved.");
 });
 `:""}
 $("testSound").onclick=()=>{initAudio();tone();};$("export").onclick=$("exportOriginal").onclick=async()=>exportJSON(await f.exportEvidence(true),"bfit-fictional-5k-confirmed.json");
 document.addEventListener("visibilitychange",()=>{if(document.hidden&&running)void pause();});
 ${enableOwnerReview?`window.addEventListener("pagehide",()=>{pageRetired=true;held=true;stopRequested=true;if(running)stop();pageLock?.release();pageLock=null;});`:""}
 try{draft=await recovery.read();await refresh();if(draft)review("Unfinished action needs review. Do not repeat it.");${enableOwnerReview?`else if(!pageLock)review("Another page controls this timer, or exclusive access is unavailable. Close the other page and reopen to review.");`:""}${enableReturn?`else if(showOwnPause()){} `:""}else if(confirmed.attempt)review("The recorded timer attempt needs owner review. No automatic takeover.");else if(health.blocked)review("Training stopped. Review the confirmed safety record.");else render();}
 catch(e){review("Confirmed records unavailable. Stop practice and review records.");}
 })();
 `;
 return c;
}
