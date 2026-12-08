// Private rehearsal only. No active training, upload, deletion, or restore.
import {inspectFixture,validateFixtureSnapshot,stageQuarantinedFixture} from "../runtime/common-transaction.fixture.mjs";
import {reviewNativeSnapshot} from "./native-recovery-review.mjs";
const status=document.querySelector("#status"),summary=document.querySelector("#summary"),review=document.querySelector("#review"),stage=document.querySelector("#stage"),consent=document.querySelector("#consent");
const keys=new Set(["bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1"]);
const relevant=k=>/^bfit(?:[-.:_]|$)/i.test(k);
let prepared=null,busy=false,epoch=0;
function capture(){
 const scan=()=>{
  const n=localStorage.length,rows=[],seen=new Set();let size=0;
  if(!Number.isSafeInteger(n)||n>100000)throw Error("Storage unavailable");
  for(let i=0;i<n;i++){const k=localStorage.key(i);if(typeof k!=="string"||seen.has(k))throw Error("Storage changed");seen.add(k);
   if(relevant(k)){const v=localStorage.getItem(k);if(typeof v!=="string")throw Error("Storage changed");size+=k.length+v.length;if(size>8000000||rows.length>=10000)throw Error("Record limit");rows.push([k,v]);}}
  if(localStorage.length!==n)throw Error("Storage changed");
  return rows.sort(([a],[b])=>a.localeCompare(b));
 };
 const a=scan(),b=scan(),raw=JSON.stringify(a);if(raw!==JSON.stringify(b))throw Error("Storage changed");return {rows:a,raw};
}
async function fingerprint(raw){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,"0")).join("");}
function clear(message){prepared=null;consent.checked=false;consent.disabled=true;stage.disabled=true;summary.replaceChildren();status.textContent=message;}
function show(p){
 summary.replaceChildren();
 for(const g of p.native.guides){
  const row=document.createElement("li");
  const names={"first-push-up":"Push-Up","first-pull-up":"Pull-Up","first-pistol-squat":"Pistol Squat","first-5k":"5K"};
  row.textContent=names[g.guide]+": "+(g.status==="absent"?"No saved record found":g.historyCount===null?"Record reviewed":g.historyCount+" recorded sessions")+(g.safety==="held"?" · Safety pause retained":"")+(g.interrupted?" · Interrupted session needs review":"");
  summary.append(row);
 }
 const row=document.createElement("li");row.textContent=p.other+" other records stay on the website.";summary.append(row);
}
review.onclick=async()=>{
 if(busy)return;busy=true;review.disabled=true;clear("Checking existing records…");const current=++epoch;
 try{
  if((await inspectFixture(indexedDB)).status!=="missing")throw Error("Existing destination");
  const source=capture(),rows=source.rows.filter(([k])=>keys.has(k)||k.startsWith("bfit-safety-v1:"));
  if(!rows.length){clear("No training or safety records found. Nothing was copied.");return;}
  const snapshot=validateFixtureSnapshot({schema:1,revision:0,quarantined:true,rows}),native=reviewNativeSnapshot(snapshot);
  if(native.guides.some(g=>g.status==="native-invalid"||g.safety==="invalid")||native.attempt==="invalid")throw Error("Native review failed");
  const sha256=await fingerprint(source.raw);
  if(current!==epoch||capture().raw!==source.raw)throw Error("Source changed");
  prepared={source,sha256,snapshot,native,other:source.rows.length-rows.length};show(prepared);
  consent.disabled=false;status.textContent="Records reviewed. Confirm to stage a protected copy. Training remains unavailable in this rehearsal.";
 }catch{clear("Records need review. Existing records have not been replaced. Check again before proceeding.");}
 finally{busy=false;review.disabled=false;}
};
consent.onchange=()=>{stage.disabled=busy||!prepared||!consent.checked;};
stage.onclick=async()=>{
 if(busy||!prepared||!consent.checked)return;
 busy=true;review.disabled=true;stage.disabled=true;consent.disabled=true;
 const p=prepared,current=epoch;prepared=null;
 try{
  if(capture().raw!==p.source.raw)throw Error("Source changed");
  const snapshot=validateFixtureSnapshot({...p.snapshot,rows:[...p.snapshot.rows,["bfit-fixture-cutover-baseline-v1",JSON.stringify({version:1,sha256:p.sha256})]]});
  const r=await stageQuarantinedFixture(indexedDB,snapshot,{confirmed:true});
  const stored=await inspectFixture(indexedDB);
  if(r.status!=="staged-quarantined"||stored.status!=="quarantined")throw Error("Staging not confirmed");
  clear(current===epoch&&capture().raw===p.source.raw?"Protected copy staged. Your original records are unchanged. Training is not activated.":"Protected copy staged, but source records changed. Both copies require review; training is not activated.");
 }catch{clear("Staging could not be confirmed. Do not clear your original records. Review both copies before trying again.");}
 finally{busy=false;review.disabled=false;}
};
addEventListener("storage",e=>{if(e.storageArea===localStorage&&(e.key===null||typeof e.key==="string"&&relevant(e.key))){epoch++;clear("Website records changed. Check existing records again.");}});
