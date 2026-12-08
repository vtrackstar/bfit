// Real service worker lifecycle on a loopback-only installation shell.
// No origin rebinding of actual authority, no live network or physical install claim.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {chromium,firefox,webkit} from "playwright";
import {assets,attachInstallation,scope,entry} from "../app-integration/pwa-installation-contract.mjs";
const files=assets(),mime=p=>p.endsWith(".png")?"image/png":p.endsWith(".webmanifest")?"application/manifest+json":/\.m?js$/.test(p)?"text/javascript":"text/html";
const shell=attachInstallation('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BFit installation rehearsal</title></head><body><h1>BFit Training</h1><p>Installation rehearsal only</p></body></html>');
let requests=0,disconnectEntry=false;
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://127.0.0.1");requests++;
 if(disconnectEntry&&u.pathname===entry){req.socket.destroy();return;}
 const body=u.pathname===entry?shell:u.pathname.startsWith(scope)?files.get(u.pathname.slice(scope.length)):null;
 res.writeHead(body?200:404,{"Content-Type":mime(u.pathname),"Cache-Control":"no-store","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"});
 res.end(body||"Not found");
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("PASS "+m);};
try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch();
  try{
   const ctx=await browser.newContext({viewport:{width:320,height:720},serviceWorkers:"allow"});
   const p=await ctx.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(origin+entry);await p.getByRole("heading",{name:"BFit Training"}).waitFor();
   await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.active);
   const sw=await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return {scope:r.scope,script:r.active.scriptURL};});
   ck(sw.scope===origin+scope&&sw.script===origin+scope+"install-worker.js",name+" exact installation worker scope");
   const m=await p.evaluate(async()=>{const u=document.querySelector('link[rel="manifest"]').href;return (await fetch(u)).json();});
   ck(m.display==="standalone"&&m.start_url===entry&&m.id===entry,name+" native manifest");
   for(const size of [180,192,512]){
    const d=await p.evaluate(async({scope,size})=>{const im=new Image();im.src=scope+"install/icon-"+size+".png";await im.decode();return [im.naturalWidth,im.naturalHeight];},{scope,size});
    ck(d[0]===size&&d[1]===size,name+" actual icon decode "+size);
   }
   await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   ck(await p.evaluate(()=>navigator.serviceWorker.controller.scriptURL)===sw.script,name+" worker controls next navigation");
   ck(await p.evaluate(async()=>(await caches.keys()).length===0&&localStorage.length===0&&sessionStorage.length===0),name+" no cached workouts or browser records");
   const before=requests;await p.reload();ck(requests>before,name+" online navigation still network-backed");
   // Inject an actual network failure at the loopback server. Normal navigation
   // avoids reload semantics and browser-specific offline-emulation differences.
   disconnectEntry=true;const offline=await p.goto(origin+entry+"?connection-check=1");await p.getByRole("heading",{name:"Connect to continue",exact:true}).waitFor();
   ck(offline.status()===503&&await p.getByRole("link",{name:"Try BFit again"}).isVisible(),name+" real offline navigation has safe reconnect fallback");
   ck(await p.evaluate(async()=>(await caches.keys()).length===0&&localStorage.length===0),name+" fallback no writes or cache");
   disconnectEntry=false;await p.getByRole("link",{name:"Try BFit again"}).click();await p.getByRole("heading",{name:"BFit Training"}).waitFor();
   ck(errors.length===0,name+" reconnect without uncaught errors");await ctx.close();
  }finally{await browser.close();}
 }
}finally{await new Promise(r=>server.close(r));}
console.log(JSON.stringify({checks,scope:"real loopback worker and manifest lifecycle, not native OS installation or production HTTPS",physicalInstallationVerified:false,releaseAdmission:false}));
