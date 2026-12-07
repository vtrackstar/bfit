// Local-only private UI. A pending marker is an opaque fictional intent, never a workout or credential.
if(location.origin!=="https://127.0.0.1:8766")throw Error("Private fixture origin only");
const root=document.querySelector("#screen"),status=document.querySelector("#status");
const names={"session-count":"Recorded sessions","planned-session-count":"Planned sessions","training-minutes":"Training minutes"};
const marker="bfit-fixture-progress-pending-v1";
let ctx=null,current=null,preview=null,plan=null,pending=null,busy=false,blocked=false,knownRejected=false;
const say=t=>status.textContent=t;
const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
function section(title,desc){const s=el("section");s.append(el("h2",title));if(desc)s.append(el("p",desc));root.append(s);return s;}
function button(parent,label,fn){const b=el("button",label);b.type="button";b.disabled=busy;b.onclick=()=>void execute(fn);parent.append(b);return b;}
function tick(s,t){const l=el("label"),i=el("input");i.type="checkbox";l.append(i,document.createTextNode(t));s.append(l);return i;}
function fields(s,values){const d=el("dl");for(const [k,v] of Object.entries(values)){if(!Object.hasOwn(names,k))continue;d.append(el("dt",names[k]),el("dd",v===null?"Not recorded":String(v)));}s.append(d);}
async function request(path,body){
 const options={credentials:"same-origin",cache:"no-store",redirect:"error"};
 if(body!==undefined){options.method="POST";options.headers={"Content-Type":"application/json","X-BFit-CSRF":ctx.csrf};options.body=JSON.stringify(body);}
 const res=await fetch(path,options),data=await res.json();
 if(data.environment!=="synthetic"||data.production_enabled!==false)throw Error("Unexpected environment");
 return {ok:res.ok,status:res.status,data};
}
function clearPrivate(){ctx=null;current=null;preview=null;plan=null;blocked=true;}
function invalidate(){clearPrivate();draw();say("Session unavailable. Private records hidden. Sign in again through the approved service.");}
async function refresh(){const r=await request("/v1/private/progress");if(r.status===401||r.status===404){invalidate();return false;}if(!r.ok)throw Error("Unavailable");current=r.data;return true;}
async function execute(fn){if(busy)return;busy=true;for(const b of root.querySelectorAll("button,input"))b.disabled=true;try{await fn();}catch{preview=null;plan=null;current=null;draw();say(pending?"Save outcome needs review. Do not repeat the request.":"Private records unavailable. Try reloading.");}finally{busy=false;for(const b of root.querySelectorAll("button,input"))b.disabled=false;}}
function forget(){sessionStorage.removeItem(marker);pending=null;knownRejected=false;}
async function reconcile(){
 say("Checking the original receipt.");
 const r=await request("/v1/private/progress/receipt",{intent:pending});
 if(r.status===401||r.status===404){invalidate();return;}
 if(!r.ok)throw Error("Receipt unavailable");
 if(r.data.status==="fictional-receipt-recorded"&&r.data.committed===true){
  forget();preview=null;if(await refresh()){draw();say("Original receipt verified. No request repeated.");}
 }else{draw();say(knownRejected?"Request rejected. No matching receipt found. Review before preparing a new preview.":"No matching receipt yet. Save outcome remains unknown; do not repeat.");}
}
async function save(p){
 say("Checking save — not yet confirmed.");
 // A blocked/failed storage operation must stop BEFORE the request.
 const id="fixture-"+crypto.randomUUID();
 sessionStorage.setItem(marker,id);pending=id;knownRejected=false;preview=null;draw();
 const r=await request("/v1/private/progress",{expected:p.expected,intent:id,sourceRevision:p.sourceRevision,selected:Object.keys(p.fields),confirmation:{fields:p.fields,recipient:"self-only",consent:true}});
 if(r.status===401||r.status===404){invalidate();return;}
 if(r.status===409){knownRejected=true;await reconcile();return;}
 if(!r.ok||!["fictional_summary_recorded","replay_noop"].includes(r.data.status))throw Error("Unknown save");
 await reconcile();
}
async function logout(){const r=await fetch("/v1/private/logout",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"X-BFit-CSRF":ctx.csrf}});if(!r.ok)throw Error("Logout unconfirmed");invalidate();}
function draw(){
 root.replaceChildren();
 if(!ctx||blocked){section("Session unavailable","No private information is displayed.");return;}
 if(pending){const s=section("Review interrupted request","Only the original receipt can confirm this request. No automatic retries.");button(s,"Check original receipt",reconcile);
  if(knownRejected)button(s,"Review rejected request",async()=>{const r=await request("/v1/private/progress/receipt",{intent:pending});if(!r.ok||r.data.status!=="receipt-unavailable"){await reconcile();return;}forget();preview=null;if(await refresh()){draw();say("Request reviewed. Prepare a fresh preview.");}});
  button(s,"Log out of fictional account",logout);return;}
 const s=section("Personal progress","Only you can access these selected summary fields. No automatic synchronization.");
 if(current?.status==="fictional_summary"){s.append(el("p","Saved summary revision "+current.revision));fields(s,current.fields);}else if(current?.status==="no_summary")s.append(el("p","No saved summary yet."));else s.append(el("p","Saved summary unavailable."));
 const pick=section("Choose what to synchronize","Choose the summary fields to include.");const opts=Object.entries(names).map(([k,n])=>[k,tick(pick,n)]);
 button(pick,"Preview selected fields",async()=>{preview=null;plan=null;say("Preparing preview.");const selected=opts.filter(([,i])=>i.checked).map(([k])=>k);if(!selected.length){say("Select at least one field.");return;}const r=await request("/v1/private/progress/preview",{selected});if(r.status===401||r.status===404){invalidate();return;}if(!r.ok||r.data.status!=="fictional-preview")throw Error("Preview unavailable");preview=r.data;draw();say("Preview only. Nothing saved.");});
 if(preview){const p=preview,ps=section("Confirm selected fields","These fields are saved for your account only.");fields(ps,p.fields);const consent=tick(ps,"I approve saving these exact fields for myself.");button(ps,"Save personal summary",async()=>{if(!consent.checked){say("Confirm the exact fields before saving.");return;}await save(p);});button(ps,"Cancel preview",async()=>{preview=null;draw();say("Preview cancelled. Nothing saved.");});}
 const pl=section("Personalized plan access","Check the example order's eligibility. No actual plan file is available.");
 button(pl,"Check plan access",async()=>{plan=null;say("Checking access.");const r=await request("/v1/private/plan-metadata/"+encodeURIComponent(ctx.order));if(r.status===401){invalidate();return;}if(!r.ok||r.data.status!=="fictional-reference-eligible"||r.data.deliveryEnabled!==false||r.data.releaseAdmission!==false){draw();say("Plan access needs review.");return;}plan=r.data;draw();say("Example plan reference verified. No plan activated.");});
 if(plan){pl.append(el("p","Plan reference verified"),el("p","Revision: "+plan.reference.revision),el("p","Download and activation are not available in this preview."));}
 button(root,"Log out of fictional account",logout);
}
try{
 const r=await request("/v1/private/ui-context");
 if(!r.ok){invalidate();}else{ctx=r.data;const saved=sessionStorage.getItem(marker);if(saved!==null&&!/^fixture-[a-z0-9-]{1,62}$/.test(saved))throw Error("Invalid recovery marker");pending=saved;if(await refresh()){draw();say(pending?"Review the interrupted request.":"Private fictional records loaded.");}}
}catch{clearPrivate();draw();say("Private records unavailable.");}
// Never retain private DOM on a page restored from browser history.
window.addEventListener("pagehide",()=>{root.replaceChildren();status.textContent="";});
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
