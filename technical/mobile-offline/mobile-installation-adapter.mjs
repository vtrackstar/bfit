// Reuse the reviewed diagnostic worker and manager. Build-only adapter.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {scope,entry,assets} from "../combined-qualification/fixtures/pwa-installation-contract.mjs";
const source="../combined-qualification/fixtures/";
// Pin the exact reviewed Git blob bytes; do not silently adapt a changed diagnostic worker.
const pin=(path,sha)=>{
 const b=readFileSync(new URL(source+path,import.meta.url));
 const actual=createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
 if(actual!==sha)throw Error("Source changed; re-review "+path);
 return b.toString("utf8");
};
// Require each build-time substitution to have one unambiguous source location.
function exact(s,from,to){if(s.split(from).length!==2)throw Error("Adapter source drift: "+from);return s.replace(from,to);}
export const managerPath=scope+"install/download.html";
export const workerPath=scope+"install-worker.js";
// The installation seam is inert until the user explicitly prepares an offline download.
export const registrationSource="// Offline preparation is explicit; no automatic worker registration or record changes.\n";
export function mobileManager({origin,cohort,loopback=false}){
 const url=new URL(origin);
 // Bind the generated worker to an approved origin; loopback HTTP is only for the explicit local test path.
 if(url.origin!==origin||!(url.protocol==="https:"||loopback&&url.protocol==="http:"&&url.hostname==="127.0.0.1"))throw Error("Unreviewed origin");
 if(cohort.releaseAdmission!==false||!Array.isArray(cohort.entries)||!Number.isSafeInteger(cohort.bytes)||cohort.bytes<=0)throw Error("Unreviewed cohort");
 // The cohort identity covers the ordered asset manifest; also reconcile its declared total bytes.
 const hash=createHash("sha256").update(JSON.stringify(cohort.entries)).digest("hex");
 if(hash!==cohort.id||cohort.entries.reduce((n,e)=>n+e.bytes,0)!==cohort.bytes)throw Error("Invalid cohort identity");
 // Adapt reviewed source at build time, not a retained generated release package.
 let w=pin("training-offline-worker-diagnostic.js","9bc98b4e295b0a5ea809532d942f79f5985ce9b3");
 w=exact(w,'new URL("/diagnostic-downloads.html",prefix).href','new URL("install/download.html",prefix).href');
 // Namespace the asset cache by cohort so an update does not overwrite another version's files.
 w=exact(w,'const name="bfit-training-diagnostic-"+COHORT.id;','const name="bfit-mobile-training-v1-"+COHORT.id;');
 w=exact(w,'const prefix=new URL(self.registration.scope),','const prefix=new URL(self.registration.scope);\nif(prefix.href!=='+JSON.stringify(origin+scope)+')throw Error("Unreviewed worker scope");\nconst ');
 // Repair only the current cohort, under an explicit request from its manager.
 w=exact(w,' if(data?.kind!=="bfit-diagnostic-download-status"||typeof data.verify!=="boolean")return;',` if(data?.kind==="bfit-mobile-repair"){
  if(repairing){port.postMessage({complete:false});port.close();return;}
  repairing=true;
  event.waitUntil((async()=>{
   let complete=false;
   try{
    if(self.registration.active?.scriptURL!==self.location.href||self.registration.installing||self.registration.waiting)throw Error("Update in progress");
    const c=await caches.open(name);
    for(const [url,e] of entries){
     let valid=false;try{await verified(await c.match(url),e);valid=true;}catch{}
     if(!valid){const r=await fetch(url,{cache:"no-store",credentials:"omit",redirect:"error"});await c.put(url,await verified(r,e));}
    }
    await checkComplete(c);complete=true;
   }catch{}finally{repairing=false;}
   port.postMessage({complete});port.close();
  })());return;
 }
 if(data?.kind!=="bfit-diagnostic-download-status"||typeof data.verify!=="boolean")return;`);
 w=exact(w,'let installingFresh=false,cancelRequested=false;','let installingFresh=false,cancelRequested=false,repairing=false;');
 w=exact(w,'<meta charset="utf-8"><title>BFit resource unavailable</title>','<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit resource unavailable</title>');
 w=exact(w,'Your saved training records have not been replaced.</p></main>','Your saved training records have not been replaced.</p><p><a href="'+managerPath+'">Check your download when connected</a></p></main>');
 let js=pin("offline-training-downloads-diagnostic.mjs","af7ae778c5b06e01559ccd61b03924f0aa1572e2");
 js=exact(js,'const scope="/bfit/app-rehearsal/",script=scope+"training-worker-diagnostic.js";','const scope='+JSON.stringify(scope)+',script=scope+"install-worker.js";');
 js=exact(js,'location.hostname!=="127.0.0.1"','location.origin!=='+JSON.stringify(origin));
 js=exact(js,'"/diagnostic-download-info.json"','scope+"install/download-info.json"');
 js=exact(js,'/^bfit-training-diagnostic-[a-f0-9]{64}$/','/^bfit-mobile-training-v1-[a-f0-9]{64}$/');
 // Use the reviewed scope and bypass the HTTP cache when checking the worker script.
 js=exact(js,'register(script,{scope})','register(script,{scope,updateViaCache:"none"})');
 js=exact(js,'await refresh();','await refresh({verify:true});');
 js=exact(js,'let busy=false,','const repair=document.getElementById("repair");\nlet busy=false,');
 js=exact(js,'function controls(){','function controls(){repair.disabled=busy||!available||!reg?.active||!!reg?.installing||!!reg?.waiting;');
 js=exact(js,'check.onclick=()=>run(()=>refresh({verify:true}));','check.onclick=()=>run(async()=>{status.textContent="Checking saved download…";open.hidden=true;await refresh({verify:true});});\nrepair.onclick=()=>run(async()=>{status.textContent="Checking and repairing downloaded files…";open.hidden=true;const result=await ask(reg.active,false,"bfit-mobile-repair");if(!result.complete)throw Error("Repair not verified");await refresh({verify:true});});');

 // Read-only count: names alone never establish completeness, age or safe removal.
 js=exact(js,'async function refresh({verify=false}={}){',`async function refresh({verify=false}={}){
 try{
  const names=(await caches.keys()).filter(n=>/^bfit-mobile-training-v1-[a-f0-9]{64}$/.test(n));
  el("versions").textContent=names.length+" training download cache"+(names.length===1?"":"s")+" found in this browser. This count can include incomplete or older versions. It does not indicate how much storage can safely be freed.";
 }catch{el("versions").textContent="Training download cache count unavailable.";}
 `);
 js=exact(js,'close all training tabs before reopening.','close all open BFit windows, including this page, before reopening.');
 // Preserve the pinned management page and apply only the explicitly reviewed build substitutions.
 let html=pin("offline-training-downloads-diagnostic.html","58e2b34144fbb78232bf51e948a28c725e7726e9");
 html=exact(html,'BFit Training · private test','BFit Training');
 html=exact(html,'<h1>Offline training downloads</h1>','<h1>Offline training downloads</h1><p>Prepare BFit before travelling or training somewhere without a connection.</p><p>First, download training while connected. When the download is verified, open BFit training and try it in airplane mode.</p><details><summary>Add BFit to your home screen</summary><ol><li>On iPhone, open BFit in Safari, use Share, then Add to Home Screen.</li><li>On Android, open BFit in Chrome and look for Install app or Add to Home screen in the browser menu.</li><li>Open BFit from its new icon while connected, then check or download your training files there. Your browser and installed app may keep separate records.</li></ol><p>Menu options vary by device. Adding the icon alone does not download training.</p></details>');
 html=exact(html,'<h2 id="size-title">Space needed</h2>','<h2 id="size-title">Space needed</h2><p>Training and educational guides are separate downloads. You can choose which educational guides to save.</p><p><a href="'+scope+'offline/pilot.html">Manage educational downloads</a></p>');
 html=exact(html,'Updates may temporarily need space for two versions. Keep your own backup. Browser storage can be cleared or evicted.','Updates may temporarily need space for two versions. Save a copy of your training records from More in BFit before clearing browser data or changing devices. A saved copy is not an automatic restore. Browser storage is not guaranteed to be permanent.');
 html=exact(html,'<p id="storage">Browser storage estimate not checked.</p>','<p id="storage">Browser storage estimate not checked.</p><p id="versions">Checking training download caches…</p><p>Downloaded application files are separate from personal training records. Do not clear website data to remove an old download.</p>');
 html=exact(html,'</head>','<style>summary{min-height:44px;padding:.5rem 0;cursor:pointer}button{min-height:44px;max-width:100%;white-space:normal}a{overflow-wrap:anywhere;display:block;min-height:44px;padding:.5rem 0;box-sizing:border-box}main{min-width:0;overflow-wrap:anywhere}section{min-width:0}button{overflow-wrap:anywhere}summary{overflow-wrap:anywhere}progress{max-width:100%}details{margin:1rem 0}summary:focus-visible{outline:2px solid currentColor;outline-offset:3px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation:none!important;transition:none!important}}</style></head>');

 html=exact(html,'<button id="check" disabled>Check saved download</button>','<button id="check" disabled>Check saved download</button> <button id="repair" disabled>Repair downloaded files</button><p>Repair replaces only missing or damaged application files when connected. It does not reset your training records.</p>');

 html=exact(html,'/bfit/app-rehearsal/app/index.html',entry);
 html=exact(html,'/diagnostic-downloads.mjs',scope+"install/download.mjs");
 html=exact(html,'This management page needs a connection. Saved training can be opened separately when disconnected.','Use this page while connected. After the download is verified, open BFit training and check that it works in airplane mode. <a href="'+entry+'">Back to BFit</a>.');
 // Emit the generated worker, manager and inventory together; none of these assets is a personal record backup.
 return new Map([
 ["install-worker.js",Buffer.from("const COHORT="+JSON.stringify({id:cohort.id,entries:cohort.entries})+";\n"+w)],
 ["install/download.html",Buffer.from(html)],
 ["install/download.mjs",Buffer.from(js)],
 ["install/download-info.json",Buffer.from(JSON.stringify({files:cohort.entries.length,bytes:cohort.bytes,releaseAdmission:false}))],
 ["install/register.mjs",Buffer.from(registrationSource)]
 ]);
}
export function mobileInstallationAssets(){
 const a=assets();a.delete("install-worker.js");a.set("install/register.mjs",Buffer.from(registrationSource));return a;
}
