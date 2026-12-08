// Isolated actual manager + real worker with a full sealed asset cohort.
// Does not execute native training or simulate real storage pressure.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {chromium,firefox,webkit} from "playwright";
const read=p=>readFileSync(new URL(p,import.meta.url)),hash=b=>createHash("sha256").update(b).digest("hex"),prefix="/bfit/app-rehearsal/";
const root="consolidated-app-audit",raw=readFileSync(join(root,"app/package-inventory.json")),review=JSON.parse(readFileSync("offline-training-closure-review.json"));
assert.equal(review.inventorySha256,hash(raw));assert.equal(review.releaseAdmission,false);
const assets=new Map(review.candidateFiles.map(e=>{const b=readFileSync(join(root,e.path));assert.equal(hash(b),e.sha256);return [e.path,b];}));assert(assets.size>2);
const lastPath=[...assets.keys()].at(-1);
const entries=[...assets].map(([path,b])=>({path,bytes:b.length,sha256:hash(b)})),cohort={id:hash(JSON.stringify(entries)),entries},cacheName="bfit-training-diagnostic-"+cohort.id;
const worker="const COHORT="+JSON.stringify(cohort)+";\n"+read("./training-offline-worker-diagnostic.js");
let slow=false,requested=0;const timers=new Set();
const server=createServer((q,r)=>{
 const u=new URL(q.url,"http://127.0.0.1");r.setHeader("Cache-Control","no-store");
 if(q.method!=="GET"||u.search){r.writeHead(404);r.end();return;}
 if(u.pathname==="/diagnostic-downloads.html"){r.setHeader("Content-Type","text/html");r.end(read("./offline-training-downloads-diagnostic.html"));return;}
 if(u.pathname==="/diagnostic-downloads.mjs"){r.setHeader("Content-Type","text/javascript");r.end(read("./offline-training-downloads-diagnostic.mjs"));return;}
 if(u.pathname==="/diagnostic-download-info.json"){r.setHeader("Content-Type","application/json");r.end(JSON.stringify({files:entries.length,bytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false}));return;}
 if(u.pathname===prefix+"training-worker-diagnostic.js"){r.setHeader("Content-Type","text/javascript");r.end(worker);return;}
 const path=u.pathname.startsWith(prefix)?u.pathname.slice(prefix.length):null,b=assets.get(path);
 if(!b){r.writeHead(404);r.end();return;}
 r.setHeader("Content-Type",path.endsWith(".html")?"text/html":/\.m?js$/.test(path)?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".json")?"application/json":"application/octet-stream");
 if(path===lastPath){requested++;if(slow){const timer=setTimeout(()=>{timers.delete(timer);if(!r.destroyed)r.end(b);},15000);timers.add(timer);r.on("close",()=>{clearTimeout(timer);timers.delete(timer);});return;}}
 r.end(b);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
let checks=0;const ck=(v,m)=>{assert(v,m);checks++;console.log("CANCEL-CHECK "+checks+" "+m);};
try{
 for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
  const browser=await type.launch();try{
   const ctx=await browser.newContext({viewport:{width:320,height:740}}),p=await ctx.newPage();await p.goto(origin+"/diagnostic-downloads.html");
   const dl=p.getByRole("button",{name:"Download training",exact:true}),cancel=p.getByRole("button",{name:"Cancel download",exact:true});
   await p.getByRole("status").filter({hasText:"Training is not downloaded on this device."}).waitFor();
   ck(await dl.isEnabled(),engine+" explicitly offered download");
   slow=true;requested=0;await dl.click();await cancel.waitFor();
   // Wait for proof of an incomplete install, not an early button race.
   await p.waitForFunction(async ({name,count})=>await caches.has(name)&&(await(await caches.open(name)).keys()).length===count,{name:cacheName,count:entries.length-1},{timeout:20000});
   for(let i=0;i<100&&requested===0;i++)await new Promise(r=>setTimeout(r,50));
   ck(requested>0&&await cancel.isEnabled(),engine+" actual delayed last asset and cancellation available");
   await cancel.click();
   try{await p.getByRole("status").filter({hasText:"Download cancelled. No verified training download was installed."}).waitFor({timeout:50000});}
   catch(e){const state=await p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration("/bfit/app-rehearsal/");return {status:document.getElementById("status").textContent,caches:await caches.keys(),active:reg?.active?.state??null,installing:reg?.installing?.state??null,waiting:reg?.waiting?.state??null};});throw Error(engine+" cancellation not confirmed "+JSON.stringify(state),{cause:e});}
   ck(await p.evaluate(async n=>{const reg=await navigator.serviceWorker.getRegistration("/bfit/app-rehearsal/");return !await caches.has(n)&&!reg?.active&&!reg?.installing&&!reg?.waiting;},cacheName),engine+" only incomplete candidate removed");
   slow=false;ck(await dl.isEnabled(),engine+" explicit retry available");
   await dl.click();await p.getByRole("status").filter({hasText:"Saved download verified."}).waitFor();
   ck(await p.evaluate(async ({name,count})=>(await(await caches.open(name)).keys()).length===count,{name:cacheName,count:entries.length}),engine+" verified complete retry");
   ck(!await cancel.isVisible(),engine+" no active cohort cancellation");
   await ctx.close();
  }finally{slow=false;await browser.close();}
 }
}finally{for(const timer of timers)clearTimeout(timer);server.closeAllConnections();await new Promise(r=>server.close(r));}
assert.equal(checks,18);console.log(JSON.stringify({checks,scope:"real diagnostic manager and worker; full sealed offline asset cohort",files:entries.length,logicalBytes:entries.reduce((n,e)=>n+e.bytes,0),releaseAdmission:false}));
