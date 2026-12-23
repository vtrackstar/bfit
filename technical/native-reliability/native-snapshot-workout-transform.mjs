// Exact native source transformation for the isolated final-workout submission path.
// Original programming/validation retained. No other training, return, import or award action admitted.
export function transformSnapshotUI(html,guide){
 const push=guide==="first-push-up";if(!push&&guide!=="first-pull-up")throw Error("Unknown source");
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
 const m=scripts.find(x=>x[1].includes(push?"let state=fresh(),page=":"let state=fresh(),storageOK="));if(!m)throw Error("Native controller absent");
 let c=m[1];
 const line=(prefix,next)=>{const a=c.split("\n").filter(l=>l.startsWith(prefix));if(a.length!==1)throw Error("Native line anchor "+prefix);c=c.replace(a[0],next);};
 const replace=(a,b)=>{if(c.split(a).length!==2)throw Error("Native anchor "+a.slice(0,80));c=c.replace(a,b);};
 const section=(a,b,next)=>{const i=c.indexOf(a),j=c.indexOf(b,i+1);if(i<0||j<i)throw Error("Native section "+a);c=c.slice(0,i)+next+"\n"+c.slice(j);};
 if(push){
  line("try{const raw=localStorage.getItem('bfit-first-pushup-v1')",`const rt=window.bfitSnapshotRuntime;let staged=null;
  storedRaw=rt.current.raw;state=JSON.parse(storedRaw);if(!validState(state))throw Error("Native record invalid");`);
 }else{
  line("let state=fresh(),storageOK=",`const rt=window.bfitSnapshotRuntime;let staged=null;
  let state=JSON.parse(rt.current.raw),storageOK=true,blockedRaw=null,storedRaw=rt.current.raw;if(!valid(state))throw Error("Native record invalid");`);
 }
 line("let sharedLedger=null;","let sharedLedger=null;");
 line("const sharedStatus=","const sharedStatus=()=>rt.current.safety;");
 line("function reportUncertainty(","function reportUncertainty(){return false;}");
 line("function resolveShared(","function resolveShared(){return false;}");
 line("function applySharedStop(","function applySharedStop(){}");
 line("function currentRecord(","function currentRecord(){return !rt.held&&!rt.current.safety.blocked&&blockedRaw===null;}");
 line("function save(","function save(){if(!staged)throw Error('Native action outside transaction');staged.raw=JSON.stringify(state);return true;}");
 const msg=c.split("\n").find(l=>l.startsWith("function msg("));if(!msg)throw Error("Message anchor");
 line("function msg(",msg.replace("function msg(s){","function msg(s){if(staged){staged.message=s;return;}"));
 line("function go(","function go(p){if(staged){staged.route=p;return;}if(p==='workout'||p==='progress')showDiagnostic(p);}");
 if(push){
  line("function autosaveWorkout(","function autosaveWorkout(){}");
  replace('type="button" onclick="if([\'yes\',\'unsure\'].includes($(\'logPain\').value))pausePressing(\'workout\',$(\'logPain\').value);else if(this.form.reportValidity()) logSession(event)">Save session','type="submit">Save session');
  line("function storageLabel(","function storageLabel(){$('storage').textContent='Confirmed records loaded. Current form entries are not committed until you save the session.';}");
  line("function showPainNotice(","function showPainNotice(){const answer=$('logPain')?.value;if(['yes','unsure'].includes(answer))void reportDiagnostic(answer);}");
  replace("$('logForm').onsubmit=logSession;$('logForm').oninput=autosaveWorkout;$('logForm').addEventListener('change',autosaveWorkout);","$('logForm').onsubmit=submitDiagnostic;");
  line("window.addEventListener?.('storage',","");
  line("window.addEventListener('popstate',","");
  line("setInterval(updateTimer,500);","startDiagnostic();$('scriptNotice').hidden=true;");
 }else{
  const branch=c.split("\n").find(l=>l.startsWith("if(f.id==='workout'){if(blockedRaw"));
  if(!branch)throw Error("Native workout branch absent");
  section("$('view').addEventListener('input',","function downloadFile(",`function runNativeWorkout(f,d){if(!currentRecord()||!f.reportValidity())return;if(f.dataset.draft)draftForm(f);\n${branch}\n}`);
  line("$('view').addEventListener('click',","");
  line("$('view').addEventListener('change',","");
  line("window.addEventListener?.('storage',","");
  line("window.addEventListener('hashchange',","startDiagnostic();");
 }
 // Functions are hoisted; initialization stays after all native declarations.
 c+=`
 function exportJSON(value,name){const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
 function syncConfirmed(){storedRaw=rt.current.raw;state=JSON.parse(storedRaw);}
 function reviewPanel(){
  const view=$('view');view.replaceChildren();const h=document.createElement('h2');h.textContent=rt.current.safety.blocked?'Training paused for safety':'Review your saved action';view.append(h);
  const p=document.createElement('p');p.textContent='Fictional diagnostic. Stop practice until records are reviewed. No action will be replayed.';view.append(p);
  const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.dataset.diagnostic='true';b.textContent=text;b.onclick=async()=>{try{await fn();}catch(e){msg('Records need review. '+e.message);}};view.append(b);};
  button('Export confirmed evidence',async()=>exportJSON(await rt.evidence(),'bfit-fictional-confirmed.json'));
  if(rt.draft){
   button('Export unfinished action',()=>exportJSON(rt.draft,'bfit-fictional-unconfirmed.json'));
   button('Review saved receipt',async()=>{const r=await rt.review();if(r.status!=='committed-receipt'){msg('No verified matching receipt. Keep the draft and do not replay it.');return;}msg('Matching committed receipt found. Do not repeat this action.');button('Acknowledge recorded action',async()=>{await rt.acknowledge();syncConfirmed();showDiagnostic('progress');msg('Recorded action reviewed. No action was replayed.');});});
  }
  button('Report safety uncertainty',()=>reportDiagnostic('unsure'));
 }
 function showDiagnostic(route){if(rt.held||rt.draft||rt.current.safety.blocked){reviewPanel();return;}history.replaceState(null,'','#'+route);${push?"page=route;":""}render();
  if(route==='workout'){const f=$('${push?"logForm":"workout"}');if(f)f.onsubmit=submitDiagnostic;}
 }
 function fields(f){return Array.from(f.elements).filter(x=>['INPUT','SELECT','TEXTAREA'].includes(x.tagName)).map(x=>[x.id||x.name,x.type,x.value,!!x.checked]);}
 async function reportDiagnostic(answer){
  rt.held=true;msg('Stop training now. Recording concern — not yet confirmed.');
  try{await rt.report(answer);syncConfirmed();reviewPanel();msg('Safety concern recorded. Training remains stopped.');}catch(e){reviewPanel();msg('Stop training. The safety report could not be confirmed. Follow healthcare advice.');}
 }
 async function submitDiagnostic(e){
  e.preventDefault();const f=e.target;if(f.id!=='${push?"logForm":"workout"}'||rt.busy||rt.held)return;
  const answer=${push?"$('logPain').value":"f.elements.pain.value"};
  if(['yes','unsure'].includes(answer)){await reportDiagnostic(answer);return;}
  if(answer!=='no'||!f.reportValidity())return;
  const action={method:'snapshot-workout',guide:rt.guide,fields:fields(f)};
  $('view').inert=true;msg('Saving — not yet confirmed.');
  try{
   await rt.commit({action,validate:${push?"validState":"valid"},decide:raw=>{
    if(JSON.stringify(fields(f))!==JSON.stringify(action.fields))return {ok:false,error:'Form changed'};
    const prior=state,old=storedRaw;state=JSON.parse(raw);storedRaw=raw;staged={};
    try{${push?"logSession({preventDefault(){}});":"runNativeWorkout(f,Object.fromEntries(new FormData(f)));"}return staged.raw&&staged.route==='progress'?{ok:true,raw:staged.raw,route:staged.route}:{ok:false,error:staged.message||'Native action not accepted'};}
    finally{state=prior;storedRaw=old;staged=null;}
   }});
   syncConfirmed();showDiagnostic('progress');msg('Session saved. Saved on this device.');
  }catch(e){console.warn('Fictional native commit needs review: '+e.message);msg('Save outcome needs review. Stop practice and reopen the confirmed record.');}
  finally{$('view').inert=false;}
 }
 function startDiagnostic(){
  document.addEventListener('click',e=>{const x=e.target.closest('button,a,input,label,select,textarea');if(!x)return;if(x.dataset.diagnostic==='true')return;
   const form=x.closest('#${push?"logForm":"workout"}');if(form&&(x.matches('input,label,select,textarea')||x.matches('button')&&x.textContent.trim()==='Save session'))return;
   e.preventDefault();e.stopImmediatePropagation();},true);
  document.addEventListener('submit',e=>{if(e.target.id!=='${push?"logForm":"workout"}'){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('change',e=>{if(!e.target.closest('#${push?"logForm":"workout"}'))return;${push?"":"if(e.target.name==='pain'&&e.target.checked&&['yes','unsure'].includes(e.target.value))void reportDiagnostic(e.target.value);"}});
  showDiagnostic(location.hash==='#progress'?'progress':'workout');
 }
 `;
 const loader=`<script type="module">import {createSnapshotRuntime} from "/technical/native-reliability/native-snapshot-workout-runtime.mjs";try{window.bfitSnapshotRuntime=await createSnapshotRuntime({idb:indexedDB,guide:${JSON.stringify(guide)},L:window.BFitSafetyLedger});const s=document.createElement("script");s.src="native-transaction-controller.js";document.body.append(s);}catch(e){document.getElementById("view").textContent="Confirmed records unavailable. Stop practice and review records.";}</script>`;
 return {html:html.replace(m[0],loader),controller:c};
}
