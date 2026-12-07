// Read-only shell over the same fictional authority as native guides.
import {initializeFixture,exportFixture} from "/technical/native-reliability/common-transaction.fixture.mjs";
const screen=document.getElementById("screen"),status=document.getElementById("status");
const routes=[
 ["first-push-up","Your First Push-Up","bfit-first-pushup-v1","setup"],
 ["first-pull-up","Your First Pull-Up","bfit-first-pullup-v1","setup"],
 ["first-pistol-squat","Your First Pistol Squat","bfit-first-pistol-squat-v1","workout"],
 ["first-5k","Your First 5K","bfit-first-5k-dev-v1",""]
];
let selected=location.hash==="#learn"?"Learn":"Today",evidence=null,unavailable=true,busy=false;
const reading=await fetch("reading-manifest.json").then(r=>{if(!r.ok)throw Error("Reading manifest unavailable");return r.json();}).catch(()=>[]);
const el=(tag,content)=>{const x=document.createElement(tag);if(content)x.textContent=content;return x;};
function card(title,description){const s=el("section");s.append(el("h2",title),el("p",description));screen.append(s);return s;}
function action(s,label,fn){const b=el("button",label);b.type="button";b.className="action";b.onclick=fn;s.append(b);return b;}
function routeLink(s,r){const a=el("a","Open "+r[1]);a.className="action";a.href="../milestones/"+r[0]+"/index.html"+(r[3]?"#"+r[3]:"");s.append(a);}
async function refresh(){try{evidence=await exportFixture(indexedDB,true);unavailable=evidence.snapshot.quarantined===true;}catch(e){evidence=null;unavailable=true;}draw();}
function map(){return new Map(evidence?.snapshot.rows||[]);}
function safety(id){const m=map();return BFitSafetyLedger.createStore({get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null}).inspect(id);}
function record(r){const raw=map().get(r[2]);if(!raw)return {summary:"No confirmed starting record",count:null};try{
 const x=JSON.parse(raw),s=r[0]==="first-5k"?x.state:x;
 if(r[0]==="first-pistol-squat")return {summary:"Native journal available — open guide to review",count:null};
 if(!s||r[0]!=="first-5k"&&!s.profile)return {summary:"Starting assessment not completed",count:0};
 if(r[0]==="first-5k"&&x.pending)return {summary:"Recovery check pending",count:s.history.length};
 if(r[0]==="first-5k"&&x.active)return {summary:"Saved workout — review timer before resuming",count:s.history.length};
 return {summary:"Native training record available",count:Array.isArray(s.history)?s.history.length:null};
 }catch{return {summary:"Record needs review",count:null};}}
function draw(){screen.replaceChildren(el("h1",selected));for(const b of document.querySelectorAll("[data-tab]")){if(b.dataset.tab===selected)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");}
 if(selected==="Learn"){const intro=card("Learning and exercise references","Read the public guides without activating their example workouts. Your training and safety records stay unchanged.");const download=el("a","Manage offline reading");download.className="action";download.href="../offline/pilot.html";intro.append(download);for(const r of reading){const s=card(r.title,"Pinned educational reference");const a=el("a","Read "+r.title);a.className="action";a.href="../"+r.path;s.append(a);}return;}
 if(unavailable){
  const s=card("Confirmed records unavailable","Do not replace or clear existing records. Initialize only this empty fictional diagnostic authority.");
  s.classList.add("warning");action(s,"Initialize fictional app records",async()=>{if(busy)return;busy=true;try{const response=await fetch("empty-records.json",{cache:"no-store"});if(!response.ok)throw Error("Seed unavailable");await initializeFixture(indexedDB,true,await response.json());status.textContent="Fictional records initialized.";}catch(e){status.textContent="Initialization refused. Existing or unavailable records require review.";}finally{busy=false;await refresh();}});return;
 }
 if(selected==="Today"||selected==="Train"){
  if(selected==="Today")card("Choose or review your training","Your native guide decides the next session. Opening a guide does not itself count practice or create a workout.");
  for(const r of routes){const q=safety(r[0]),rec=record(r),s=card(r[1],!q.ok?"Safety record needs review.":q.blocked?"Training paused — review the originating safety concern.":rec.summary);if(!q.ok||q.blocked)s.classList.add("warning");routeLink(s,r);}
  if(selected==="Train"){const s=card("Personalized training preview","Fictional delivery and workout logging only; no actual purchased plan access.");const a=el("a","Open personalized training preview");a.className="action";a.href="personalized.html";s.append(a);}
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
for(const b of document.querySelectorAll("[data-tab]"))b.onclick=()=>{selected=b.dataset.tab;void refresh();screen.focus();};
window.addEventListener("pageshow",()=>void refresh());await refresh();
