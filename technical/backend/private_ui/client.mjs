// Local-only private UI. Recovery intent is owned by the server, never browser storage.
if(location.origin!=="https://127.0.0.1:8766")throw Error("Private fixture origin only");
const root=document.querySelector("#screen"),status=document.querySelector("#status");
const names={"session-count":"Recorded sessions","planned-session-count":"Planned sessions","training-minutes":"Training minutes"};
let ctx=null,current=null,preview=null,plan=null,pending=null,busy=false,blocked=false,knownRejected=false,retired=false;
const objectUrls=new Set();
function clearDownloads(){for(const u of objectUrls)URL.revokeObjectURL(u);objectUrls.clear();}
const say=t=>{if(!retired)status.textContent=t;};
const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
function section(title,desc){const s=el("section");s.append(el("h2",title));if(desc)s.append(el("p",desc));root.append(s);return s;}
function button(parent,label,fn){const b=el("button",label);b.type="button";b.disabled=busy;b.onclick=()=>void execute(fn);parent.append(b);return b;}
function tick(s,t){const l=el("label"),i=el("input");i.type="checkbox";l.append(i,document.createTextNode(t));s.append(l);return i;}
function fields(s,values){const d=el("dl");for(const [k,v] of Object.entries(values)){if(!Object.hasOwn(names,k))continue;d.append(el("dt",names[k]),el("dd",v===null?"Not recorded":String(v)));}s.append(d);}
async function request(path,body){
 if(retired||blocked)throw Error("Session unavailable");
 const options={credentials:"same-origin",cache:"no-store",redirect:"error",headers:{}};
 if(ctx)options.headers["X-BFit-UI-Scope"]=ctx.scope;
 if(body!==undefined){options.method="POST";Object.assign(options.headers,{"Content-Type":"application/json","X-BFit-CSRF":ctx.csrf});options.body=JSON.stringify(body);}
 const res=await fetch(path,options),data=await res.json();
 if(retired||blocked)throw Error("Session unavailable");
 if(data.environment!=="synthetic"||data.production_enabled!==false)throw Error("Unexpected environment");
 return {ok:res.ok,status:res.status,data};
}
function clearPrivate(){clearDownloads();ctx=null;current=null;preview=null;plan=null;pending=null;knownRejected=false;blocked=true;}
function invalidate(){clearPrivate();draw();say("Session unavailable. Private records hidden. Sign in again through the approved service.");}
async function refresh(){const r=await request("/v1/private/progress");if(r.status===401||r.status===404){invalidate();return false;}if(!r.ok)throw Error("Unavailable");current=r.data;return true;}
async function execute(fn){if(busy)return;busy=true;for(const b of root.querySelectorAll("button,input"))b.disabled=true;try{await fn();}catch{if(!blocked&&!retired){preview=null;plan=null;current=null;draw();say(pending?"Save outcome needs review. Do not repeat the request.":"Private records unavailable. Try reloading.");}}finally{busy=false;for(const b of root.querySelectorAll("button,input"))b.disabled=false;}}
function forget(){pending=null;knownRejected=false;}
async function loadRecovery(){
 const r=await request("/v1/private/progress/recovery");
 if(r.status===401||r.status===404){invalidate();return false;}
 if(!r.ok||!["recovery-open","recovery-none"].includes(r.data.status))throw Error("Recovery unavailable");
 if(r.data.status==="recovery-open"&&!/^fixture-[a-z0-9-]{1,62}$/.test(r.data.intent))throw Error("Invalid recovery");
 pending=r.data.status==="recovery-open"?r.data.intent:null;knownRejected=false;return true;
}
async function resolveRecovery(operation){
 say(operation==="verify"?"Checking the original receipt.":"Closing the uncommitted request if safe.");
 const r=await request("/v1/private/progress/recovery",{operation,intent:pending});
 if(r.status===401||r.status===404){invalidate();return;}
 if(!r.ok)throw Error("Recovery unavailable");
 if(r.data.status==="recovery-verified"){
  forget();preview=null;if(await refresh()){draw();say("Original receipt verified. No request repeated.");}
 }else if(r.data.status==="recovery-abandoned"&&operation==="abandon"){
  const rejected=knownRejected;forget();preview=null;if(await refresh()){draw();say(rejected?"Request reviewed. Prepare a fresh preview.":"Uncommitted request closed. Prepare a fresh preview.");}
 }else if(r.data.status==="recovery-unconfirmed"){
  draw();say(knownRejected?"Request rejected. No matching receipt found. Review before preparing a new preview.":"No matching receipt yet. Save outcome remains unknown; do not repeat.");
 }else throw Error("Unexpected recovery result");
}
const reconcile=()=>resolveRecovery("verify");
async function save(p){
 say("Checking save — not yet confirmed.");
 const id="fixture-"+crypto.randomUUID();
 pending=id;knownRejected=false;preview=null;draw();
 // No summary write before the server acknowledges an owner-scoped durable reservation.
 const reservation=await request("/v1/private/progress/recovery",{operation:"reserve",intent:id});
 if(reservation.status===401||reservation.status===404){invalidate();return;}
 if(reservation.status===409){if(await loadRecovery()){draw();say(pending?"Review the interrupted request.":"Request needs review. Prepare a fresh preview.");}return;}
 if(!reservation.ok||reservation.data.status!=="recovery-open"||reservation.data.intent!==id)throw Error("Unknown reservation");
 const r=await request("/v1/private/progress",{expected:p.expected,intent:id,sourceRevision:p.sourceRevision,selected:Object.keys(p.fields),confirmation:{fields:p.fields,recipient:"self-only",consent:true}});
 if(r.status===401||r.status===404){invalidate();return;}
 if(r.status===409){knownRejected=true;await reconcile();return;}
 if(!r.ok||!["fictional_summary_recorded","replay_noop"].includes(r.data.status))throw Error("Unknown save");
 await reconcile();
}
async function logout(){const r=await fetch("/v1/private/logout",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"X-BFit-CSRF":ctx.csrf}});if(!r.ok)throw Error("Logout unconfirmed");invalidate();}
async function downloadExample(){
 if(!plan||!ctx||blocked||retired)throw Error("Plan reference required");
 const expected=plan,scope=ctx.scope;
 say("Verifying the example file.");
 const r=await fetch("/v1/private/plan-artifact/"+encodeURIComponent(ctx.order),{credentials:"same-origin",cache:"no-store",redirect:"error",headers:{"X-BFit-UI-Scope":scope}});
 if(retired||blocked)return;
 if(r.status===401){invalidate();return;}
 if(!r.ok){plan=null;draw();say("File access needs review. Nothing downloaded.");return;}
 const hash=r.headers.get("X-BFit-Artifact-SHA256"),length=Number(r.headers.get("Content-Length"));
 if(r.headers.get("X-BFit-Environment")!=="synthetic"||r.headers.get("X-BFit-Release-Admission")!=="false"||r.headers.get("Content-Type")!=="application/octet-stream"||!(/^[a-f0-9]{64}$/).test(hash||"")||!Number.isInteger(length)||length<1||length>8192)throw Error("Unexpected artifact");
 const reader=r.body?.getReader();if(!reader)throw Error("Artifact stream unavailable");
 const chunks=[];let n=0;
 try{while(true){const part=await reader.read();if(part.done)break;n+=part.value.length;if(n>8192||n>length)throw Error("Artifact size");chunks.push(part.value);}}finally{await reader.cancel().catch(()=>{});}
 if(n!==length)throw Error("Artifact size");
 const bytes=new Uint8Array(n);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 const doc=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 const canonical=o=>JSON.stringify(Object.entries(o).sort(([a],[b])=>a.localeCompare(b)));
 if(digest!==hash||Object.keys(doc).sort().join(",")!=="environment,kind,reference,releaseAdmission,snapshotHash,trainingAuthorized"||doc.environment!=="synthetic"||doc.kind!=="delivery-proof"||doc.trainingAuthorized!==false||doc.releaseAdmission!==false||doc.snapshotHash!==expected.snapshotHash||canonical(doc.reference)!==canonical(expected.reference))throw Error("Artifact evidence mismatch");
 const check=await request("/v1/private/ui-context");
 if(!check.ok||check.data.scope!==scope){invalidate();return;}
 if(retired||blocked||ctx.scope!==scope||plan!==expected)return;
 const url=URL.createObjectURL(new Blob([bytes],{type:"application/json"}));objectUrls.add(url);
 const link=el("a");link.href=url;link.download="bfit-fictional-delivery-proof.json";root.append(link);link.click();link.remove();
 setTimeout(()=>{URL.revokeObjectURL(url);objectUrls.delete(url);},1000);
 say("Example evidence download requested. No training plan activated.");
}
function draw(){
 if(retired)return;
 root.replaceChildren();
 if(!ctx||blocked){section("Session unavailable","No private information is displayed.");return;}
 if(pending){const s=section("Review interrupted request","Only the original receipt can confirm this request. No automatic retries.");button(s,"Check original receipt",reconcile);
  if(knownRejected)button(s,"Review rejected request",()=>resolveRecovery("abandon"));
  else {const approved=tick(s,"I want to close this request only if nothing was saved.");button(s,"Close uncommitted request",async()=>{if(!approved.checked){say("Confirm before closing the request.");return;}await resolveRecovery("abandon");});}
  button(s,"Log out of fictional account",logout);return;}
 const s=section("Personal progress","Only you can access these selected summary fields. No automatic synchronization.");
 if(current?.status==="fictional_summary"){s.append(el("p","Saved summary revision "+current.revision));fields(s,current.fields);}else if(current?.status==="no_summary")s.append(el("p","No saved summary yet."));else s.append(el("p","Saved summary unavailable."));
 const pick=section("Choose what to synchronize","Choose the summary fields to include.");const opts=Object.entries(names).map(([k,n])=>[k,tick(pick,n)]);
 button(pick,"Preview selected fields",async()=>{preview=null;plan=null;say("Preparing preview.");const selected=opts.filter(([,i])=>i.checked).map(([k])=>k);if(!selected.length){say("Select at least one field.");return;}const r=await request("/v1/private/progress/preview",{selected});if(r.status===401||r.status===404){invalidate();return;}if(!r.ok||r.data.status!=="fictional-preview")throw Error("Preview unavailable");preview=r.data;draw();say("Preview only. Nothing saved.");});
 if(preview){const p=preview,ps=section("Confirm selected fields","These fields are saved for your account only.");fields(ps,p.fields);const consent=tick(ps,"I approve saving these exact fields for myself.");button(ps,"Save personal summary",async()=>{if(!consent.checked){say("Confirm the exact fields before saving.");return;}await save(p);});button(ps,"Cancel preview",async()=>{preview=null;draw();say("Preview cancelled. Nothing saved.");});}
 const pl=section("Personalized plan access","Check the example order and its fictional delivery evidence. No actual training prescription is available.");
 button(pl,"Check plan access",async()=>{plan=null;say("Checking access.");const r=await request("/v1/private/plan-metadata/"+encodeURIComponent(ctx.order));if(r.status===401){invalidate();return;}if(!r.ok||r.data.status!=="fictional-reference-eligible"||r.data.deliveryEnabled!==false||r.data.releaseAdmission!==false){draw();say("Plan access needs review.");return;}plan=r.data;draw();say("Example plan reference verified. No plan activated.");});
 if(plan){pl.append(el("p","Plan reference verified"),el("p","Revision: "+plan.reference.revision),el("p","The example file is evidence only, not a training plan."));button(pl,"Download example evidence",downloadExample);}
 button(root,"Log out of fictional account",logout);
}
// On navigation, permanently retire this document; late fetches cannot redraw private DOM.
window.addEventListener("pagehide",()=>{retired=true;clearPrivate();root.replaceChildren();status.textContent="";});
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
window.addEventListener("focus",async()=>{
 if(!ctx||blocked||retired)return;
 try{const r=await request("/v1/private/ui-context");if(!r.ok||r.data.scope!==ctx.scope)invalidate();}
 catch{if(!retired&&!blocked)invalidate();}
});
try{
 const r=await request("/v1/private/ui-context");
 if(!r.ok){invalidate();}else{if(!/^[a-f0-9]{64}$/.test(r.data.scope||""))throw Error("Invalid session binding");ctx=r.data;if(await loadRecovery()&&await refresh()){draw();say(pending?"Review the interrupted request.":"Private fictional records loaded.");}}
}catch{if(!retired&&!blocked){clearPrivate();draw();say("Private records unavailable.");}}
