// Diagnostic-only exact native UI transform. No production files or real records are changed.
export function transformPistolUI(source,{calendar=false}={}){
 const replace=(a,b)=>{if(source.split(a).length!==2)throw Error("Native UI anchor changed: "+a.slice(0,80));source=source.replace(a,b);};
 const section=(from,to,next)=>{const a=source.indexOf(from),b=source.indexOf(to,a+from.length);if(a<0||b<a)throw Error("Native UI section changed: "+from);source=source.slice(0,a)+next+"\n"+source.slice(b);};
 replace("(function(){","(async function(){");
 if(!calendar)replace('const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};','const today=()=>"2026-12-07"; // fixed fictional diagnostic date');
 section("let adapter,ledger=null;","function button(",`const {createPistolFixture,pistolActionConcern}=await import("/technical/native-reliability/common-pistol-adapter.fixture.mjs");
 const fixture=createPistolFixture({idb:indexedDB,J,L:window.BFitSafetyLedger,confirmed:true,calendar:${calendar===true}});
 let revision=null,health={ok:false,blocked:true},pendingAction=null,unavailable=false;
 const ledgerStatus=()=>health;
 const foreignHold=q=>!q.ok||q.active.some(h=>h.source!=="first-pistol-squat");
 const ledger=null,ledgerSource="first-pistol-squat";
 function acceptCommitted(r){journal=r.journal??null;stored=journal;state=r.state??null;health=r.safety;revision=r.revision;preview=null;storageIssue="";}
 async function refresh(){const r=await fixture.inspect();if(!r.ok)throw Error(r.error||"Records need review.");acceptCommitted(r);}
 function holdFailure(error){unavailable=true;blocked=true;storageIssue="Save not confirmed. Your last confirmed record is kept. Stop practice and export the unconfirmed action separately before reopening.";say(storageIssue);}`);
 section("async function install(","async function report(status",`async function completeAction(action,run,success,routeTo){
 if(busy||unavailable){say("Training actions unavailable; review and export your records.");return false;}
 busy=true;pendingAction=action;say("Saving — not yet confirmed.");
 try{
  const result=await run();
  if(!result.ok){
   // Keep native form and unconfirmed input on screen. Do not rerun mutations or navigate.
   if(action.method==="reportSafety"||result.quarantined||result.revision!==undefined&&result.revision!==revision){holdFailure(result.error);return false;}
   say(result.error||"Action was not accepted. Your saved record has not changed.");pendingAction=null;return false;
  }
  // A transaction has acknowledged. A failed subsequent read is an uncertain presentation state, not permission to retry.
  await refresh();pendingAction=null;
  if(routeTo&&location.hash!=="#"+routeTo)location.hash=routeTo;else render();
  say([success,"Saved on this device."].filter(Boolean).join(" "));
  return true;
 }catch(e){holdFailure(e);return false;}finally{busy=false;}
}
async function install(q,success,routeTo){
 if(!q.ok){say(q.error);return false;}
 if(journal||q.journal.actions.length){say("Restore and replacement are not admitted in this diagnostic.");return false;}
 const profile={...q.journal.initialProfile,id:"synthetic-pistol"};
 return completeAction({method:"create",profile},()=>fixture.create(profile,revision),success,routeTo);
}
async function transact(method,args,success,routeTo){
 if(!["begin","logSet","finish","reportSafety","applyReassessment","startMicro","resumeAfterReferral",...(${calendar===true}?["startAttempt","recordAttempt","chooseEasierAfterAttempt","applyAdjustment","acknowledgeReview","resumeVoluntary","applySchedule","startComparison","recordComparison","applyTransition","abandonCheck","applySupportDose"]:[])].includes(method)){say("This native action is not admitted in the diagnostic interface.");return false;}
 if(method==="resumeAfterReferral"){
  if(!${calendar===true}||busy||unavailable||!health.ok||!health.active.some(h=>h.source===ledgerSource)||health.active.some(h=>h.source===ledgerSource&&h.day>=today())||state?.activeSession){say("Finish interrupted work and return on a later day from the recorded concern.");return false;}
  const concern=pistolActionConcern(method,args);if(concern){const reportArgs=[today(),concern.sides,concern.status];return completeAction({method:"reportSafety",args:reportArgs},()=>fixture.report(reportArgs[2],reportArgs[1]),"Workout stopped. Follow healthcare advice.","workout");}
  if(!args[3]||args[3].safeSupported!==true){say("Confirm current comfortable supported movement and professional advice.");return false;}
  const validation=J.dispatch(journal,method,args,today());if(!validation.ok){say(validation.error||"Confirm the return details before continuing.");return false;}
  return completeAction({method,args},()=>fixture.returnReferral(args,revision),success,routeTo);
 }
 if(method==="reportSafety")return completeAction({method,args},()=>fixture.report(args[2],args[1]),success,routeTo);
 const concern=pistolActionConcern(method,args);
 if(concern){
  const reportArgs=[state?.activeSession?.date||today(),concern.sides,concern.status];
  return completeAction({method:"reportSafety",args:reportArgs},()=>fixture.report(reportArgs[2],reportArgs[1]),"Workout stopped. Follow healthcare advice.","workout");
 }
 if(method==="finish"&&health.blocked)args=[args[0],{...args[1],savePartial:true,forceIncomplete:true}];
 // Read-only native preflight; actual commit still checks revision, safety and journal again.
 if(${calendar===true}){
  if(health.blocked&&method!=="finish"){say("Shared safety hold. Review the recorded concern before continuing.");return false;}
  if(!journal){say("Confirm a personal routine first.");return false;}
  const validation=J.dispatch(journal,method,args,today());
  if(!validation.ok){say(validation.error||"Review the information before continuing.");return false;}
 }
 return completeAction({method,args},()=>fixture.act(method,args,revision),success,routeTo);
}`);
 section("function backup(){","function references(){",`function backup(){title("Save or Restore Progress");add(root,p("Fictional diagnostic records only. No live import or medical return."));
 add(root,button("Export confirmed evidence",async()=>{const q=await fixture.exportEvidence(true);download(JSON.stringify(q),"bfit-fictional-confirmed.json");},true));
 if(pendingAction)add(root,notice("Unconfirmed action — not saved training history."),button("Export unconfirmed action",()=>download(JSON.stringify({kind:"fictional-unconfirmed-action",action:pendingAction}),"bfit-fictional-unconfirmed.json")));
}`);
 const shortcut=source.includes("function updateWorkoutShortcut(")?"function updateWorkoutShortcut(":"function render(){";
 section("function sharedHoldPanel(){",shortcut,`function sharedHoldPanel(){
 title("Training paused for safety");add(root,p("Stop training and follow healthcare advice. Review the originating concern before returning."));
 if(${calendar===true}&&health.ok){
  const own=health.active.some(h=>h.source===ledgerSource);
  if(state?.activeSession){
   const c=card();add(c,h("Keep the work already recorded"),p("You can save the recorded sets as incomplete. Do not perform any further sets. This cannot award a milestone or qualifying workout."));
   const get=statusFields(c);add(c,button("Save interrupted workout",()=>transact("finish",[get(),{savePartial:true,forceIncomplete:true}],"Interrupted workout saved without completion credit.","progress"),true));add(root,c);
  }else if(own&&state&&sides.some(s=>state.legProgress[s].referralRequired)){
   actions(root,link("Review your healthcare referral","#return-check"));
  }else if(own&&!journal){
   const c=card(),advice=tick(c,"I consulted a qualified healthcare professional and returning is consistent with their advice."),safe=tick(c,"I have no concerning symptoms now.");
   add(c,button("Confirm return before assessment",async()=>{
    if(!advice.checked||!safe.checked){say("Confirm both return statements.");return;}
    if(health.active.some(h=>h.source===ledgerSource&&h.day>=today())){say("Keep training stopped today. Confirm return on a later day.");return;}
    const args=[today(),{advice:true,safeNow:true,explicitChoice:true}];
    return completeAction({method:"returnBeforeEnrollment",args},()=>fixture.returnBeforeEnrollment(args,revision),"Return recorded. Complete a starting assessment before training.","assessment");
   },true));add(root,c);
  }
  if(foreignHold(health))add(root,p("A concern in another guide is still active. Confirm an appropriate return in that guide."));
 }
 actions(root,link("Save your records","#backup"));
}
async function interruptForForeignHold(){ /* no fabricated native symptom or background write */ }`);
 if(calendar)replace("const own=health.ok&&!foreignHold(health),localReferral=", "const own=health.ok&&health.active.some(h=>h.source===ledgerSource),localReferral=");
 replace("function render(){const id=",'function render(){const id='); // exact anchor check
 replace('const n=document.getElementById("journey-workout");','const n=document.getElementById("journey-workout");');
 const end=source.indexOf('window.addEventListener("storage",ev=>');if(end<0)throw Error("Native event anchor changed");
 source=source.slice(0,end)+`// Diagnostic initialization is explicit. No automatic creation on missing authority.
 try{await refresh();render();}catch(e){title("Fictional diagnostic setup");add(root,button("Initialize fictional records",async()=>{await fixture.initialize();await refresh();render();},true));}
})();\n`;
 // Restrict route changes and every action after an uncertain save, except explicit evidence exports.
 replace('if(busy)return;try{await fn();}', 'if(busy||(unavailable&&!t.startsWith("Export")))return;try{await fn();}');
 replace('window.addEventListener("hashchange",()=>{say("");render();root.focus({preventScroll:false});});','window.addEventListener("hashchange",()=>{if(busy)return;if(unavailable&&location.hash!=="#backup"){say(storageIssue);return;}say("");render();root.focus({preventScroll:false});});');
 // For committed route changes render on completion rather than depending on event timing.
 replace('if(routeTo&&location.hash!=="#"+routeTo)location.hash=routeTo;else render();','if(routeTo&&location.hash!=="#"+routeTo)history.replaceState(null,"","#"+routeTo);render();');
 return source;
}
