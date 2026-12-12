// Extend previously tested actual native controller transform; fictional loopback only.
import {transformPistolUI} from "./native-pistol-ui-transform.mjs";
export function transformRecoveryUI(native,options={}){
 let source=transformPistolUI(native,options);
 const rep=(a,b)=>{if(source.split(a).length!==2)throw Error("Recovery UI anchor "+a.slice(0,80));source=source.replace(a,b);};
 const a=source.indexOf("async function completeAction("),b=source.indexOf("async function install(",a);
 if(a<0||b<a)throw Error("Missing native commit boundary");
 source=source.slice(0,a)+`async function completeAction(action,run,success,routeTo){
 if(busy||(unavailable&&action.method!=="reportSafety")){say("Training actions unavailable; review and export your records.");return false;}
 busy=true;say("Saving — not yet confirmed.");
 // Safety reporting is independent of a pending routine action and never clears recovery.
 if(action.method==="reportSafety"){
  try{const r=await run(null);if(!r.ok)throw Error(r.error||"Concern not confirmed");await refresh();
   if(draft||unavailable){unavailable=true;blocked=true;say("Safety concern recorded. Training remains stopped; review the unfinished action.");return true;}
   if(routeTo)history.replaceState(null,"","#"+routeTo);render();say(success+" Saved on this device.");return true;
  }catch(e){holdFailure(e);say("Stop training. The safety report could not be confirmed. Follow healthcare advice.");return false;}finally{busy=false;}
 }
 pendingAction=action;
 try{
  draft=await recovery.prepare(action,revision);
  const result=await run(draft.id);
  if(!result.ok){holdFailure(result.error);return false;}
  await refresh();const evidence=await fixture.exportEvidence(true);
  if(recovery.classify(draft,evidence).status!=="committed-receipt")throw Error("Receipt unavailable");
  await recovery.acknowledge(draft,evidence,true);draft=null;pendingAction=null;
  if(routeTo)history.replaceState(null,"","#"+routeTo);render();say([success,"Saved on this device."].filter(Boolean).join(" "));return true;
 }catch(e){holdFailure(e);return false;}finally{busy=false;}
}
`+source.slice(b);
 rep('let revision=null,health={ok:false,blocked:true},pendingAction=null,unavailable=false;','let revision=null,health={ok:false,blocked:true},pendingAction=null,unavailable=false;\n const {createRecoveryFixture}=await import("/technical/native-reliability/pistol-action-recovery.fixture.mjs");const recovery=createRecoveryFixture(indexedDB);let draft=null;');
 rep('Save not confirmed. Your last confirmed record is kept. Stop practice and export the unconfirmed action separately before reopening.','Save outcome needs review. Stop practice. Reopen the confirmed record and review the unfinished action before doing anything again.');
 rep('()=>fixture.create(profile,revision)','id=>fixture.create(profile,revision,id)');
 rep('()=>fixture.act(method,args,revision)','id=>fixture.act(method,args,revision,id)');
 rep('()=>fixture.returnReferral(args,revision)','id=>fixture.returnReferral(args,revision,id)');
 rep('()=>fixture.returnBeforeEnrollment(args,revision)','id=>fixture.returnBeforeEnrollment(args,revision,id)');
 const c=source.indexOf("function backup(){"),d=source.indexOf("function references(){",c);
 if(c<0||d<c)throw Error("Missing recovery screen");
 source=source.slice(0,c)+`function backup(){title("Save or Restore Progress");add(root,p("Fictional diagnostic records only. No replay, restore or clinical return."));
 add(root,button("Export confirmed evidence",async()=>{const q=await fixture.exportEvidence(true);download(JSON.stringify(q),"bfit-fictional-confirmed.json");},true));
 if(draft||pendingAction)add(root,notice("Unfinished action — review required; not automatically counted as training."),button("Export unfinished action",()=>download(JSON.stringify({kind:"fictional-unconfirmed-action",draft,action:pendingAction}),"bfit-fictional-unconfirmed.json")));
 if(draft)add(root,button("Review saved receipt",async()=>{
   const evidence=await fixture.exportEvidence(true),r=recovery.classify(draft,evidence);
   if(r.status!=="committed-receipt"){say("No verified matching receipt. Keep the draft and confirmed records; do not replay this action.");return;}
   say("Matching committed receipt found. The action is already recorded; do not repeat it.");
   add(root,button("Acknowledge recorded action",async()=>{await refresh();const current=await fixture.exportEvidence(true);await recovery.acknowledge(draft,current,true);draft=null;pendingAction=null;unavailable=false;blocked=false;render();say("Recorded action reviewed. No action was replayed.");}));
 },true));
 if(unavailable){add(root,notice("Stop affected activity. Safety reporting remains available."));reportBox(root);}
}
`+source.slice(d);
 rep('if(busy||(unavailable&&!t.startsWith("Export")))return;','if(busy||(unavailable&&!t.startsWith("Export")&&!["Review saved receipt","Acknowledge recorded action","Stop and record safety concern"].includes(t)))return;');
 rep('try{await refresh();render();}catch(e){title("Fictional diagnostic setup");add(root,button("Initialize fictional records",async()=>{await fixture.initialize();await refresh();render();},true));}','try{draft=await recovery.read();if(draft){unavailable=true;blocked=true;pendingAction=draft.action;history.replaceState(null,"","#backup");}await refresh();render();if(draft)say("Unfinished action needs review. Do not repeat it.");}catch(e){if(draft){unavailable=true;blocked=true;history.replaceState(null,"","#backup");render();say("Confirmed records unavailable. Keep the unfinished action for review.");}else{title("Fictional diagnostic setup");add(root,button("Initialize fictional records",async()=>{await fixture.initialize();await refresh();render();},true));}}');
 return source;
}
