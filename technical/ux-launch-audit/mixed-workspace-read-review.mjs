// Review-only bridge between independently verified mixed history and the
// pinned advanced UI's report contract. No network, persistence, auth token,
// writer, restore application, or public release authority.
// The caller MUST establish the trusted account/subject/head and provenance
// of the export independently. A valid hash is not user authentication.
import {verifyInventory} from "../provider-sandbox/portable-mixed-head-candidate.mjs";
import {sha} from "../provider-sandbox/portable-mixed-codec-candidate.mjs";
import {replayWorkspace} from "../advanced-tracking/durable-workspace-replay.fixture.mjs";
const exact=(x,k)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const require=x=>{if(!x)throw Error("Mixed workspace read needs review.");};
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const headOk=x=>exact(x,["revision","generation","digest"])&&Number.isSafeInteger(x.revision)&&x.revision>=2&&x.revision<=401&&Number.isSafeInteger(x.generation)&&x.generation>=0&&typeof x.digest==="string"&&/^[0-9a-f]{64}$/.test(x.digest);
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export async function createMixedWorkspaceReadReview(response,expected){
 require(exact(expected,["account","subject","head"])&&uuid(expected.account)&&uuid(expected.subject)&&expected.account!==expected.subject&&headOk(expected.head));
 expected=structuredClone(expected);
 require(exact(response,["status","export","releaseAdmission"])&&response.status==="training-export-reviewed"&&response.releaseAdmission===false);
 const e=structuredClone(response.export);
 require(exact(e,["format","scope","head","anchors","events","receipts","completeAccountExport","restoreAuthorized","releaseAdmission"])&&e.format==="mixed-history-v1"&&e.scope==="training-history-only"&&e.completeAccountExport===false&&e.restoreAuthorized===false&&e.releaseAdmission===false&&headOk(e.head)&&same(e.head,expected.head));
 require(e.receipts&&typeof e.receipts==="object"&&!Array.isArray(e.receipts));
 const scope={tenant:"fixture-bfit-personal",subject:"fixture-"+(await sha(JSON.stringify(["bfit-workspace-scope-v1",expected.account,e.head.generation]))).slice(0,48),epoch:1};
 const verified=await verifyInventory({account:expected.account,subject:expected.subject,scope,head:e.head,anchors:e.anchors,events:e.events});
 require(same(verified.receipts,e.receipts));
 const state=JSON.parse(verified.snapshot.stateRaw),history=state.advanced;
 const report=replayWorkspace({scope,history});
 require(report.status==="fixture-workspace-report"&&report.version===history.length&&report.trainingAuthorized===false);
 // Only the report is returned to the advanced UI; the native blobs and
 // mixed event bodies remain outside its interface. No revision inference.
 return Object.freeze({
  scope:Object.freeze({...scope}),mixedHead:Object.freeze({...e.head}),
  read:async date=>{
   require(date===null||typeof date==="string");
   const r=replayWorkspace({scope,history,readDate:date});
   require(r.status==="fixture-workspace-report"&&r.version===history.length&&r.trainingAuthorized===false);
   return structuredClone(r);
  },
  // Deliberately incompatible with a writing session. This is NOT an online
  // transport for createDurableClient.submit; callers may use read only.
  append:async()=>{throw Error("Read-only review; no save authority.");},
  trainingAuthorized:false,releaseAdmission:false
 });
}

// Mount a read-only training-history view after trusted account review.
// No account creation, token handling, storage, network or write controls.
// Caller must invalidate on sign-out, account switch, or scope expiry.
export function mountMixedWorkspaceReview({root,bridge,isCurrent}){
 require(root&&root.ownerDocument&&bridge?.trainingAuthorized===false&&bridge?.releaseAdmission===false&&typeof bridge.read==="function"&&typeof isCurrent==="function");
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const heading=el("h2","Review saved training");
 const note=el("p","Read-only review. Your workout records will not be changed.");
 const status=el("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const label=el("label","Workout date "),date=el("input");date.type="date";label.append(date);
 const open=el("button","Review date"),clear=el("button","Close review");open.type=clear.type="button";
 const output=el("section");output.setAttribute("aria-label","Saved training review");
 root.replaceChildren(heading,note,label,open,clear,status,output);
 let generation=0,closed=false,busy=false;
 const current=()=>{try{return !closed&&isCurrent()===true;}catch{return false;}};
 function invalidate(){
  generation++;closed=true;busy=false;output.replaceChildren();date.value="";date.disabled=open.disabled=clear.disabled=true;
  status.textContent="Review closed. Sign in and review again if needed.";
 }
 async function review(){
  if(!current()){invalidate();return false;}
  if(busy)return false;
  const selected=date.value||null,g=++generation;busy=true;open.disabled=true;output.replaceChildren();
  status.textContent="Checking saved training…";
  try{
   const r=await bridge.read(selected);
   if(g!==generation)return false;
   if(!current()){invalidate();return false;}
   require(r?.trainingAuthorized===false&&r.status==="fixture-workspace-report"&&same(r.scope,bridge.scope)&&Number.isSafeInteger(r.version)&&r.version>=0&&(selected===null?r.day===null:r.day?.date===selected));
   const block=el("div");block.append(el("h3",selected||"Training history"),el("p","Saved training updates: "+r.version));
   if(selected!==null){
    const sessions=r.day.workout?.sessions;
    require(Array.isArray(sessions)||sessions===undefined);
    block.append(el("p",sessions?.length?sessions.length+" workout session"+(sessions.length===1?"":"s")+" on this date.":"No assigned workout sessions on this date."));
    if(Array.isArray(r.paused)&&r.paused.includes(selected))block.append(el("p","Training is paused for this date."));
    // Present only the replayed current attempt heads, never inferred or
    // draft results. Keep original prescription text separate from logged
    // observations. No write controls or internal event/identity identifiers.
    const labels={reps:"Repetitions",load:"Load",elapsed:"Time",hold:"Hold time",distance:"Distance",rpe:"Perceived effort",strength_direct_set:"Strength sets credited",hypertrophy_direct_set:"Muscle-building sets credited",jump_mark:"Jump distance",wind:"Wind",contacts:"Contacts",rest:"Rest",run_in:"Run-in distance",timed_zone:"Timed distance"};
    for(const session of sessions??[]){
     require(typeof session.title==="string"&&Array.isArray(session.lines)&&session.status);
     const section=el("section");section.append(el("h4",session.title));
     const state=session.status.completion??session.status.lifecycle;
     require(["scheduled","started","closed","completed","partial","missed"].includes(state));
     section.append(el("p",state==="closed"?"Session closed; completion not confirmed.":state==="scheduled"?"Scheduled":state==="started"?"In progress":state==="completed"?"Completed":state==="partial"?"Partially completed":"Missed"));
     let logged=0;
     for(const line of session.lines){
      require(typeof line.raw==="string"&&Array.isArray(line.attempts)&&Array.isArray(line.loggingFields));
      if(!line.attempts.length)continue;
      const exercise=el("div");exercise.append(el("h5",line.raw));
      const results=el("ul");
      for(const attempt of line.attempts){
       require(Number.isSafeInteger(attempt.bout)&&attempt.bout>0&&["completed","partial","skipped","invalid"].includes(attempt.status)&&Array.isArray(attempt.metrics));
       const item=el("li","Effort "+attempt.bout+" — "+attempt.status);
       const metrics=el("ul");
       for(const metric of attempt.metrics){
        require(typeof metric.key==="string"&&typeof metric.unit==="string"&&typeof metric.value==="number"&&Number.isFinite(metric.value)&&line.loggingFields.some(f=>f.key===metric.key&&f.unit===metric.unit));
        const name=Object.hasOwn(labels,metric.key)?labels[metric.key]:metric.key.replaceAll("_"," ");
        metrics.append(el("li",name+": "+metric.value+" "+metric.unit));
       }
       if(metrics.childNodes.length)item.append(metrics);
       results.append(item);logged++;
      }
      exercise.append(results);section.append(exercise);
     }
     if(!logged)section.append(el("p","No recorded efforts for this session."));
     block.append(section);
    }
    const recovery=r.recovery?.find(x=>x.date===selected);
    if(recovery){
     block.append(el("h4","Recorded recovery"));
     for(const [key,name,unit] of [["sleep","Sleep"," hours"],["fatigue","Fatigue"," / 5"],["soreness","Soreness"," / 5"]]){
      const v=recovery[key];if(typeof v==="number"&&Number.isFinite(v))block.append(el("p",name+": "+v+unit));
     }
    }
   }else block.append(el("p","Choose a workout date to review saved activity and recovery."));
   output.replaceChildren(block);status.textContent="Saved training review ready.";return true;
  }catch{
   if(g===generation&&current()){output.replaceChildren();status.textContent="Saved training could not be verified. No records were changed.";}
   else if(g===generation)invalidate();
   return false;
  }finally{if(g===generation){busy=false;open.disabled=!current();}}
 }
 date.onchange=()=>{generation++;busy=false;output.replaceChildren();status.textContent="Choose Review date to check saved training.";if(!current())invalidate();else open.disabled=false;};
 open.onclick=review;clear.onclick=invalidate;
 if(!current())invalidate();
 return Object.freeze({review,invalidate});
}

// Browser host lifecycle boundary for an independently authenticated read.
// The server-owned adapters must resolve the current account and authoritative
// head, verify the export's provenance, and emit every identity/session change.
// This module cannot authenticate a user or admit customer functionality.
// Never pass raw tokens or a client-selected account into this interface.
export function createScopedMixedReviewHost({root,resolveContext,loadVerifiedExport,subscribe,clock=Date.now}){
 require(root?.ownerDocument?.defaultView&&[resolveContext,loadVerifiedExport,subscribe,clock].every(x=>typeof x==="function"));
 const doc=root.ownerDocument,win=doc.defaultView;
 let generation=0,view=null,closed=false,timer=null,active=null,controller=null;
 const dateReads=new Set();
 const contextOk=c=>exact(c,["account","subject","session","head","validUntilMs","checkedAtMs","releaseAdmission"])&&uuid(c.account)&&uuid(c.subject)&&uuid(c.session)&&c.account!==c.subject&&headOk(c.head)&&c.releaseAdmission===false&&Number.isSafeInteger(c.validUntilMs)&&Number.isSafeInteger(c.checkedAtMs);
 function valid(c){
  const now=clock();
  return contextOk(c)&&Number.isSafeInteger(now)&&c.checkedAtMs<=now&&now-c.checkedAtMs<=300000&&now<c.validUntilMs&&c.validUntilMs-c.checkedAtMs<=300000;
 }
 const sameIdentity=(a,b)=>a.account===b.account&&a.subject===b.subject&&a.session===b.session&&same(a.head,b.head);
 function notice(text){const p=doc.createElement("p");p.setAttribute("role","status");p.textContent=text;root.replaceChildren(p);}
 function invalidate(){
  generation++;controller?.abort();controller=null;active=null;
  for(const request of dateReads)request.abort();dateReads.clear();
  if(timer!==null){win.clearTimeout(timer);timer=null;}
  view?.invalidate();view=null;
  notice("Training review closed. Sign in and review again if needed.");
 }
 function isCurrent(){
  try{return !closed&&active!==null&&valid(active)&&doc.visibilityState==="visible"&&win.navigator.onLine!==false;}catch{return false;}
 }
 function schedule(){
  if(timer!==null)win.clearTimeout(timer);
  timer=win.setTimeout(()=>{timer=null;invalidate();},Math.max(0,Math.min(active.validUntilMs,active.checkedAtMs+300000)-clock()));
 }
 const onHide=()=>{if(doc.visibilityState!=="visible")invalidate();};
 const onPageHide=()=>invalidate();
 // All session changes invalidate, including token refresh. Never auto-reopen
 // or retain a previous account's report while reauthenticating.
 const unsubscribe=subscribe(()=>{if(!closed)invalidate();});
 require(typeof unsubscribe==="function");
 doc.addEventListener("visibilitychange",onHide);
 win.addEventListener("pagehide",onPageHide);
 win.addEventListener("offline",onPageHide);
 notice("Review your saved training when signed in.");
 async function open(){
  if(closed)return false;
  invalidate();const g=generation;
  if(doc.visibilityState!=="visible"||win.navigator.onLine===false)return false;
  const abort=new AbortController();controller=abort;
  notice("Checking your account and saved training…");
  try{
   const first=structuredClone(await resolveContext({signal:abort.signal}));
   require(g===generation&&!closed&&valid(first));
   // The trusted adapter receives no arbitrary account selector from UI.
   const packet=await loadVerifiedExport({signal:abort.signal});
   require(g===generation&&!closed);
   const after=structuredClone(await resolveContext({signal:abort.signal}));
   require(g===generation&&valid(after)&&sameIdentity(first,after)&&after.checkedAtMs>=first.checkedAtMs);
   const bridge=await createMixedWorkspaceReadReview(packet,{account:after.account,subject:after.subject,head:after.head});
   require(g===generation&&valid(after)&&doc.visibilityState==="visible");
   active=after;schedule();
   // An explicit date review must check the current server-owned context,
   // not merely rely on the initial five-minute view lease. A changed
   // session or head closes the review; no automatic reopen or local apply.
   const guardedBridge=Object.freeze({...bridge,read:async date=>{
    const g=generation,captured=active,request=new AbortController();
    const check=async()=>{
     try{
      require(g===generation&&isCurrent()&&!request.signal.aborted);
      const latest=structuredClone(await resolveContext({signal:request.signal}));
      require(g===generation&&isCurrent()&&!request.signal.aborted&&valid(latest)&&sameIdentity(captured,latest)&&latest.checkedAtMs>=captured.checkedAtMs);
     }catch(error){
      if(g===generation&&!closed)invalidate();
      throw error;
     }
    };
    dateReads.add(request);
    try{
     await check();const report=await bridge.read(date);await check();return report;
    }finally{dateReads.delete(request);}
   }});
   view=mountMixedWorkspaceReview({root,bridge:guardedBridge,isCurrent});
   return true;
  }catch{
   if(g===generation){invalidate();notice("Saved training could not be verified. No records were changed.");}
   return false;
  }finally{if(g===generation)controller=null;}
 }
 function dispose(){
  if(closed)return;
  closed=true;invalidate();unsubscribe();
  doc.removeEventListener("visibilitychange",onHide);win.removeEventListener("pagehide",onPageHide);win.removeEventListener("offline",onPageHide);
 }
 // Compare only against the account head that was independently replayed
 // by open(). No receipt retirement, mutation or local apply authority.
 function compareReceipt(evidence){
  if(!isCurrent()||!exact(evidence,["subject","account","session","revision","digest"])||evidence.subject!==active.subject||evidence.account!==active.account||evidence.session!==active.session)return "unavailable";
  return evidence.revision===active.head.revision&&evidence.digest===active.head.digest?"matches":"different";
 }
 return Object.freeze({open,invalidate,dispose,compareReceipt,releaseAdmission:false,trainingAuthorized:false});
}

// Account screen candidate, not an authentication provider. The host owns
// sign-in/out, verified session context and account events. Never request or
// display credentials, accept user-selected account IDs, or enable upload.
// Keep this separate from the guest app until real adapters are qualified.
export function mountAccountReviewScreen({root,auth,history,returnToGuest,receiptRecovery}){
 require(root?.ownerDocument&&typeof returnToGuest==="function"&&
  [auth?.beginSignIn,auth?.signOut,auth?.resolveContext,auth?.subscribe,history?.loadVerifiedExport].every(x=>typeof x==="function"));
 const doc=root.ownerDocument;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const heading=el("h1","Your account"),intro=el("p","You can keep training without an account.");
 const status=el("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const signIn=el("button","Sign in"),check=el("button","Check account"),review=el("button","Review saved training"),signOut=el("button","Sign out"),guest=el("button","Continue as guest");
 for(const b of [signIn,check,review,signOut,guest])b.type="button";
 const body=el("div"),recovery=el("button","Check interrupted save");recovery.type="button";
 const recoveryStatus=el("p");recoveryStatus.setAttribute("role","status");
 const receiptEnabled=typeof receiptRecovery==="function";
 root.replaceChildren(heading,intro,status,signIn,check,review,signOut,guest,...(receiptEnabled?[recovery,recoveryStatus]:[]),body);
 const clock=history.clock??Date.now;
 const host=createScopedMixedReviewHost({root:body,resolveContext:opts=>auth.resolveContext(opts),loadVerifiedExport:opts=>history.loadVerifiedExport(opts),subscribe:fn=>auth.subscribe(fn),clock});
 let generation=0,disposed=false,busy=false,connected=false,hasHistory=false,expiryTimer=null,signingOut=false,receiptContext=null,verifiedReceipt=null;
 // A failed or expired context does not prove the upstream session is gone.
 function controls(){const blocked=busy||signingOut;signIn.disabled=blocked||connected;check.disabled=blocked;review.disabled=blocked||!connected||!hasHistory;signOut.disabled=blocked;guest.disabled=signingOut;recovery.disabled=blocked||!connected||!receiptContext;}
 function clearExpiry(){if(expiryTimer!==null){doc.defaultView.clearTimeout(expiryTimer);expiryTimer=null;}}
 function reset(message){generation++;busy=false;connected=false;hasHistory=false;receiptContext=null;verifiedReceipt=null;recoveryStatus.textContent="";clearExpiry();host.invalidate();status.textContent=message;controls();}
 function valid(c){
  const now=clock();
  return exact(c,["account","subject","session","head","validUntilMs","checkedAtMs","releaseAdmission"])&&uuid(c.account)&&uuid(c.subject)&&uuid(c.session)&&c.account!==c.subject&&(c.head===null||headOk(c.head))&&c.releaseAdmission===false&&Number.isSafeInteger(now)&&Number.isSafeInteger(c.checkedAtMs)&&Number.isSafeInteger(c.validUntilMs)&&c.checkedAtMs<=now&&now<c.validUntilMs&&now-c.checkedAtMs<=300000&&c.validUntilMs-c.checkedAtMs<=300000;
 }
 async function inspect(){
  if(disposed||busy||signingOut)return false;
  const g=++generation;busy=true;connected=false;hasHistory=false;receiptContext=null;verifiedReceipt=null;recoveryStatus.textContent="";clearExpiry();host.invalidate();controls();status.textContent="Checking account access…";
  try{
   const c=await auth.resolveContext({});
   if(g!==generation||disposed)return false;
   connected=valid(c);hasHistory=connected&&c.head!==null;
   if(connected){
    receiptContext=structuredClone(c);
    expiryTimer=doc.defaultView.setTimeout(()=>reset("Account access expired. Check your account again."),Math.max(0,Math.min(c.validUntilMs,c.checkedAtMs+300000)-clock()));
   }
   status.textContent=connected?(hasHistory?"Account verified. Saving across devices is not available in this review.":"Account verified. No saved training history is available to review."):"Sign in to check your account. You can still train as a guest.";
   return connected;
  }catch{if(g===generation)status.textContent="Account access could not be checked. Your saved workouts have not been changed.";return false;}
  finally{if(g===generation){busy=false;controls();}}
 }
 signIn.onclick=async()=>{
  if(disposed||busy||signingOut||connected)return;
  const g=++generation;busy=true;controls();status.textContent="Opening sign-in…";
  try{await auth.beginSignIn();if(g===generation&&!disposed)status.textContent="Check your account when sign-in is complete.";}
  catch{if(g===generation)status.textContent="Sign-in could not be opened. You can continue as a guest.";}
  finally{if(g===generation){busy=false;controls();}}
 };
 check.onclick=inspect;
 review.onclick=async()=>{
  if(disposed||busy||signingOut||!connected||!hasHistory)return;
  const g=++generation;busy=true;controls();
  const ok=await host.open();
  if(g!==generation||disposed)return;
  busy=false;
  if(!ok){reset("Account or saved training needs another check.");return;}
  if(verifiedReceipt){
   const comparison=host.compareReceipt(verifiedReceipt);
   if(comparison==="unavailable"){reset("Account or saved training needs another check.");return;}
   recoveryStatus.textContent=comparison==="matches"?"Save receipt matches verified training history. The interrupted save remains recorded for review.":"Save receipt does not match the currently verified training history. The interrupted save remains recorded for review.";
  }
  controls();
 };
 recovery.onclick=async()=>{
  if(!receiptEnabled||disposed||busy||signingOut||!connected||!valid(receiptContext))return;
  const expected=structuredClone(receiptContext),g=++generation;busy=true;controls();
  verifiedReceipt=null;host.invalidate();
  recoveryStatus.textContent="Checking an interrupted save…";
  try{
   // The account screen does not own the receipt scope. The adapter must
   // revalidate it independently against the current authenticated runtime.
   const result=await receiptRecovery({subject:expected.subject,account:expected.account});
   if(g!==generation||disposed||!valid(expected))return;
   const current=await auth.resolveContext({});
   if(g!==generation||disposed)return;
   if(!valid(current)||current.subject!==expected.subject||current.account!==expected.account||current.session!==expected.session){reset("Account access changed. Check your account again.");return;}
   if(exact(result,["status","revision","digest","releaseAdmission"])&&result.status==="receipt-verified"&&result.releaseAdmission===false&&Number.isSafeInteger(result.revision)&&result.revision>=1&&typeof result.digest==="string"&&/^[0-9a-f]{64}$/.test(result.digest)){
    verifiedReceipt={subject:current.subject,account:current.account,session:current.session,revision:result.revision,digest:result.digest};
    recoveryStatus.textContent="Save receipt verified. Review your saved training before resolving the interrupted save.";
   }else recoveryStatus.textContent=result?.status==="empty"?"No interrupted save on this device.":"Interrupted save needs review. No save was retried or device records changed.";
  }catch{if(g===generation&&!disposed)recoveryStatus.textContent="Interrupted save needs review. No save was retried or device records changed.";}
  finally{if(g===generation&&!disposed){busy=false;controls();}}
 };
 signOut.onclick=async()=>{
  if(disposed||busy||signingOut)return;
  reset("Signing out…");const g=generation;busy=true;signingOut=true;controls();
  try{const result=await auth.signOut();if(g===generation)status.textContent=result===true?"Signed out. Your device records are unchanged.":"Sign-out could not be confirmed. Account review is closed.";}
  catch{if(g===generation)status.textContent="Sign-out could not be confirmed. Account review is closed.";}
  finally{signingOut=false;if(!disposed){if(g===generation)busy=false;controls();}}
 };
 const unsubscribe=auth.subscribe(()=>{
  if(disposed)return;
  // Sign-out already closed the review before requesting revocation. Its
  // own invalidation notification must not suppress the eventual outcome.
  if(signingOut){host.invalidate();return;}
  reset("Account access changed. Check your account again.");
 });
 require(typeof unsubscribe==="function");
 function dispose(){if(disposed)return;disposed=true;generation++;connected=false;hasHistory=false;clearExpiry();host.dispose();unsubscribe();root.replaceChildren();}
 guest.onclick=()=>{if(signingOut)return;dispose();returnToGuest();};
 status.textContent="Sign in or keep training as a guest.";controls();
 return Object.freeze({dispose,inspect,releaseAdmission:false,trainingAuthorized:false});
}
