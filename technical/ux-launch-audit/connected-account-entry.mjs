// Private account page. Initial save requires a matching server review and separate consent.
import {createAccountJournalTransport,previewDevicePull,receiveDeviceEntry,previewFamilyPull,receiveFamilyEntry,requestMixedReview,confirmMixedInitialLink,readCustomerReceiptScope,createCustomerReceiptOutbox,recoverCustomerReceipt,reconcileCustomerReceipt,recoverMixedInitialReceipt,readCurrentCustomerTraining} from "../provider-sandbox/customer-browser-receipt-outbox-candidate.mjs";
const root=document.querySelector("[data-connected-training]");
const message=root.querySelector('[role="status"]');
const localButton=document.createElement("button"),cancelButton=document.createElement("button");
localButton.type=cancelButton.type="button";
localButton.textContent="Review device records";localButton.dataset.action="local";
cancelButton.textContent="Cancel device review";cancelButton.hidden=true;
root.insertBefore(localButton,message);root.insertBefore(cancelButton,message);
const exportButton=document.createElement("button");exportButton.type="button";exportButton.dataset.action="export";exportButton.textContent="Download confirmed account training (JSON)";root.insertBefore(exportButton,message);
const exportNote=document.createElement("p");exportNote.textContent="Download current confirmed workouts, nutrition and journal history without resuming synchronization. Selecting Download requests both training and nutrition records. Pending entries, device-only records and other account information are excluded.";root.insertBefore(exportNote,message);
const buttons=[...root.querySelectorAll("button")].filter(b=>b!==cancelButton);
const results=document.createElement("div");
root.append(results);
const programs=new Map([
 ["bfit-first-pushup-v1","Your First Push-Up"],["bfit-first-pullup-v1","Your First Pull-Up"],
 ["bfit-first-pistol-squat-v1","Your First Pistol Squat"],["bfit-first-5k-dev-v1","Your First 5K"],
 ["bfit-glutes-v1","Build Your Glutes"],["bfit-mobility-draft-v1","Mobility draft"],
 ["bfit.conditioning.public.v1","Conditioning"],["bfit-50plus-v1","50+"],["bfit-weekend-warrior-v1","Weekend Warrior"]
]);
function showRecords(records){
 function list(title,items){
  if(!items.length)return;
  const heading=document.createElement("h3"),ul=document.createElement("ul");
  heading.textContent=title;
  for(const text of items){
   const li=document.createElement("li");
   li.textContent=text;
   ul.append(li);
  }
  results.append(heading,ul);
 }
 list("Programs with saved records",records.keys.map(key=>programs.get(key)??"Training record"));
 list("Recent food entries",records.recent.map(row=>[row.date,row.meal,row.name,row.portion].filter(Boolean).join(" · ")));
}
// Use the same sealed IndexedDB authority as the actual guest workout and diary pages.
// Preserve every original row and revision; never project mixed rows into the native-only writer.
async function readDeviceSource(){
 const {inspectFixture}=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
 const observed=await inspectFixture(indexedDB),s=observed?.snapshot;
 if(observed?.status!=="ready"||!s||s.schema!==1||s.quarantined!==false||!Number.isSafeInteger(s.revision)||s.revision<1||!Array.isArray(s.rows)||s.rows.length>10000)throw Error("device source unavailable");
 const seen=new Set();
 for(const row of s.rows){if(!Array.isArray(row)||row.length!==2||row.some(x=>typeof x!=="string")||seen.has(row[0]))throw Error("invalid device source");seen.add(row[0]);}
 const rows=s.rows.slice().sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
 const raw=JSON.stringify({schema:1,revision:s.revision,quarantined:false,rows});
 if(new TextEncoder().encode(raw).length>8000000)throw Error("device source too large");
 return {raw,revision:s.revision,workouts:rows.filter(([k])=>programs.has(k)).length,nutrition:rows.filter(([k])=>k.startsWith("bfit-nutrition-v1:")).length,other:rows.filter(([k])=>!programs.has(k)&&!k.startsWith("bfit-nutrition-v1:")&&!k.startsWith("bfit-fixture-receipt:")&&k!=="bfit-fixture-cutover-baseline-v1").length};
}
let generation=0,busy=false,deviceReview=null;
function clear(){
 generation++;
 message.textContent="";results.replaceChildren();deviceReview=null;cancelButton.hidden=true;
}
addEventListener("pagehide",clear);
addEventListener("bfit-restricted-account-changed",clear);
addEventListener("offline",()=>{
 if(!busy&&results.querySelector("[data-queue-journal]")){
  results.querySelectorAll("button:not([data-queue-journal])").forEach(b=>b.disabled=true);
  message.textContent="Offline. Queue your entry here and reopen the journal online to confirm it.";
 }else clear();
});
addEventListener("online",()=>{if(results.querySelector("[data-queue-journal]"))clear();});
document.addEventListener("visibilitychange",clear);
const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("bfit-account-review-change-v1"):null;
channel?.addEventListener("message",clear);
cancelButton.addEventListener("click",()=>{clear();message.textContent="Device review cancelled. Your records are unchanged.";});
async function reviewLocal(){
 if(busy||document.hidden)return;
 clear();const ticket=generation;busy=true;buttons.forEach(b=>b.disabled=true);cancelButton.hidden=false;
 message.textContent="Checking records on this device…";
 try{
  const first=await readDeviceSource();
  if(ticket!==generation||document.hidden)return;
  const second=await readDeviceSource();
  if(ticket!==generation||document.hidden)return;
  if(first.raw!==second.raw)throw Error("device records changed");
  deviceReview=first;
  message.textContent="Device revision "+first.revision+" contains "+first.workouts+" workout record groups and "+first.nutrition+" nutrition record groups. No records have been sent.";
  if(first.nutrition===1&&!first.other&&navigator.onLine){offerPull(first,ticket);offerPull(first,ticket,null,true);
   for(const [key] of JSON.parse(first.raw).rows){
    if(["bfit-first-pushup-v1","bfit-first-pullup-v1"].includes(key))offerPull(first,ticket,key);
   }
   offerFamilyPull(first,ticket);
   offerSave(first,ticket);}
  else if(first.other)message.textContent+=" Some records need review before account saving is available.";
 }catch{if(ticket===generation){clear();message.textContent="Device records could not be reviewed. Keep your local copy and try again.";}}
 finally{busy=false;buttons.forEach(b=>b.disabled=false);}
}
// Review one missing native family, then separately confirm the local
// transaction. No automatic import, replacement of existing rows, or restore.
function offerFamilyPull(source,ticket){
 const rows=new Map(JSON.parse(source.raw).rows);
 const missing=[...programs].filter(([key])=>!rows.has(key));
 if(!missing.length)return;
 const label=document.createElement("label"),select=document.createElement("select"),button=document.createElement("button");
 label.textContent="Program to check on your account ";
 for(const [key,name] of missing){
  const option=document.createElement("option");option.value=key;option.textContent=name;select.append(option);
 }
 label.append(select);button.type="button";button.textContent="Check for a new program from another device";
 results.append(label,button);
 const active=()=>ticket===generation&&deviceReview===source&&!document.hidden&&navigator.onLine;
 const fetcher=(...args)=>{if(!active())throw Error();return fetch(...args);};
 let preview=null;
 button.onclick=async()=>{
  if(busy||!active())return;
  busy=true;button.disabled=select.disabled=true;buttons.forEach(b=>b.disabled=true);
  try{
   const key=select.value;
   if(!programs.has(key)||rows.has(key))throw Error();
   const scope=await readCustomerReceiptScope({fetcher});
   if(!scope||!active())throw Error();
   const outbox=createCustomerReceiptOutbox(scope);
   const sourceDigest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(source.raw))),v=>v.toString(16).padStart(2,"0")).join("");
   const stable=async()=>{
    if(!active()||await outbox.read()||!outbox.matchesScope(await readCustomerReceiptScope({fetcher}))||
     (await readDeviceSource()).raw!==source.raw||!active())throw Error();
   };
   await stable();
   if(!preview){
    const grant=await previewFamilyPull({scope,key,sourceRevision:source.revision,sourceDigest,explicitTraining:true,fetcher});
    if(!grant)throw Error();
    await stable();preview={scope,grant};
    results.replaceChildren(label,button);
    message.textContent="A saved "+programs.get(key)+" program can be added to this device. Existing records will stay unchanged. The local copy stays here after sign-out.";
    button.textContent="Add new program to this device";
    return;
   }
   if(!outbox.matchesScope(preview.scope)||preview.grant.key!==key||preview.grant.sourceRevision!==source.revision||
    preview.grant.sourceDigest!==sourceDigest)throw Error();
   const entry=await receiveFamilyEntry({scope,grant:preview.grant,explicit:true,fetcher});
   if(!entry||entry.key!==key||typeof entry.raw!=="string")throw Error();
   const {inspectFixture,mutateFixture}=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   await stable();cancelButton.hidden=true;
   const receiptId=crypto.randomUUID();
   const result=await mutateFixture(indexedDB,{expectedRevision:source.revision,allowStaleSafety:false,
    receipt:{id:receiptId,action:"workout:family-add"},
    decide(storage){
     if(!active()||storage.getItem(key)!==null)return {ok:false,quarantine:false,error:"Check records again"};
     storage.setItem(key,entry.raw);return {ok:true};
    }});
   const after=await inspectFixture(indexedDB);
   if(!result?.ok||after.status!=="ready"||after.snapshot.revision!==source.revision+1)throw Error();
   const actual=new Map(after.snapshot.rows);
   if(actual.size!==rows.size+2||actual.get(key)!==entry.raw||
    !actual.has("bfit-fixture-receipt:"+receiptId)||[...rows].some(([k,v])=>actual.get(k)!==v))throw Error();
   if(active()){clear();message.textContent="Program added to this device. Earlier workout and nutrition records are unchanged.";}
  }catch{
   if(active()){clear();message.textContent="No matching new program could be verified. Review your device records before trying again.";}
  }finally{busy=false;buttons.forEach(b=>b.disabled=false);button.disabled=false;select.disabled=preview!==null;}
 };
}
function offerPull(source,ticket,program,keepBoth=false){
 const button=document.createElement("button");
 button.type="button";button.textContent=keepBoth?"Check for a missing entry after keeping both diaries":program?"Check for a session from another device · "+programs.get(program):"Check for a food entry from another device";
 results.append(button);
 const active=()=>ticket===generation&&deviceReview===source&&!document.hidden&&navigator.onLine;
 const fetcher=(...args)=>{if(!active())throw Error();return fetch(...args);};
 let preview=null;
 button.onclick=async()=>{
  if(busy||!active())return;
  busy=true;button.disabled=true;buttons.forEach(b=>b.disabled=true);
  try{
   const {inspectFixture,mutateFixture}=await import("/bfit/app/runtime/common-transaction.fixture.mjs");
   const {localNutritionOwner}=await import("/bfit/app/nutrition/local-device-namespace.mjs");
   const {decodeBundle,transition,encodeBundle,decision}=await import("/bfit/app/nutrition/nutrition-local-adapter.mjs");
   const scope=await readCustomerReceiptScope({fetcher});
   if(!scope||!active())throw Error();
   const outbox=createCustomerReceiptOutbox(scope);
   const observed=await inspectFixture(indexedDB);
   const owner=program?null:localNutritionOwner(observed).owner;
   const key=program??"bfit-nutrition-v1:"+owner;
   const raw=new Map(JSON.parse(source.raw).rows).get(key);
   if(observed.status!=="ready"||observed.snapshot.revision!==source.revision)throw Error();
   const current=program?JSON.parse(raw):decodeBundle(raw,owner);
   if(program?!Array.isArray(current.history)||JSON.stringify(current)!==raw:encodeBundle(current,owner)!==raw)throw Error();
   const mappedDigest=async bundle=>{
    const accountCopy=structuredClone(bundle);
    if(!program){accountCopy.owner=scope.subject;accountCopy.nutrition.owner=scope.subject;}
    const data=new TextEncoder().encode(JSON.stringify(accountCopy));
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
   };
   const beforeDigest=await mappedDigest(current);
   const stable=async()=>{
    if(!active()||await outbox.read()||!outbox.matchesScope(await readCustomerReceiptScope({fetcher}))||
       (await readDeviceSource()).raw!==source.raw||!active())throw Error();
   };
   await stable();
   if(!preview){
    const grant=await previewDevicePull({scope,beforeDigest,keepBoth,...program?{key,explicitTraining:true}:{explicitNutrition:true},fetcher});
    if(!grant)throw Error();
    await stable();
    preview={scope,grant};
    results.replaceChildren(button);
    button.textContent=keepBoth?"Keep both and append one missing entry":program?"Add one session to this device":"Add one food entry to this device";
    message.textContent=keepBoth?"Your saved entries match the verified account history. Append one missing food entry at the end without changing your local order. It will stay here after sign-out.":program?"One completed session matches "+programs.get(program)+". Adding it keeps earlier sessions and saves a local copy that stays here after sign-out.":"The next food entry matches your diary history. Adding it saves a local copy that stays on this device after sign-out. Existing entries will be kept.";
    return;
   }
   if(!outbox.matchesScope(preview.scope)||preview.grant.beforeDigest!==beforeDigest)throw Error();
   const entry=await receiveDeviceEntry({scope,grant:preview.grant,explicit:true,fetcher});
   if(!entry)throw Error();
   const command={type:"diary",action:{type:"add",entry}};
   if(program){
    if(entry.key!==key||typeof entry.raw!=="string"||preview.grant.key!==key)throw Error();
    const history=JSON.parse(entry.raw).history,last=history?.at(-1);
    if(!Array.isArray(history)||history.length!==current.history.length+1||
       JSON.stringify(history.slice(0,-1))!==JSON.stringify(current.history)||
       last?.pain!=="no"||last.changed!==false||last.recovery!=="ready")throw Error();
   }
   const next=program?JSON.parse(entry.raw):transition(current,owner,current.revision,command);
   if(await mappedDigest(next)!==preview.grant.afterDigest)throw Error();
   const expected=program?JSON.stringify(next):encodeBundle(next,owner);
   const decide=program?storage=>{storage.setItem(key,expected);return {ok:true};}:decision({owner,expectedBundleRevision:current.revision,command});
   await stable();
   cancelButton.hidden=true;
   const receiptId=crypto.randomUUID(),action=program?"workout:session":"nutrition:diary";
   const result=await mutateFixture(indexedDB,{expectedRevision:source.revision,allowStaleSafety:false,
    receipt:{id:receiptId,action},
    decide(storage){
     if(!active()||storage.getItem(key)!==raw)return {ok:false,quarantine:false,error:"Check records again"};
     return decide(storage);
    }});
   const after=await inspectFixture(indexedDB);
   if(!result?.ok||after.status!=="ready"||after.snapshot.revision!==source.revision+1)throw Error();
   const previous=new Map(JSON.parse(source.raw).rows),actual=new Map(after.snapshot.rows);
   const receiptKey="bfit-fixture-receipt:"+receiptId;
   // Success requires the exact committed native transaction, not just a
   // matching target blob. Preserve every unrelated row and the old receipts.
   if(actual.get(key)!==expected||actual.size!==previous.size+1||
      previous.has(receiptKey)||actual.get(receiptKey)!==JSON.stringify({id:receiptId,action,revision:source.revision+1})||
      [...previous].some(([k,v])=>k!==key&&actual.get(k)!==v))throw Error();
   if(active()){clear();message.textContent=program?"Session added to this device. Earlier sessions are unchanged.":"Food entry added to this device. Your earlier entries are unchanged.";}
  }catch{
   if(active()){clear();message.textContent=program?"No matching session could be verified. Compare both workout histories before saving.":"No matching update could be verified. Check both diaries before making another change.";}
  }finally{busy=false;buttons.forEach(b=>b.disabled=false);button.disabled=false;}
 };
}
function offerSave(source,ticket){
 const active=()=>generation===ticket&&deviceReview===source&&!document.hidden&&navigator.onLine;
 const consent=text=>{
  const label=document.createElement("label"),input=document.createElement("input");
  input.type="checkbox";label.append(input," "+text);results.append(label,document.createElement("br"));return input;
 };
 const notice=document.createElement("p");
 notice.textContent="Checking sends this device’s workout records, nutrition records and save history for private validation. Only the change you confirm will be saved to your account.";
 results.append(notice);
 const diary=consent("Only add the latest food entry to an existing account");
 diary.checked=!source.workouts;diary.disabled=!source.workouts;
 const family=consent("Only add a new workout program to an existing account");
 family.disabled=!source.workouts;
 const workout=consent("Only save a new session in an existing strength program");
 workout.disabled=!source.workouts;
 const training=consent("Include my workout records");
 const nutrition=consent("Include my nutrition records");
 const save=document.createElement("button");
 save.type="button";save.textContent="Check eligibility for first save";save.disabled=true;
 results.append(save);
 const update=()=>{save.disabled=busy||!training.checked||!nutrition.checked;};
 const mode=()=>{
  training.parentElement.lastChild.textContent=workout.checked?" Save one completed strength session":family.checked?" Add only the new workout program":diary.checked?" Keep account workouts unchanged":" Include my workout records";
  nutrition.parentElement.lastChild.textContent=family.checked||workout.checked?" Keep account nutrition unchanged":diary.checked?" Add only my latest food entry":" Include my nutrition records";
  save.textContent=workout.checked?"Check completed session":family.checked?"Check new program":diary.checked?"Check food entry":"Check eligibility for first save";
  training.checked=nutrition.checked=false;update();
 };
 const choices=[diary,family,workout];
 for(const choice of choices)choice.onchange=()=>{
  if(choice.checked)for(const other of choices)if(other!==choice)other.checked=false;
  mode();
 };
 mode();
 training.onchange=nutrition.onchange=update;
 let prepared=null;
 save.onclick=async()=>{
  if(busy||!active()||!training.checked||!nutrition.checked)return;
  busy=true;buttons.forEach(b=>b.disabled=true);workout.disabled=family.disabled=diary.disabled=training.disabled=nutrition.disabled=save.disabled=true;
  const fetcher=(...args)=>{if(!active())throw Error();return fetch(...args);};
  const readCurrent=async()=>{
   const latest=await readDeviceSource();
   if(!active()||latest.raw!==source.raw)throw Error();
   return latest;
  };
  let sending=false;
  try{
   const scope=await readCustomerReceiptScope({fetcher});
   if(!scope||!active())throw Error();
   const outbox=createCustomerReceiptOutbox(scope);
   if(await outbox.read())throw Error();
   await readCurrent();
   const options={scope,diary:diary.checked,family:family.checked,workout:workout.checked,explicitTraining:training.checked,explicitNutrition:nutrition.checked,fetcher};
   if(!prepared){
    const review=await requestMixedReview({...options,source});
    if(!review||!outbox.matchesScope(await readCustomerReceiptScope({fetcher})))throw Error();
    await readCurrent();
    prepared={scope,review};
    message.textContent=workout.checked?"Add one completed strength session to account revision "+review.baseRevision+"? Previous sessions and food records will stay unchanged.":family.checked?"Add one new program to account revision "+review.baseRevision+"? All existing records will stay unchanged.":diary.checked?"Keep both diaries’ entries? Add only the latest food entry to account revision "+review.baseRevision+". All existing records and their order will stay unchanged.":"Your signed-in account matches the review for device revision "+source.revision+". Save both groups together? Your local copy will stay on this device.";
    save.textContent=workout.checked?"Save completed session":family.checked?"Save new program":diary.checked?"Save food entry":"Save workouts and nutrition";
    return;
   }
   if(!outbox.matchesScope(prepared.scope))throw Error();
   sending=true;cancelButton.hidden=true;
   message.textContent="Saving and checking your account…";
   const result=await confirmMixedInitialLink({...options,outbox,review:prepared.review,readDeviceSource:readCurrent});
   if(result.status!=="receipt-reconciled")throw Error();
   if(active()){clear();message.textContent=workout.checked?"Session saved and verified. Your local copy is unchanged.":family.checked?"Workout program saved and verified. Your local copy is unchanged.":diary.checked?"Food entry saved and verified. Your local copy is unchanged.":"Workouts and nutrition saved and verified. Your local copy is unchanged.";}
  }catch{
   if(active()){
    clear();
    message.textContent=sending?"Save unverified. Use Verify interrupted save before trying again. Your local copy is unchanged.":"Save unavailable. Check your account and any interrupted save. Your local copy is unchanged.";
   }
  }finally{
   busy=false;buttons.forEach(b=>b.disabled=false);
   if(active())update();
  }
 };
}
async function review(action){
 if(action==="local")return reviewLocal();
 if(busy||document.hidden||!navigator.onLine)return;
 clear();
 const ticket=generation;
 const active=()=>generation===ticket&&!document.hidden&&navigator.onLine;
 const fetcher=(...args)=>{if(!active())throw Error("review closed");return fetch(...args);};
 busy=true;
 buttons.forEach(b=>b.disabled=true);
 message.textContent="Checking your account…";
 try{
  const readScope=()=>readCustomerReceiptScope({fetcher});
  const scope=await readScope();
  if(!scope||!active())throw Error();
  const outbox=createCustomerReceiptOutbox(scope);
  if(action==="export"){
   const [{replayWorkspace},{createWorkspaceOutbox}]=await Promise.all([import("../advanced-tracking/durable-workspace-replay.fixture.mjs"),import("../advanced-tracking/workspace-outbox.fixture.mjs")]);
   const adapter=await createAccountJournalTransport({scope,explicitTraining:true,replayWorkspace,fetcher});
   const journalOutbox=createWorkspaceOutbox({...adapter.scope,device:"fixture-browser"});
   if(await outbox.read()||await journalOutbox.read()||!active())throw Error();
   const archive=await adapter.exportCombined({explicitTraining:true,explicitNutrition:true,independent:true});
   if(await outbox.read()||await journalOutbox.read()||!outbox.matchesScope(await readScope())||!active())throw Error();
   const url=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:"application/json"}));
   try{const link=document.createElement("a");link.href=url;link.download="bfit-current-training-journal.json";results.append(link);link.click();link.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
   message.textContent="Confirmed training, nutrition and journal export prepared. Not all account data. Keep the file private.";
   return;
  }
  if(action==="journal"){
   if(await outbox.read())throw Error();
   return await openJournal(scope,fetcher,active,()=>ticket===generation&&!document.hidden);
  }
  let summary,records;
  if(action==="history"){
   const result=await readCurrentCustomerTraining({scope,explicit:true,fetcher});
   if(!result)throw Error();
   records=result;
   summary="Account revision "+result.revision+" contains "+result.workouts+" workout records and "+result.entries+" food diary entries. Your device records are unchanged.";
  }else{
   const pending=await outbox.read();
   if(!pending||!active())throw Error();
   let match;
   if(["mixed-initial-receipt","mixed-diary-receipt","mixed-family-receipt","mixed-workout-receipt"].includes(pending.intent.operation)){
    match=await recoverMixedInitialReceipt({outbox,scope,explicit:true,fetcher});
   }else{
    const receipt=await recoverCustomerReceipt({outbox,scope,readScope,fetcher});
    if(receipt.status!=="receipt-verified"||!active())throw Error();
    match=await reconcileCustomerReceipt({outbox,scope,explicit:true,fetcher});
   }
   if(match.status!=="receipt-reconciled")throw Error();
   summary="Your interrupted save matches the current account records. Nothing was sent again.";
  }
  if(!active()||!outbox.matchesScope(await readScope())||!active())throw Error();
  if(records)showRecords(records);
  message.textContent=summary;
 }catch{
  if(active())message.textContent="We couldn’t verify your account records. Keep your local copy and check again before saving.";
 }finally{
  busy=false;
  buttons.forEach(b=>b.disabled=false);
 }
}
for(const button of buttons)button.addEventListener("click",()=>review(button.dataset.action));

async function openJournal(scope,fetcher,active,visible){
 const [{createDurableClient},{replayWorkspace},{createWorkspaceOutbox}]=await Promise.all([
  import("../advanced-tracking/durable-workspace-client.fixture.mjs"),
  import("../advanced-tracking/durable-workspace-replay.fixture.mjs"),
  import("../advanced-tracking/workspace-outbox.fixture.mjs")
 ]);
 const adapter=await createAccountJournalTransport({scope,explicitTraining:true,replayWorkspace,fetcher});
 const outbox=createWorkspaceOutbox({...adapter.scope,device:"fixture-browser"});
 const client=createDurableClient({...adapter,outbox,newId:()=>"fixture-"+crypto.randomUUID()});
 const picker=root.querySelector("[data-journal-date]");
 const selected=picker.value||(await outbox.read())?.date;
 if(!selected){message.textContent="Choose a training date first.";return;}
 const element=(tag,label)=>{const n=document.createElement(tag);n.textContent=label;return n;};
 function control(label,fn,parent=results){
  const button=element("button",label);button.type="button";parent.append(button);
  button.onclick=async()=>{
   if(!active()||busy)return;
   busy=true;buttons.forEach(b=>b.disabled=true);button.disabled=true;
   try{
    if(await createCustomerReceiptOutbox(scope).read())throw Error();
    const result=await fn();
    if(active()&&result.status!=="invalid")render(result.status==="saved");
   }catch{if(active()){clear();message.textContent="Journal unavailable. Reopen the day before saving.";}}
   finally{busy=false;buttons.forEach(b=>b.disabled=false);button.disabled=false;}
  };
 }
 async function submitReviewed(type,fields,version){
  if(picker.value!==fields.date)throw Error();
  const command={id:"fixture-"+crypto.randomUUID(),epoch:1,type,expectedVersion:version,...fields};
  if(!await adapter.preview(command)){
   message.textContent="This change is not available for the reviewed session. Nothing was sent.";
   return {status:"invalid"};
  }
  return client.submit(type,fields,version);
 }
 function queueButton(parent,label,build,version){
  const button=element("button",label);button.type="button";button.dataset.queueJournal="";parent.append(button);
  button.onclick=async()=>{
   if(busy||!visible())return;
   busy=true;
   try{
    const command={id:"fixture-"+crypto.randomUUID(),epoch:1,expectedVersion:version,...build()};
    if(command.date!==picker.value||!adapter.previewLocal(command)){
     message.textContent="Check the entry before queuing it.";return;
    }
    if(await createCustomerReceiptOutbox(scope).read()||!visible())throw Error();
    await outbox.reserve(command.date,command);
    if(visible()){clear();message.textContent="Journal entry queued on this device. Reopen online to verify or send it.";}
   }catch{if(visible())message.textContent="Could not queue this entry. Check pending saves.";}
   finally{busy=false;}
  };
 }
 function render(saved=false){
  const {date,pending,snapshot:view,status}=client.state();
  results.replaceChildren();picker.value=date;
  if(pending){
   message.textContent="A journal save needs review. Your local entry is still here.";
   results.append(element("p",date+" · "+pending.command.type),element("pre",JSON.stringify(pending.command,null,2)));
   if(status==="conflict"){
    results.append(element("p","A different entry was saved first. Keep a copy of this pending entry before discarding it. Discard affects only the unsaved local entry, not your confirmed account records."));
    control("Discard pending entry and review account",async()=>{
     // A stale or revoked account cannot retire a device's pending command.
     // Read and replay the current day before the explicitly authorized clear.
     const fresh=await adapter.transport.read(date),stored=await outbox.read();
     const currentScope=await readCustomerReceiptScope({fetcher});
     if(!active()||!createCustomerReceiptOutbox(scope).matchesScope(currentScope)||
        fresh.status!=="fixture-workspace-report"||fresh.day?.date!==date||
        fresh.version<=pending.command.expectedVersion||stored?.conflict!==true||
        JSON.stringify(stored.command)!==JSON.stringify(pending.command))throw Error("Conflict needs review");
     return client.reviewConflict(true);
    });
   }else control("Verify or retry this exact entry",()=>client.retry());
   return;
  }
  if(!view?.day)throw Error();
  message.textContent=(saved?"Journal entry verified. ":"")+"Journal version "+view.version+" for "+date+".";
  const range=view.program?.plan;
  if(range){
   picker.min=range.start;picker.max=range.end;
   const move=offset=>new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10);
   if(date>range.start)control("Previous journal day",()=>client.read(move(-1)));
   if(date<range.end)control("Next journal day",()=>client.read(move(1)));
  }
  const download=element("button","Download verified journal (JSON)");
  download.type="button";results.append(download);
  download.onclick=async()=>{
   if(busy||!active()||client.state().pending)return;
   busy=true;download.disabled=true;buttons.forEach(b=>b.disabled=true);
   try{
    if(await outbox.read()||await createCustomerReceiptOutbox(scope).read())throw Error();
    const archive=await adapter.exportJournal({explicit:true});
    if(!active()||archive.version!==view.version||await outbox.read()||await createCustomerReceiptOutbox(scope).read()||
      !active())throw Error();
    const url=URL.createObjectURL(new Blob([JSON.stringify(archive,null,2)+"\n"],{type:"application/json"}));
    try{
     const link=document.createElement("a");link.href=url;link.download="bfit-account-journal.json";
     results.append(link);link.click();link.remove();
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    message.textContent="Journal export prepared. This file contains journal history only, not all account data. Keep the downloaded file private.";
   }catch{if(active())message.textContent="Journal export could not be verified. Reopen your journal and try again.";}
   finally{busy=false;download.disabled=false;buttons.forEach(b=>b.disabled=false);}
  };
  results.append(element("p","Journal download includes confirmed journal history only. It does not include other training records, nutrition, pending entries or account credentials."));
  const combined=element("button","Download training, nutrition and journal (JSON)");
  combined.type="button";results.append(combined);
  results.append(element("p","This separate download includes current confirmed account workout and nutrition records and journal history. It excludes pending entries, device-only records, credentials and other account information. By selecting Download, you request both training and nutrition records. Keep the file private."));
  combined.onclick=async()=>{
   if(busy||!active()||client.state().pending)return;
   busy=true;combined.disabled=true;buttons.forEach(b=>b.disabled=true);
   try{
    if(await outbox.read()||await createCustomerReceiptOutbox(scope).read())throw Error();
    const archive=await adapter.exportCombined({explicitTraining:true,explicitNutrition:true});
    if(!active()||archive.journal.version!==view.version||await outbox.read()||await createCustomerReceiptOutbox(scope).read()||!active())throw Error();
    const url=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:"application/json"}));
    try{
     const link=document.createElement("a");link.href=url;link.download="bfit-current-training-journal.json";
     results.append(link);link.click();link.remove();
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    message.textContent="Training, nutrition and journal export prepared. Keep the downloaded file private.";
   }catch{if(active())message.textContent="Combined export could not be verified. Reopen your journal and try again.";}
   finally{busy=false;combined.disabled=false;buttons.forEach(b=>b.disabled=false);}
  };
  const sessions=view.day.workout.sessions??[];
  if(!sessions.length){
   results.append(element("p",view.day.source?.saved?"No reviewed workout is assigned to this date.":"No workout is planned for this date."));
   return;
  }
  const paused=view.paused.includes(date);
  if(paused)results.append(element("p","Training is paused for this date. Review before resuming."));
  for(const s of sessions){
   results.append(element("h3",s.title),element("p",s.status.completedBouts+" of "+s.status.plannedBouts+" completed"));
   if(s.status.lifecycle==="closed"){
    results.append(element("p","Session closed: "+s.status.completion+"."));
   }else if(s.status.lifecycle==="scheduled"&&!paused){
    control("Start session · "+s.title,()=>submitReviewed("start",{date,sessionId:s.id},view.version));
   }
   if(!paused&&["scheduled","started"].includes(s.status.lifecycle)&&!view.drafts.some(d=>d.sessionId===s.id)){
    const outcomes=s.status.lifecycle==="scheduled"?["missed"]:["completed","partial","missed"];
    const attempts=s.lines.flatMap(l=>l.attempts);
    const allowed=outcomes.filter(completion=>completion==="completed"?s.status.completedBouts===s.status.plannedBouts:
     completion==="partial"?attempts.some(a=>["completed","partial","invalid"].includes(a.status)):
     attempts.every(a=>a.status==="skipped"));
    if(allowed.length){
     const group=element("fieldset","");
     group.append(element("legend","Close session · "+s.title));
     for(const completion of allowed)control("Close as "+completion,()=>submitReviewed("close",{date,sessionId:s.id,completion},view.version),group);
     if(allowed.includes("partial"))queueButton(group,"Queue partial close on this device",()=>({type:"close",date,sessionId:s.id,completion:"partial"}),view.version);
     results.append(group);
    }
   }
   for(const t of s.sequence){
    const line=s.lines.find(l=>l.id===t.lineId),prev=line.attempts.find(a=>a.bout===t.bout);
    const block=element("fieldset","");
    block.append(element("legend",line.raw+" · Bout "+t.bout));results.append(block);
    if(prev){block.append(element("p",prev.status+" · "+prev.metrics.map(m=>m.key.replaceAll("_"," ")+" "+m.value).join(", ")));continue;}
    if(view.paused.includes(date)||s.status.lifecycle!=="started"||view.drafts.some(d=>d.sessionId===s.id&&d.lineId===line.id&&d.bout===t.bout))continue;
    const inputs=new Map();
    for(const field of line.loggingFields){
     if(line.context.kind==="endurance"&&line.context.finalRecovery===false&&t.bout===line.bouts&&field.key==="rest")continue;
     const label=element("label",({reps:"Repetitions",load:"Load (kg)",strength_direct_set:"Qualifying strength set (0 or 1)"})[field.key]??field.key+" ("+field.unit+")");
     const input=document.createElement("input");input.type="number";input.step="any";input.inputMode="decimal";input.dataset.metric=field.key;
     label.append(input);block.append(label);inputs.set(field.key,input);
    }
    queueButton(block,"Queue bout "+t.bout+" on this device",()=>({
     type:"record",date,sessionId:s.id,lineId:line.id,bout:t.bout,status:"completed",
     values:Object.fromEntries([...inputs].filter(([,i])=>i.value.trim()).map(([k,i])=>[k,i.valueAsNumber])),correctionId:null
    }),view.version);
    control("Save completed bout "+t.bout+" to account",async()=>{
     if(picker.value!==date)throw Error();
     const values={};
     for(const [key,input] of inputs)if(input.value.trim())values[key]=input.valueAsNumber;
     const fields={date,sessionId:s.id,lineId:line.id,bout:t.bout,status:"completed",values,correctionId:null};
     const command={id:"fixture-"+crypto.randomUUID(),epoch:1,type:"record",expectedVersion:view.version,...fields};
     // The server repeats replay under the authenticated account before commit.
     if(!await adapter.preview(command)){
      message.textContent="Check your values before saving. Nothing was sent.";
      return {status:"invalid"};
     }
     return client.submit("record",fields,view.version);
    },block);
   }
  }
 }
 await client.read(selected);
 if(active())render();
}
root.querySelector("[data-journal-date]")?.addEventListener("change",clear);
