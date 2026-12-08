// Read-only shell over the same fictional authority as native guides.
import {initializeFixture,exportFixture,inspectShellFixture} from "/technical/native-reliability/common-transaction.fixture.mjs";
const screen=document.getElementById("screen"),status=document.getElementById("status");
const routes=[
 ["first-push-up","Your First Push-Up","bfit-first-pushup-v1","setup"],
 ["first-pull-up","Your First Pull-Up","bfit-first-pullup-v1","setup"],
 ["first-pistol-squat","Your First Pistol Squat","bfit-first-pistol-squat-v1","workout"],
 ["first-5k","Your First 5K","bfit-first-5k-dev-v1",""]
];
const lean=document.documentElement.dataset.bfitLaunch==="local-first";
const tabs=["Today","Train","Progress","Learn","More"];
const initialTab=()=>lean?(tabs.find(t=>"#"+t.toLowerCase()===location.hash)||"Today"):(location.hash==="#learn"?"Learn":"Today");
let selected=initialTab(),evidence=null,unavailable=true,storageState="unknown",busy=false,rows=new Map(),safetyKeys=[],reading=null,readingRequest=null,viewEpoch=0;
function loadReading(){if(readingRequest)return readingRequest;readingRequest=fetch("reading-manifest.json").then(r=>{if(!r.ok)throw Error("Reading manifest unavailable");return r.json();}).then(v=>{if(!Array.isArray(v))throw Error("Invalid reading manifest");reading=v;}).catch(()=>{reading=null;}).finally(()=>{readingRequest=null;});return readingRequest;}
if(!lean)await loadReading();
const el=(tag,content)=>{const x=document.createElement(tag);if(content)x.textContent=content;return x;};
function card(title,description){const s=el("section");s.append(el("h2",title),el("p",description));screen.append(s);return s;}
function action(s,label,fn,secondary=false){const b=el("button",label);b.type="button";b.className="action"+(secondary?" secondary-action":"");b.onclick=fn;s.append(b);return b;}
function downloadLocal(raw,name){const a=el("a"),u=URL.createObjectURL(new Blob([raw],{type:"application/json"}));a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function localOperation(s,label,fn,success,failure){const b=action(s,label,async()=>{if(b.disabled)return;const epoch=viewEpoch;b.disabled=true;status.textContent="Preparing your file…";try{const result=await fn();if(epoch!==viewEpoch)return;downloadLocal(result.raw,result.name);status.textContent=success;}catch{if(epoch===viewEpoch)status.textContent=failure;}finally{b.disabled=false;}});return b;}
function external(s,label,url){const a=el("a",label);a.className="action";a.href=url;a.referrerPolicy="no-referrer";a.rel="noreferrer";s.append(a);}
function routeLink(s,r){const a=el("a","Open "+r[1]);a.className="action";a.href="../milestones/"+r[0]+"/index.html"+(r[3]?"#"+r[3]:"");s.append(a);}
async function refresh({focus=false}={}){
 const epoch=++viewEpoch,tab=selected;
 const finish=()=>{if(epoch!==viewEpoch)return;screen.removeAttribute("aria-busy");draw();if(focus){screen.focus({preventScroll:true});window.scrollTo(0,0);}};
 if(lean){screen.setAttribute("aria-busy","true");markTab();}
 if(lean&&tab==="Learn"){evidence=null;rows=new Map();safetyKeys=[];if(reading===null){draw();await loadReading();}finish();return;}
 if(lean&&tab==="More"){evidence=null;rows=new Map();safetyKeys=[];finish();return;}
 if(lean){screen.replaceChildren(el("h1","Loading "+tab.toLowerCase()),el("p","Checking records on this device…"));}
 let next=null,failed=true;
 try{if(lean){const r=await inspectShellFixture(indexedDB);if(epoch!==viewEpoch)return;storageState=r.status;next=r.projection?{snapshot:r.projection}:null;failed=r.status!=="ready";}else{next=await exportFixture(indexedDB,true);failed=next.snapshot.quarantined===true;}}catch{if(epoch===viewEpoch)storageState="unavailable";}
 if(epoch!==viewEpoch)return;
 evidence=next;unavailable=failed;rows=new Map(evidence?.snapshot.rows||[]);safetyKeys=[...rows.keys()].filter(k=>k.startsWith(BFitSafetyLedger.PREFIX));finish();
}
function map(){return rows;}
function safety(id){const m=map();return BFitSafetyLedger.createStore({get length(){return safetyKeys.length},key:i=>safetyKeys[i]??null,getItem:k=>m.get(k)??null}).inspect(id);}
function record(r){const raw=map().get(r[2]);if(!raw)return {summary:"No confirmed starting record",count:null};try{
 const x=JSON.parse(raw),s=r[0]==="first-5k"?x.state:x;
 if(r[0]==="first-pistol-squat")return {summary:"Native journal available — open guide to review",count:null};
 if(!s||r[0]!=="first-5k"&&!s.profile)return {summary:"Starting assessment not completed",count:0};
 if(r[0]==="first-5k"&&x.pending)return {summary:"Recovery check pending",count:s.history.length};
 if(r[0]==="first-5k"&&x.active)return {summary:"Saved workout — review timer before resuming",count:s.history.length};
 return {summary:"Native training record available",count:Array.isArray(s.history)?s.history.length:null};
 }catch{return {summary:"Record needs review",count:null};}}
function markTab(){for(const b of document.querySelectorAll("[data-tab]")){if(b.dataset.tab===selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}}
function draw(){screen.replaceChildren(el("h1",selected));markTab();
 if(selected==="Learn"){const intro=card("Learning and exercise references","Read the public guides without activating their example workouts. Your training and safety records stay unchanged.");const download=el("a","Manage offline reading");download.className="action";download.href="../offline/pilot.html";intro.append(download);if(reading===null){intro.append(el("p",readingRequest||screen.getAttribute("aria-busy")==="true"?"Loading the reading list…":"The reading list is unavailable. Try again or visit the Training Hub."));if(lean){action(intro,"Try reading list again",()=>refresh(),true);external(intro,"Open Training Hub","https://vtrackstar.github.io/bfit/");}}for(const r of reading||[]){const s=card(r.title,"Pinned educational reference");const a=el("a","Read "+r.title);a.className="action";a.href="../"+r.path;s.append(a);}return;}
 if(lean&&selected==="More"){
  const services=card("Programs and coaching","Explore services, current prices and purchase options on the BFit storefront. Purchases, billing, intake and program delivery stay outside this app.");external(services,"Open BFit storefront","https://bfittraining.tiiny.site/");
  const hub=card("Training Hub and community","Browse public resources or join the BFit community.");external(hub,"Open Training Hub","https://vtrackstar.github.io/bfit/");external(hub,"Join BFit Discord","https://discord.gg/9yfqjvZPg");
  const data=card("Your device records","Your workout history stays in this browser. Clearing browser data or switching devices can remove access. No automatic upload.");
  const advanced=el("details"),summary=el("summary","More record options");advanced.append(summary);
  data.append(el("p","Evidence files may contain personal training notes and safety records. Keep them private; they are not encrypted by this export."));
  data.append(el("p","This file contains saved training records, not unfinished or unconfirmed actions. Finish or review any interrupted save on this device before relying on a copy. Keep your original file and browser records."),el("p","Clearing website data, changing browsers or losing this device may remove your saved history. A downloaded file is not an automatic cloud backup."));
  localOperation(data,"Create checked evidence file",async()=>{const {makeBackup}=await import("/technical/native-reliability/local-record-backup.fixture.mjs");return {raw:await makeBackup(indexedDB),name:"bfit-fictional-local-evidence-v1.json"};},"Checked local evidence download requested. Restore is not yet supported.","Could not create checked evidence. Existing records unchanged.");
  const label=el("label","Review a checked evidence file (no import) ");const file=el("input");file.type="file";file.accept=".json,application/json";label.append(file);data.append(label);
  file.onchange=async()=>{const epoch=viewEpoch,chosen=file.files?.[0];if(!chosen)return;file.disabled=true;try{const {reviewBackup,reviewNativeBackup}=await import("/technical/native-reliability/local-record-backup.fixture.mjs");const r=await reviewBackup(indexedDB,chosen),native=await reviewNativeBackup(indexedDB,chosen);if(epoch!==viewEpoch)return;status.textContent="Evidence revision "+r.revision+" · "+r.status+" · "+(native.disposition==="invalid-native-evidence"?"Some training records need review.":native.native.guides.filter(g=>g.status==="native-valid").length+" training records pass native checks.")+" No records changed. Restore and training authorization are unavailable.";}catch{if(epoch===viewEpoch)status.textContent="Evidence could not be verified. No records changed.";}finally{file.value="";file.disabled=false;}};
  action(advanced,"Check browser storage",async()=>{const epoch=viewEpoch;try{const {storageHealth}=await import("/technical/native-reliability/local-record-backup.fixture.mjs");const r=await storageHealth();if(epoch!==viewEpoch)return;status.textContent=(r.persistent===true?"Browser reports persistent storage.":r.persistent===false?"Browser reports storage may be evicted.":"Persistence status unavailable.")+" This is not a backup or guarantee.";}catch{if(epoch===viewEpoch)status.textContent="Browser storage status unavailable.";}});
  data.append(el("p","Reviewing a file does not import it or restore training access."),advanced);external(data,"Read BFit privacy notice","https://vtrackstar.github.io/bfit/policies/privacy/");return;
 }
 if(unavailable){
  const missing=lean&&storageState==="missing";
  const s=card(missing?"Start on this device":"Confirmed records unavailable",missing?"Choose training when you are ready. No account, payment or personal profile is required to set up local records.":"Do not replace or clear existing records. Initialize only this empty fictional diagnostic authority.");
  s.classList.add("warning");if(lean&&storageState!=="missing"){s.append(el("p","Storage needs review: "+storageState+". Existing records will not be replaced."));action(s,"Check records again",refresh);return;}if(lean)s.append(el("p","No records found in this browser. This could be a first visit or lost device data. Only start fresh if you intend to."));action(s,"Initialize fictional app records",async()=>{if(busy)return;busy=true;const epoch=viewEpoch;for(const b of s.querySelectorAll("button"))b.disabled=true;try{const response=await fetch("empty-records.json",{cache:"no-store"});if(!response.ok)throw Error("Seed unavailable");const seed=await response.json();if(lean&&epoch!==viewEpoch)return;await initializeFixture(indexedDB,true,seed);if(epoch===viewEpoch)status.textContent="Fictional records initialized.";}catch(e){if(epoch===viewEpoch)status.textContent="Initialization refused. Existing or unavailable records require review.";}finally{busy=false;if(!lean||epoch===viewEpoch)await refresh();}});if(lean){action(s,"Browse educational resources",()=>navigate("Learn"),true);action(s,"Review a previous evidence file",()=>navigate("More"),true);}return;
 }
 if(selected==="Today"||selected==="Train"){
  if(selected==="Today")card("Choose or review your training",lean?"No account required. Choose a guide and save records on this device. Opening a guide does not count a workout.":"Your native guide decides the next session. Opening a guide does not itself count practice or create a workout.");
  for(const r of routes){const q=safety(r[0]),rec=record(r),s=card(r[1],!q.ok?"Safety record needs review.":q.blocked?"Training paused — review the originating safety concern.":rec.summary);if(!q.ok||q.blocked)s.classList.add("warning");routeLink(s,r);}
  if(selected==="Train"&&lean){const s=card("Personalized programs","Browse current programs on the BFit storefront. Purchased workbooks remain in their existing private delivery process.");external(s,"Explore BFit programs","https://bfittraining.tiiny.site/");}
  if(selected==="Train"&&!lean){const s=card("Personalized training preview","Fictional delivery and workout logging only; no actual purchased plan access.");const a=el("a","Open personalized training preview");a.className="action";a.href="personalized.html";s.append(a);}
 }else if(selected==="Progress"){
  card("Confirmed training records","Recorded sessions are not necessarily completed workouts or milestones. Open each guide for its native progress view.");
  for(const r of routes){const rec=record(r);card(r[1],rec.count===null?rec.summary:rec.count+" recorded session"+(rec.count===1?"":"s")+" · "+rec.summary);}
 }else{
  const s=card("Your records","Export fictional confirmed evidence for review. This does not upload, restore or authorize training.");
  action(s,"Export confirmed evidence",async()=>{const e=await exportFixture(indexedDB,true),a=el("a");const u=URL.createObjectURL(new Blob([JSON.stringify(e)],{type:"application/json"}));a.href=u;a.download="bfit-fictional-app-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
  const v=card("Video review preview","Fictional review and coach queue only. No real footage, payments or messages.");const link=el("a","Open video review preview");link.className="action";link.href="video-review.html";v.append(link);
  const c=card("Individual coaching preview","Fictional check-ins and service allowances only.");const coaching=el("a","Open individual coaching preview");coaching.className="action";coaching.href="coaching.html";c.append(coaching);
  card("Paid programs and coaching","Not connected in this diagnostic. No purchases, private records, personal feedback or entitlement are implied.");
 }
}
function navigate(tab,{historyEntry=true}={}){if(!tabs.includes(tab))return;selected=tab;if(lean&&historyEntry&&location.hash!=="#"+tab.toLowerCase())history.pushState(null,"","#"+tab.toLowerCase());status.textContent="";return refresh({focus:true});}
for(const b of document.querySelectorAll("[data-tab]"))b.onclick=()=>{if(lean)void navigate(b.dataset.tab);else{selected=b.dataset.tab;void refresh();screen.focus();}};
if(lean){
 const skip=document.querySelector(".skip");if(skip)skip.addEventListener("click",e=>{e.preventDefault();screen.focus();});
 window.addEventListener("popstate",()=>{if(location.hash===""||tabs.some(t=>"#"+t.toLowerCase()===location.hash))void navigate(initialTab(),{historyEntry:false});});
}
window.addEventListener("pageshow",e=>{if(!lean||e.persisted)void refresh();});await refresh();
